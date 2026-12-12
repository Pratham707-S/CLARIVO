import type { PrismaClient } from "@prisma/client";
import { AppError } from "../http/errors.js";
import { reviseRequirement, recomputeBlockers } from "./egrr.js";
import { projectMembership } from "./projects.js";

export async function createScopeChangeRequest(
  prisma: PrismaClient,
  input: {
    projectId: string;
    clientId: string;
    requestedChange: string;
    explanation?: string;
    affectedRequirementId?: string;
  },
) {
  const actor = await prisma.user.findUnique({ where: { id: input.clientId }, select: { role: true } });
  if (actor?.role !== "CLIENT")
    throw new AppError("CLIENT_ROLE_REQUIRED", "Only Client accounts can request a scope change.", 403);
  const membership = await projectMembership(prisma, input.projectId, input.clientId);
  if (membership.role !== "CLIENT")
    throw new AppError("FORBIDDEN", "Only the project client can request a scope change.", 403);
  const project = await prisma.project.findUnique({
    where: { id: input.projectId },
    select: { origin: true, clientOwnerId: true },
  });
  if (project?.origin === "CLIENT" && project.clientOwnerId !== input.clientId)
    throw new AppError("FORBIDDEN", "You are not the owner of this client project.", 403);
  if (input.affectedRequirementId) {
    const requirement = await prisma.requirement.findFirst({
      where: { id: input.affectedRequirementId, projectId: input.projectId },
      select: { id: true },
    });
    if (!requirement) throw new AppError("REQUIREMENT_NOT_FOUND", "The related requirement was not found.", 404);
  }
  return prisma.$transaction(async (tx) => {
    const source = await tx.sourceMessage.create({
      data: { projectId: input.projectId, content: input.requestedChange, channel: "scope-change" },
    });
    const change = await tx.scopeChangeRequest.create({
      data: {
        projectId: input.projectId,
        requestedById: input.clientId,
        requestedChange: input.requestedChange,
        explanation: input.explanation ?? null,
        ...(input.affectedRequirementId ? { affectedRequirementId: input.affectedRequirementId } : {}),
        sourceMessageId: source.id,
      },
      include: { affectedRequirement: { select: { id: true, description: true, version: true } } },
    });
    await tx.auditEvent.create({
      data: {
        projectId: input.projectId,
        actorId: input.clientId,
        action: "SCOPE_CHANGE_REQUESTED",
        metadata: { scopeChangeRequestId: change.id, sourceMessageId: source.id },
      },
    });
    return change;
  });
}

export async function listScopeChangeRequests(prisma: PrismaClient, projectId: string) {
  return prisma.scopeChangeRequest.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    include: {
      affectedRequirement: { select: { id: true, description: true, version: true } },
      sourceMessage: { select: { id: true, content: true, createdAt: true, channel: true } },
    },
  });
}

export async function reviewScopeChangeRequest(
  prisma: PrismaClient,
  input: { projectId: string; requestId: string; developerId: string; decision: "ACCEPTED" | "REJECTED" },
) {
  const actor = await prisma.user.findUnique({ where: { id: input.developerId }, select: { role: true } });
  if (actor?.role !== "DEVELOPER")
    throw new AppError("DEVELOPER_ROLE_REQUIRED", "Only Developer accounts can review a scope change.", 403);
  const membership = await projectMembership(prisma, input.projectId, input.developerId);
  if (!(["OWNER", "COLLABORATOR"] as string[]).includes(membership.role))
    throw new AppError("FORBIDDEN", "Only an authorized developer can review this scope change.", 403);

  let result: { requestId: string; status: string; revisedRequirement: unknown };
  try {
    result = await prisma.$transaction(
      async (tx) => {
        const current = await tx.scopeChangeRequest.findFirst({
          where: { id: input.requestId, projectId: input.projectId },
          include: { affectedRequirement: true, sourceMessage: true },
        });
        if (!current) throw new AppError("SCOPE_CHANGE_NOT_FOUND", "The scope change request was not found.", 404);
        if (input.decision === "ACCEPTED" && !current.impact)
          throw new AppError(
            "SCOPE_IMPACT_REQUIRED",
            "A grounded impact assessment is required before approving this change.",
            409,
          );
        const claimed = await tx.scopeChangeRequest.updateMany({
          where: { id: current.id, projectId: input.projectId, status: "PENDING" },
          data: { status: input.decision, reviewedById: input.developerId, reviewedAt: new Date() },
        });
        if (claimed.count !== 1)
          throw new AppError("SCOPE_CHANGE_RESOLVED", "This scope change has already been reviewed.", 409);

        let revisedRequirement = null;
        if (input.decision === "ACCEPTED" && current.affectedRequirement && current.sourceMessage) {
          const text = current.requestedChange;
          const endOffset = Array.from(text).length;
          const unresolved = Array.isArray(current.affectedRequirement.unresolvedDecisions)
            ? current.affectedRequirement.unresolvedDecisions.filter(
                (value): value is string => typeof value === "string",
              )
            : [];
          const revised = await reviseRequirement(prisma, {
            projectId: input.projectId,
            requirementId: current.affectedRequirement.id,
            userId: input.developerId,
            transaction: tx,
            revision: {
              description: text,
              classification: "CONFIRMED",
              evidence: [{ sourceMessageId: current.sourceMessage.id, quotation: text, startOffset: 0, endOffset }],
              unresolvedDecisions: unresolved,
              changeReason: current.explanation?.trim() || "Client scope change accepted by the developer.",
              expectedVersion: current.affectedRequirement.version,
            },
          });
          revisedRequirement = revised.requirement;
        }
        await tx.auditEvent.create({
          data: {
            projectId: input.projectId,
            actorId: input.developerId,
            action: `SCOPE_CHANGE_${input.decision}`,
            metadata: { scopeChangeRequestId: current.id, affectedRequirementId: current.affectedRequirementId },
          },
        });
        return { requestId: current.id, status: input.decision, revisedRequirement };
      },
      { isolationLevel: "Serializable" },
    );
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034")
      throw new AppError(
        "PROJECT_UPDATE_CONFLICT",
        "The project changed at the same time. Refresh and review this request again.",
        409,
      );
    throw error;
  }

  if (input.decision === "ACCEPTED" && result.revisedRequirement)
    await recomputeBlockers(prisma, { projectId: input.projectId, userId: input.developerId });
  return result;
}
