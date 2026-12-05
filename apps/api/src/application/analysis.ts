import { createHash } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { AnalysisOutputSchema, type AnalysisOutput } from "@clarivo/contracts";
import { AppError } from "../http/errors.js";
import { validateEvidence } from "./evidence.js";
import { AIProviderError, type AIProvider } from "../integrations/ai/provider.js";
import { writeVersion } from "./egrr.js";

type Dependencies = { prisma: PrismaClient; provider: AIProvider; model: string };

export async function analyzeGuestRequest(
  dependencies: Pick<Dependencies, "provider" | "model">,
  originalRequest: string,
) {
  const sourceMessage = {
    id: "guest-request",
    content: originalRequest,
    channel: "guest",
    createdAt: new Date(),
  };
  try {
    const providerOutput = await dependencies.provider.analyze({ projectId: "guest", messages: [sourceMessage] });
    const parsedOutput = AnalysisOutputSchema.safeParse(providerOutput);
    if (!parsedOutput.success)
      throw new AIProviderError("INVALID_AI_OUTPUT", "The AI response did not match the required structure.");
    const output = parsedOutput.data;
    const requirements = output.requirements.map((candidate) => {
      const evidence = candidate.evidence.map((item) => {
        const validation = validateEvidence(item, sourceMessage, candidate.description);
        return {
          ...item,
          validationStatus: validation.status,
          semanticSupport: validation.semanticSupport,
          sourceContentHash: validation.sourceContentHash,
          validationReason: validation.reason ?? null,
        };
      });
      const hasValidEvidence = evidence.some((item) => item.validationStatus === "VALID");
      const classification =
        candidate.classification === "CONFIRMED" && !hasValidEvidence ? "UNCLEAR" : candidate.classification;
      return { ...candidate, classification, evidence };
    });
    const editableBrief = {
      ...output.briefDraft,
      scopeAmbiguities: output.scopeAmbiguities,
    };
    const copyReadyBrief = formatGuestBrief(
      output.projectObjective,
      requirements,
      editableBrief,
      output.clarificationQuestions,
    );
    return {
      originalRequest,
      projectObjective: output.projectObjective,
      confirmedRequirements: requirements.filter((item) => item.classification === "CONFIRMED"),
      unclearRequirements: requirements.filter(
        (item) => item.classification === "UNCLEAR" || item.classification === "MISSING",
      ),
      missingDecisions: [
        ...new Set([
          ...output.briefDraft.unresolvedDecisions,
          ...requirements.flatMap((item) => item.unresolvedDecisions),
        ]),
      ],
      suggestedRequirements: requirements.filter((item) => item.classification === "SUGGESTED"),
      deliverablesChecklist: output.briefDraft.deliverables,
      clarificationQuestions: output.clarificationQuestions,
      editableBrief,
      copyReadyBrief,
    };
  } catch (error) {
    if (error instanceof AIProviderError)
      throw new AppError(
        error.code,
        error.message,
        error.code === "AI_TIMEOUT" || error.code === "AI_UNAVAILABLE" || error.code === "AI_QUOTA_EXCEEDED"
          ? 503
          : 502,
      );
    throw error;
  }
}

function formatGuestBrief(
  objective: string | null,
  requirements: AnalysisOutput["requirements"],
  brief: AnalysisOutput["briefDraft"] & { scopeAmbiguities: string[] },
  questions: AnalysisOutput["clarificationQuestions"],
): string {
  const lines = [`# Project Brief`, ``, `## Objective`, objective ?? "Unresolved", ``, `## Requirements`];
  for (const item of requirements)
    lines.push(`- [${item.classification === "CONFIRMED" ? "x" : " "}] ${item.description}`);
  lines.push(
    ``,
    `## Deliverables`,
    ...brief.deliverables.map((item) => `- [ ] ${item}`),
    ``,
    `## Open Questions`,
    ...questions.map((item) => `- (${item.priority}) ${item.question}`),
  );
  return lines.join("\n");
}

export async function runProjectAnalysis(
  dependencies: Dependencies,
  input: { projectId: string; idempotencyKey: string },
) {
  const messages = await dependencies.prisma.sourceMessage.findMany({
    where: { projectId: input.projectId },
    orderBy: { createdAt: "asc" },
  });
  if (messages.length === 0)
    throw new AppError("NO_SOURCE_MESSAGES", "Add at least one client source message before analysis.", 400);
  const requestHash = createHash("sha256")
    .update(
      JSON.stringify(messages.map(({ id, content, channel, createdAt }) => ({ id, content, channel, createdAt }))),
    )
    .digest("hex");
  const scope = `analysis:start:${input.projectId}`;
  const existing = await dependencies.prisma.idempotencyRecord.findUnique({
    where: { scope_key: { scope, key: input.idempotencyKey } },
  });
  if (existing) {
    if (existing.requestHash !== requestHash)
      throw new AppError(
        "IDEMPOTENCY_KEY_CONFLICT",
        "The idempotency key was already used for different source content.",
        409,
      );
    if (existing.status === "completed" && existing.response) return existing.response;
    throw new AppError("ANALYSIS_IN_PROGRESS", "An analysis is already in progress for this request.", 409);
  }

  let runId: string;
  try {
    const started = await dependencies.prisma.$transaction(async (transaction) => {
      await transaction.idempotencyRecord.create({
        data: { scope, key: input.idempotencyKey, requestHash, status: "pending" },
      });
      return transaction.analysisRun.create({
        data: {
          projectId: input.projectId,
          model: dependencies.model,
          requestHash,
          idempotencyKey: input.idempotencyKey,
          activeProjectId: input.projectId,
          status: "PENDING",
        },
      });
    });
    runId = started.id;
  } catch (error) {
    if (isUniqueConstraint(error))
      throw new AppError(
        "ANALYSIS_IN_PROGRESS",
        "An analysis is already in progress for this project or request.",
        409,
      );
    throw error;
  }

  await dependencies.prisma.analysisRun.update({
    where: { id: runId },
    data: { status: "RUNNING", startedAt: new Date() },
  });
  try {
    const providerOutput = await dependencies.provider.analyze({ projectId: input.projectId, messages });
    const parsed = AnalysisOutputSchema.safeParse(providerOutput);
    if (!parsed.success)
      throw new AIProviderError("INVALID_AI_OUTPUT", "The AI response did not match the required structure.");
    return await persistAnalysis(
      dependencies.prisma,
      input.projectId,
      runId,
      scope,
      input.idempotencyKey,
      parsed.data,
      messages,
    );
  } catch (error) {
    await dependencies.prisma
      .$transaction([
        dependencies.prisma.analysisRun.update({
          where: { id: runId },
          data: {
            status: "FAILED",
            errorCode: error instanceof AIProviderError ? error.code : "INVALID_AI_OUTPUT",
            completedAt: new Date(),
            activeProjectId: null,
          },
        }),
        dependencies.prisma.idempotencyRecord.update({
          where: { scope_key: { scope, key: input.idempotencyKey } },
          data: { status: "failed", response: { analysisRunId: runId, status: "FAILED" } },
        }),
      ])
      .catch(() => undefined);
    if (error instanceof AIProviderError)
      throw new AppError(
        error.code,
        error.message,
        error.code === "AI_QUOTA_EXCEEDED" || error.code === "AI_UNAVAILABLE" || error.code === "AI_TIMEOUT"
          ? 503
          : 502,
      );
    throw error;
  }
}

async function persistAnalysis(
  prisma: PrismaClient,
  projectId: string,
  runId: string,
  scope: string,
  idempotencyKey: string,
  output: AnalysisOutput,
  messages: Awaited<ReturnType<PrismaClient["sourceMessage"]["findMany"]>>,
) {
  return prisma.$transaction(async (transaction) => {
    const createdRequirements = [];
    for (const candidate of output.requirements) {
      const validations = candidate.evidence.map((evidence) =>
        validateEvidence(
          evidence,
          messages.find((message) => message.id === evidence.sourceMessageId),
          candidate.description,
        ),
      );
      const validEvidence = validations.filter((item) => item.status === "VALID");
      const classification =
        candidate.classification === "CONFIRMED" && validEvidence.length === 0 ? "UNCLEAR" : candidate.classification;
      const requirement = await transaction.requirement.create({
        data: {
          projectId,
          analysisRunId: runId,
          description: candidate.description,
          category: candidate.category,
          classification,
          validationStatus:
            validations.length === 0
              ? "UNVALIDATED"
              : validEvidence.length === validations.length
                ? "VALID"
                : "INVALID",
          unresolvedDecisions: candidate.unresolvedDecisions,
          dependencyCandidates: candidate.dependencyCandidates,
          contradictionCandidates: candidate.contradictionCandidates,
        },
      });
      await transaction.requirementEvidence.createMany({
        data: candidate.evidence.map((evidence, index) => ({
          requirementId: requirement.id,
          ...evidence,
          validationStatus: validations[index]!.status,
          semanticSupport: validations[index]!.semanticSupport,
          sourceContentHash: validations[index]!.sourceContentHash,
          ...(validations[index]!.reason ? { validationReason: validations[index]!.reason } : {}),
        })),
      });
      const currentEvidence = await transaction.requirementEvidence.findMany({
        where: { requirementId: requirement.id, version: 1 },
      });
      await writeVersion(transaction, requirement, currentEvidence, null, "PENDING", "Initial AI analysis");
      createdRequirements.push(requirement);
    }
    await transaction.clarification.createMany({
      data: output.clarificationQuestions.map((question) => ({
        projectId,
        analysisRunId: runId,
        question: question.question,
        priority: question.priority,
      })),
    });
    const existingDraft = await transaction.briefDraft.findUnique({ where: { projectId } });
    const briefContent = {
      ...output.briefDraft,
      projectObjective: output.projectObjective,
      scopeAmbiguities: output.scopeAmbiguities,
    };
    if (!existingDraft)
      await transaction.briefDraft.create({ data: { projectId, analysisRunId: runId, content: briefContent } });
    else if (!existingDraft.manuallyEdited)
      await transaction.briefDraft.update({
        where: { projectId },
        data: { analysisRunId: runId, content: briefContent, version: { increment: 1 } },
      });
    const result = { analysisRunId: runId, status: "SUCCEEDED", requirementCount: createdRequirements.length };
    await transaction.analysisRun.update({
      where: { id: runId },
      data: { status: "SUCCEEDED", completedAt: new Date(), activeProjectId: null },
    });
    await transaction.idempotencyRecord.update({
      where: { scope_key: { scope, key: idempotencyKey } },
      data: { status: "completed", response: result },
    });
    return result;
  });
}

function isUniqueConstraint(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
