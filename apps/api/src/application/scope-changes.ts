import type { PrismaClient } from "@prisma/client";
import { ScopeChangeImpactSchema } from "@clarivo/contracts";
import { AppError } from "../http/errors.js";
import { reviseRequirement, recomputeBlockers, writeEvidence, writeVersion } from "./egrr.js";
import { projectMembership } from "./projects.js";
import { evidenceAdjustedClassification, validateEvidence } from "./evidence.js";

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
        const impact = current.impact ? ScopeChangeImpactSchema.parse(current.impact) : null;
        if (
          input.decision === "ACCEPTED" &&
          !current.affectedRequirement &&
          (!current.sourceMessage || !impact?.proposedRequirements.length)
        )
          throw new AppError(
            "SCOPE_REQUIREMENT_RECONCILIATION_REQUIRED",
            "This change needs evidence-backed requirement proposals before it can be accepted.",
            409,
          );
        const claimed = await tx.scopeChangeRequest.updateMany({
          where: { id: current.id, projectId: input.projectId, status: "PENDING" },
          data: { status: input.decision, reviewedById: input.developerId, reviewedAt: new Date() },
        });
        if (claimed.count !== 1)
          throw new AppError("SCOPE_CHANGE_RESOLVED", "This scope change has already been reviewed.", 409);

        let revisedRequirement = null;
        let structuredChangeApplied = false;
        if (input.decision === "ACCEPTED" && current.sourceMessage && impact?.proposedRequirements.length) {
          const sourceIds = [
            ...new Set(
              impact.proposedRequirements.flatMap((proposal) => proposal.evidence.map((e) => e.sourceMessageId)),
            ),
          ];
          const sourceMessages = await tx.sourceMessage.findMany({
            where: { projectId: input.projectId, id: { in: sourceIds } },
          });
          const sourceById = new Map(sourceMessages.map((message) => [message.id, message]));
          const analysisRun = await tx.analysisRun.create({
            data: {
              projectId: input.projectId,
              status: "SUCCEEDED",
              model: "scope-change-review",
              requestHash: current.sourceMessage.id,
              idempotencyKey: `scope-change-${current.id}`,
              completedAt: new Date(),
            },
          });
          for (const proposal of impact.proposedRequirements) {
            const evidence = proposal.evidence.filter((item) => item.sourceMessageId === current.sourceMessageId);
            const validations = evidence.map((item) =>
              validateEvidence(item, sourceById.get(item.sourceMessageId), proposal.description),
            );
            if (evidence.length === 0 || validations.some((item) => item.status !== "VALID" || !item.semanticSupport))
              continue;
            const classification = evidenceAdjustedClassification(proposal.classification, validations);
            if (proposal.kind === "REVISION" && proposal.targetRequirementId) {
              const targetRequirementId = proposal.targetRequirementId;
              const target = await tx.requirement.findFirst({
                where: { id: targetRequirementId, projectId: input.projectId },
                select: { version: true },
              });
              if (!target || target.version !== proposal.targetRequirementVersion)
                throw new AppError(
                  "SCOPE_PROPOSAL_STALE",
                  "A requirement changed after the impact assessment. Reassess the change before accepting it.",
                  409,
                );
              const revised = await reviseRequirement(prisma, {
                projectId: input.projectId,
                requirementId: targetRequirementId,
                userId: input.developerId,
                transaction: tx,
                revision: {
                  description: proposal.description,
                  classification,
                  evidence,
                  unresolvedDecisions: proposal.unresolvedDecisions,
                  changeReason: current.explanation?.trim() || "Client scope change reviewed by the developer.",
                  expectedVersion: target.version,
                },
              });
              revisedRequirement = revised.requirement;
              structuredChangeApplied = true;
              continue;
            }
            const requirement = await tx.requirement.create({
              data: {
                projectId: input.projectId,
                analysisRunId: analysisRun.id,
                description: proposal.description,
                category: proposal.category,
                classification,
                approvalStatus: "PENDING",
                validationStatus: validations.every((item) => item.status === "VALID") ? "VALID" : "INVALID",
                clarificationStatus: proposal.unresolvedDecisions.length ? "OPEN" : "DISMISSED",
                unresolvedDecisions: proposal.unresolvedDecisions,
              },
            });
            const savedEvidence = await writeEvidence(tx, requirement.id, 1, evidence, validations);
            await writeVersion(
              tx,
              requirement,
              savedEvidence,
              input.developerId,
              "PENDING",
              "Accepted scope-change proposal; requirement awaits developer review.",
            );
            revisedRequirement ??= requirement;
            structuredChangeApplied = true;
          }
          if (!structuredChangeApplied && current.affectedRequirement && current.sourceMessage) {
            // A stale or incomplete impact proposal must not strand an explicit
            // client revision of a known requirement. The exact requested text
            // is persisted source evidence, so route it through normal EGRR
            // revision validation instead of accepting it as an unstructured edit.
            const revised = await reviseRequirement(prisma, {
              projectId: input.projectId,
              requirementId: current.affectedRequirement.id,
              userId: input.developerId,
              transaction: tx,
              revision: {
                description: current.requestedChange,
                classification: "CONFIRMED",
                evidence: [
                  {
                    sourceMessageId: current.sourceMessage.id,
                    quotation: current.requestedChange,
                    startOffset: 0,
                    endOffset: Array.from(current.requestedChange).length,
                  },
                ],
                unresolvedDecisions: Array.isArray(current.affectedRequirement.unresolvedDecisions)
                  ? current.affectedRequirement.unresolvedDecisions.filter(
                      (item): item is string => typeof item === "string",
                    )
                  : [],
                changeReason: current.explanation?.trim() || "Client scope change accepted by the developer.",
                expectedVersion: current.affectedRequirement.version,
              },
            });
            revisedRequirement = revised.requirement;
            structuredChangeApplied = true;
          }
          if (!structuredChangeApplied)
            throw new AppError(
              "SCOPE_PROPOSAL_EVIDENCE_INVALID",
              "The proposed requirements could not be validated against the original client message.",
              409,
            );
        } else if (input.decision === "ACCEPTED" && current.affectedRequirement && current.sourceMessage) {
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
          structuredChangeApplied = true;
        }
        if (input.decision === "ACCEPTED" && structuredChangeApplied && impact?.proposedRequirements.length) {
          await tx.projectAgreement.updateMany({
            where: { projectId: input.projectId, status: { in: ["APPROVED", "PARTIALLY_APPROVED"] } },
            data: { status: "INVALIDATED" },
          });
          await tx.technicalPlan.updateMany({
            where: { projectId: input.projectId, status: "APPROVED" },
            data: { status: "PROPOSED" },
          });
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
