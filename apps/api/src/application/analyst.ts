import { createHash } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { AnalystResponseSchema } from "@clarivo/contracts";
import { AIProviderError, type AIProvider } from "../integrations/ai/provider.js";
import { AppError } from "../http/errors.js";

type AnalystDeps = { prisma: PrismaClient; provider: AIProvider; model: string };

export async function getAnalystConversation(
  prisma: PrismaClient,
  projectId: string,
  userId: string,
  conversationId?: string,
) {
  const conversation = conversationId
    ? await prisma.analystConversation.findFirst({
        where: { id: conversationId, projectId, userId },
        include: { messages: { orderBy: { createdAt: "asc" }, take: 100 } },
      })
    : await prisma.analystConversation.findFirst({
        where: { projectId, userId },
        orderBy: { updatedAt: "desc" },
        include: { messages: { orderBy: { createdAt: "asc" }, take: 100 } },
      });
  return conversation ? { id: conversation.id, messages: conversation.messages } : null;
}

export async function askAnalyst(
  dependencies: AnalystDeps,
  input: { projectId: string; userId: string; message: string; conversationId?: string; idempotencyKey: string },
) {
  const scope = `analyst:${input.projectId}:${input.userId}`;
  const requestHash = createHash("sha256")
    .update(
      JSON.stringify({
        projectId: input.projectId,
        userId: input.userId,
        message: input.message,
        conversationId: input.conversationId ?? null,
      }),
    )
    .digest("hex");
  const existing = await dependencies.prisma.idempotencyRecord.findUnique({
    where: { scope_key: { scope, key: input.idempotencyKey } },
  });
  if (existing?.requestHash && existing.requestHash !== requestHash)
    throw new AppError("IDEMPOTENCY_KEY_REUSED", "This idempotency key was used with different content.", 409);
  if (existing?.status === "completed" && existing.response) return existing.response;
  if (existing) throw new AppError("IDEMPOTENCY_IN_PROGRESS", "This request is already being processed.", 409);
  try {
    await dependencies.prisma.idempotencyRecord.create({
      data: { key: input.idempotencyKey, scope, requestHash, status: "pending" },
    });
  } catch {
    throw new AppError("IDEMPOTENCY_IN_PROGRESS", "This request is already being processed.", 409);
  }
  try {
    const project = await dependencies.prisma.project.findFirst({
      where: { id: input.projectId, members: { some: { userId: input.userId } } },
      include: {
        messages: { orderBy: { createdAt: "asc" }, take: 80 },
        requirements: { orderBy: { createdAt: "asc" }, include: { evidence: true } },
        clarifications: { where: { status: "OPEN" }, orderBy: { createdAt: "asc" }, take: 40 },
        conflicts: { where: { status: "OPEN" }, take: 40 },
        dependencies: { take: 60 },
        blockers: { where: { status: "OPEN" }, take: 40 },
        technicalPlans: {
          where: { status: { in: ["PROPOSED", "APPROVED"] } },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });
    if (!project) throw new AppError("PROJECT_NOT_FOUND", "The requested project could not be found.", 404);
    if (!dependencies.provider.analyst)
      throw new AppError("AI_ANALYST_UNAVAILABLE", "The AI Analyst is not configured.", 503);
    const context = JSON.stringify({
      project: { id: project.id, name: project.name },
      sourceMessages: project.messages.map((m) => ({ id: m.id, channel: m.channel, content: m.content })),
      requirements: project.requirements.map((r) => ({
        id: r.id,
        description: r.description,
        classification: r.classification,
        approvalStatus: r.approvalStatus,
        validationStatus: r.validationStatus,
        version: r.version,
        evidence: r.evidence.map((e) => ({
          id: e.id,
          sourceMessageId: e.sourceMessageId,
          quotation: e.quotation,
          validationStatus: e.validationStatus,
        })),
      })),
      clarifications: project.clarifications.map((c) => ({ id: c.id, question: c.question, priority: c.priority })),
      conflicts: project.conflicts.map((c) => ({
        id: c.id,
        requirementId: c.requirementId,
        description: c.description,
      })),
      dependencies: project.dependencies.map((d) => ({
        id: d.id,
        fromRequirementId: d.fromRequirementId,
        toRequirementId: d.toRequirementId,
        description: d.description,
        status: d.status,
      })),
      blockers: project.blockers.map((b) => ({ id: b.id, requirementId: b.requirementId, description: b.description })),
      technicalPlan: project.technicalPlans[0]?.recommendations ?? null,
    });
    const output = AnalystResponseSchema.parse(
      await dependencies.provider.analyst({
        projectId: project.id,
        userMessage: input.message,
        projectContext: context,
      }),
    );
    const requirementIds = new Set(project.requirements.map((r) => r.id));
    const sourceMessages = new Map(project.messages.map((m) => [m.id, m.content]));
    const citations = output.citations.map((citation) => {
      if (citation.requirementId && !requirementIds.has(citation.requirementId))
        throw new AppError("ANALYST_INVALID_CITATION", "The AI returned an unsupported requirement reference.", 502);
      if (citation.sourceMessageId && !sourceMessages.has(citation.sourceMessageId))
        throw new AppError("ANALYST_INVALID_CITATION", "The AI returned an unsupported source reference.", 502);
      if (
        citation.sourceMessageId &&
        citation.quotation &&
        !sourceMessages.get(citation.sourceMessageId)!.includes(citation.quotation)
      )
        throw new AppError(
          "ANALYST_INVALID_CITATION",
          "The AI returned evidence that does not match the stored source.",
          502,
        );
      return citation;
    });
    const conversation = input.conversationId
      ? await dependencies.prisma.analystConversation.findFirst({
          where: { id: input.conversationId, projectId: project.id, userId: input.userId },
        })
      : await dependencies.prisma.analystConversation.create({ data: { projectId: project.id, userId: input.userId } });
    if (!conversation)
      throw new AppError(
        "ANALYST_CONVERSATION_NOT_FOUND",
        "The requested Analyst conversation could not be found.",
        404,
      );
    const saved = await dependencies.prisma.$transaction(async (tx) => {
      await tx.analystMessage.create({
        data: { conversationId: conversation.id, role: "USER", content: input.message },
      });
      await tx.analystMessage.create({
        data: {
          conversationId: conversation.id,
          role: "ASSISTANT",
          content: output.answer,
          citations,
          actions: output.actions,
        },
      });
      return { conversationId: conversation.id, response: { ...output, citations } };
    });
    await dependencies.prisma.idempotencyRecord.update({
      where: { scope_key: { scope, key: input.idempotencyKey } },
      data: { status: "completed", response: saved },
    });
    return saved;
  } catch (error) {
    await dependencies.prisma.idempotencyRecord
      .delete({ where: { scope_key: { scope, key: input.idempotencyKey } } })
      .catch(() => undefined);
    if (error instanceof AIProviderError) throw new AppError(error.code, error.message, 502);
    throw error;
  }
}
