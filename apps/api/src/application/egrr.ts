import type {
  Prisma,
  PrismaClient,
  RequirementApprovalStatus,
  RequirementClassification,
  RequirementValidationStatus,
  EvidenceValidationStatus,
} from "@prisma/client";
import type { EvidenceCandidate, RequirementRevision } from "@clarivo/contracts";
import { AppError } from "../http/errors.js";
import type { AIProvider } from "../integrations/ai/provider.js";
import { runProjectAnalysis } from "./analysis.js";
import { isAnswerRelevantToClarification, reconcileProjectClarifications } from "./clarification-reconciliation.js";
import { hasSufficientEvidence, validateEvidence } from "./evidence.js";
import { enqueueReportRefresh } from "./report.js";

type Tx = Prisma.TransactionClient;

export async function reviseRequirement(
  prisma: PrismaClient,
  input: {
    projectId: string;
    requirementId: string;
    userId: string;
    revision: RequirementRevision;
    transaction?: Tx;
  },
) {
  const reader = input.transaction ?? prisma;
  const current = await reader.requirement.findFirst({
    where: { id: input.requirementId, projectId: input.projectId },
    include: { evidence: { where: { version: { equals: input.revision.expectedVersion } } } },
  });
  if (!current) throw new AppError("REQUIREMENT_NOT_FOUND", "The requested requirement could not be found.", 404);
  if (current.version !== input.revision.expectedVersion)
    throw new AppError("REQUIREMENT_VERSION_CONFLICT", "The requirement changed before your revision was saved.", 409);
  const messages = await reader.sourceMessage.findMany({ where: { projectId: input.projectId } });
  const validations = input.revision.evidence.map((evidence) =>
    validateEvidence(
      evidence,
      messages.find((message) => message.id === evidence.sourceMessageId),
      input.revision.description,
    ),
  );
  const validCount = validations.filter((validation) => validation.status === "VALID").length;
  if (input.revision.classification === "CONFIRMED" && !hasSufficientEvidence(validations))
    throw new AppError("EVIDENCE_REQUIRED", "A confirmed requirement needs valid supporting evidence.", 422);
  const nextVersion = current.version + 1;
  const validationStatus =
    validations.length === 0 ? "UNVALIDATED" : validCount === validations.length ? "VALID" : "INVALID";
  const isMaterialChange =
    current.description !== input.revision.description || current.classification !== input.revision.classification;
  const revise = async (transaction: Tx) => {
    const updated = await transaction.requirement.updateMany({
      where: { id: input.requirementId, projectId: input.projectId, version: input.revision.expectedVersion },
      data: {
        description: input.revision.description,
        classification: input.revision.classification,
        validationStatus,
        approvalStatus: "PENDING",
        clarificationStatus: input.revision.unresolvedDecisions.length > 0 ? "OPEN" : "DISMISSED",
        unresolvedDecisions: input.revision.unresolvedDecisions,
        version: { increment: 1 },
      },
    });
    if (updated.count !== 1)
      throw new AppError(
        "REQUIREMENT_VERSION_CONFLICT",
        "The requirement changed before your revision was saved.",
        409,
      );
    const evidence = await writeEvidence(
      transaction,
      input.requirementId,
      nextVersion,
      input.revision.evidence,
      validations,
    );
    const requirement = await transaction.requirement.findUniqueOrThrow({ where: { id: input.requirementId } });
    await writeVersion(transaction, requirement, evidence, input.userId, "PENDING", input.revision.changeReason);
    if (isMaterialChange) {
      await transaction.projectAgreement.updateMany({
        where: { projectId: input.projectId, status: { in: ["PENDING", "PARTIALLY_APPROVED", "APPROVED"] } },
        data: { status: "INVALIDATED" },
      });
      await transaction.technicalPlan.updateMany({
        where: { projectId: input.projectId, status: "APPROVED" },
        data: { status: "PROPOSED" },
      });
    }
    await transaction.auditEvent.create({
      data: {
        projectId: input.projectId,
        actorId: input.userId,
        action: "REQUIREMENT_REVISED",
        metadata: {
          requirementId: input.requirementId,
          version: nextVersion,
          changeReason: input.revision.changeReason,
          materialChange: isMaterialChange,
        },
      },
    });
    return { requirement, evidence };
  };
  let result: Awaited<ReturnType<typeof revise>>;
  try {
    result = input.transaction
      ? await revise(input.transaction)
      : await prisma.$transaction(revise, { isolationLevel: "Serializable" });
  } catch (error) {
    if (isSerializationConflict(error))
      throw new AppError("PROJECT_UPDATE_CONFLICT", "The project changed at the same time. Refresh and retry.", 409);
    throw error;
  }
  if (!input.transaction) await recomputeBlockers(prisma, { projectId: input.projectId, userId: input.userId });
  return result;
}

function isSerializationConflict(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2034";
}

export async function reviewRequirement(
  prisma: PrismaClient,
  input: {
    projectId: string;
    requirementId: string;
    userId: string;
    expectedVersion: number;
    decision: "APPROVED" | "REJECTED";
    reason?: string;
  },
) {
  return prisma.$transaction(async (transaction) => {
    const current = await transaction.requirement.findFirst({
      where: { id: input.requirementId, projectId: input.projectId },
      include: { evidence: { where: { version: input.expectedVersion } }, conflicts: { where: { status: "OPEN" } } },
    });
    if (!current) throw new AppError("REQUIREMENT_NOT_FOUND", "The requested requirement could not be found.", 404);
    if (current.version !== input.expectedVersion)
      throw new AppError("REQUIREMENT_VERSION_CONFLICT", "The requirement changed before your review was saved.", 409);
    if (current.approvalStatus === input.decision) {
      return { requirement: current, evidence: current.evidence };
    }
    if (input.decision === "APPROVED") {
      if (
        current.classification !== "CONFIRMED" ||
        current.validationStatus !== "VALID" ||
        current.evidence.length === 0 ||
        !isEmptyJsonArray(current.unresolvedDecisions) ||
        current.conflicts.length > 0
      )
        throw new AppError(
          "REQUIREMENT_NOT_READY",
          "This requirement still has unresolved evidence, decisions, or conflicts.",
          422,
        );
    }
    const nextVersion = current.version + 1;
    const updated = await transaction.requirement.updateMany({
      where: { id: input.requirementId, projectId: input.projectId, version: input.expectedVersion },
      data: { approvalStatus: input.decision, version: { increment: 1 } },
    });
    if (updated.count !== 1)
      throw new AppError("REQUIREMENT_VERSION_CONFLICT", "The requirement changed before your review was saved.", 409);
    const evidence = await copyEvidence(transaction, input.requirementId, nextVersion, current.evidence);
    const requirement = await transaction.requirement.findUniqueOrThrow({ where: { id: input.requirementId } });
    await writeVersion(
      transaction,
      requirement,
      evidence,
      input.userId,
      input.decision,
      input.reason ?? `Requirement ${input.decision.toLowerCase()}`,
    );
    await transaction.auditEvent.create({
      data: {
        projectId: input.projectId,
        actorId: input.userId,
        action: `REQUIREMENT_${input.decision}`,
        metadata: { requirementId: input.requirementId, version: nextVersion, reason: input.reason },
      },
    });
    return { requirement, evidence };
  });
}

export async function updateClarification(
  prisma: PrismaClient,
  input: {
    projectId: string;
    clarificationId: string;
    userId: string;
    status: "RESOLVED" | "DISMISSED";
    answer?: string;
    sourceMessageId?: string;
    provider?: AIProvider;
    model?: string;
  },
) {
  const { updated, createdMessageId, resolved } = await prisma.$transaction(async (transaction) => {
    const clarification = await transaction.clarification.findFirst({
      where: { id: input.clarificationId, projectId: input.projectId },
    });
    if (!clarification)
      throw new AppError("CLARIFICATION_NOT_FOUND", "The requested clarification could not be found.", 404);
    if (clarification.status !== "OPEN")
      throw new AppError("CLARIFICATION_ALREADY_CLOSED", "This clarification is already closed.", 409);
    const trimmedAnswer = input.answer?.trim();
    if (input.status === "RESOLVED" && !trimmedAnswer)
      throw new AppError("CLARIFICATION_EVIDENCE_REQUIRED", "A resolved clarification needs an answer.", 422);
    let sourceMessageId = input.sourceMessageId;
    let newlyCreatedMessageId: string | undefined;
    if (sourceMessageId) {
      const message = await transaction.sourceMessage.findFirst({
        where: { id: sourceMessageId, projectId: input.projectId },
      });
      if (!message)
        throw new AppError("SOURCE_MESSAGE_NOT_FOUND", "The source message does not belong to this project.", 404);
    } else if (input.status === "RESOLVED" && trimmedAnswer) {
      const createdMessage = await transaction.sourceMessage.create({
        data: { projectId: input.projectId, content: trimmedAnswer, channel: "client-portal" },
      });
      sourceMessageId = createdMessage.id;
      newlyCreatedMessageId = createdMessage.id;
    }

    const shouldResolve =
      input.status === "DISMISSED" ||
      Boolean(input.sourceMessageId) ||
      (trimmedAnswer ? isAnswerRelevantToClarification(clarification.question, trimmedAnswer) : false);

    let updatedRecord = clarification;
    if (shouldResolve) {
      updatedRecord = await transaction.clarification.update({
        where: { id: input.clarificationId },
        data: { status: input.status },
      });
      if (input.status === "RESOLVED") {
        await transaction.interviewQuestion.updateMany({
          where: { clarificationId: input.clarificationId, status: { in: ["OPEN", "SKIPPED"] } },
          data: { status: "ANSWERED", answeredAt: new Date() },
        });
      }
      if (input.status === "RESOLVED" && clarification.requirementId) {
        const remainingOpen = await transaction.clarification.count({
          where: { projectId: input.projectId, requirementId: clarification.requirementId, status: "OPEN" },
        });
        if (remainingOpen === 0) {
          const linkedReq = await transaction.requirement.findUnique({
            where: { id: clarification.requirementId },
            include: { evidence: true },
          });
          const hasValidEvidence = Boolean(linkedReq?.evidence.some((ev) => ev.version === linkedReq.version));
          await transaction.requirement.update({
            where: { id: clarification.requirementId },
            data: {
              clarificationStatus: "RESOLVED",
              unresolvedDecisions: [],
              ...(linkedReq?.classification === "UNCLEAR" && hasValidEvidence ? { classification: "CONFIRMED" } : {}),
            },
          });
        }
      }
      await transaction.auditEvent.create({
        data: {
          projectId: input.projectId,
          actorId: input.userId,
          action: `CLARIFICATION_${input.status}`,
          metadata: {
            clarificationId: input.clarificationId,
            answer: trimmedAnswer,
            sourceMessageId,
          },
        },
      });
    } else {
      await transaction.auditEvent.create({
        data: {
          projectId: input.projectId,
          actorId: input.userId,
          action: "CLARIFICATION_NOTE_RECORDED",
          metadata: {
            clarificationId: input.clarificationId,
            answer: trimmedAnswer,
            sourceMessageId,
            reason: "Answer did not address this clarification topic; kept clarification open.",
          },
        },
      });
    }
    return { updated: updatedRecord, createdMessageId: newlyCreatedMessageId, resolved: shouldResolve };
  });

  if (input.status === "RESOLVED" && createdMessageId && input.provider) {
    try {
      await runProjectAnalysis(
        { prisma, provider: input.provider, model: input.model ?? "gemini-2.5-flash" },
        { projectId: input.projectId, idempotencyKey: `clarification-analysis-${createdMessageId}` },
      );
    } catch {
      // SourceMessage is already persisted; extraction can be safely retried without losing client data.
    }
    await reconcileProjectClarifications(prisma, {
      projectId: input.projectId,
      actorId: input.userId,
    }).catch(() => undefined);
    await enqueueReportRefresh(prisma, input.projectId, 1).catch(() => undefined);
  } else if (resolved) {
    await enqueueReportRefresh(prisma, input.projectId, 1).catch(() => undefined);
  }

  return updated;
}

export async function detectConflicts(prisma: PrismaClient, input: { projectId: string; userId: string }) {
  const messages = await prisma.sourceMessage.findMany({
    where: { projectId: input.projectId },
    orderBy: { createdAt: "asc" },
  });
  const conflicts: Array<{ firstMessageId: string; secondMessageId: string; description: string }> = [];
  for (let first = 0; first < messages.length; first += 1)
    for (let second = first + 1; second < messages.length; second += 1) {
      const description = contradictionDescription(messages[first]!.content, messages[second]!.content);
      if (description)
        conflicts.push({ firstMessageId: messages[first]!.id, secondMessageId: messages[second]!.id, description });
    }
  return prisma.$transaction(async (transaction) => {
    const created = [];
    for (const candidate of conflicts) {
      const existing = await transaction.requirementConflict.findFirst({
        where: {
          projectId: input.projectId,
          firstMessageId: candidate.firstMessageId,
          secondMessageId: candidate.secondMessageId,
        },
      });
      if (!existing)
        created.push(
          await transaction.requirementConflict.create({ data: { projectId: input.projectId, ...candidate } }),
        );
    }
    if (created.length > 0)
      await transaction.auditEvent.create({
        data: {
          projectId: input.projectId,
          actorId: input.userId,
          action: "CONFLICTS_DETECTED",
          metadata: { count: created.length },
        },
      });
    return created;
  });
}

export async function createDependency(
  prisma: PrismaClient,
  input: {
    projectId: string;
    fromRequirementId: string;
    toRequirementId?: string;
    description: string;
    status: "PROPOSED" | "VALIDATED";
    userId: string;
  },
) {
  if (input.toRequirementId === input.fromRequirementId)
    throw new AppError("DEPENDENCY_CYCLE", "A requirement cannot depend on itself.", 422);
  const from = await prisma.requirement.findFirst({
    where: { id: input.fromRequirementId, projectId: input.projectId },
  });
  if (!from) throw new AppError("REQUIREMENT_NOT_FOUND", "The source requirement could not be found.", 404);
  if (input.toRequirementId) {
    const to = await prisma.requirement.findFirst({ where: { id: input.toRequirementId, projectId: input.projectId } });
    if (!to) throw new AppError("REQUIREMENT_NOT_FOUND", "The dependency target could not be found.", 404);
    if (
      input.status === "VALIDATED" &&
      (await createsCycle(prisma, input.projectId, input.fromRequirementId, input.toRequirementId))
    )
      throw new AppError("DEPENDENCY_CYCLE", "This dependency would create a circular relationship.", 422);
  }
  const dependency = await prisma.requirementDependency.create({
    data: {
      projectId: input.projectId,
      fromRequirementId: input.fromRequirementId,
      ...(input.toRequirementId ? { toRequirementId: input.toRequirementId } : {}),
      description: input.description,
      status: input.status,
      source: "HUMAN",
      createdByUserId: input.userId,
      ...(input.status === "VALIDATED" ? { validatedAt: new Date() } : {}),
    },
  });
  await prisma.auditEvent.create({
    data: {
      projectId: input.projectId,
      actorId: input.userId,
      action: "DEPENDENCY_CREATED",
      metadata: { dependencyId: dependency.id, status: input.status },
    },
  });
  return dependency;
}

export async function recomputeBlockers(prisma: PrismaClient, input: { projectId: string; userId?: string }) {
  return prisma.$transaction(async (transaction) => {
    await transaction.projectBlocker.deleteMany({ where: { projectId: input.projectId, status: "OPEN" } });
    const requirements = await transaction.requirement.findMany({ where: { projectId: input.projectId } });
    const conflicts = await transaction.requirementConflict.findMany({
      where: { projectId: input.projectId, status: "OPEN" },
    });
    const blockers = [];
    for (const requirement of requirements)
      if (
        requirement.classification === "MISSING" ||
        requirement.classification === "UNCLEAR" ||
        requirement.validationStatus === "INVALID"
      )
        blockers.push({
          projectId: input.projectId,
          requirementId: requirement.id,
          kind: "REQUIREMENT",
          description: `"${requirement.description.length > 72 ? `${requirement.description.slice(0, 69)}...` : requirement.description}" is unresolved or has invalid evidence.`,
        });
    for (const conflict of conflicts)
      blockers.push({
        projectId: input.projectId,
        conflictId: conflict.id,
        kind: "CONFLICT",
        description: conflict.description,
      });
    if (blockers.length > 0) await transaction.projectBlocker.createMany({ data: blockers });
    await transaction.auditEvent.create({
      data: {
        projectId: input.projectId,
        actorId: input.userId ?? null,
        action: "BLOCKERS_RECOMPUTED",
        metadata: { count: blockers.length },
      },
    });
    return blockers;
  });
}

export async function writeVersion(
  transaction: Tx,
  requirement: {
    id: string;
    version: number;
    description: string;
    classification: RequirementClassification;
    validationStatus: RequirementValidationStatus;
    approvalStatus: RequirementApprovalStatus;
    unresolvedDecisions: unknown;
    dependencyCandidates: unknown;
    contradictionCandidates: unknown;
  },
  evidence: Array<{
    id: string;
    sourceMessageId: string;
    quotation: string;
    startOffset: number;
    endOffset: number;
    validationStatus: EvidenceValidationStatus;
    semanticSupport: boolean;
    validationReason: string | null;
  }>,
  userId: string | null,
  decision: "PENDING" | "APPROVED" | "REJECTED",
  reason: string,
) {
  await transaction.requirementVersion.create({
    data: {
      requirementId: requirement.id,
      version: requirement.version,
      description: requirement.description,
      classification: requirement.classification,
      validationStatus: requirement.validationStatus,
      approvalStatus: requirement.approvalStatus,
      decision,
      createdByUserId: userId,
      snapshot: {
        reason,
        unresolvedDecisions: requirement.unresolvedDecisions ?? null,
        dependencyCandidates: requirement.dependencyCandidates ?? null,
        contradictionCandidates: requirement.contradictionCandidates ?? null,
        evidence,
      } as Prisma.InputJsonValue,
    },
  });
}

export async function writeEvidence(
  transaction: Tx,
  requirementId: string,
  version: number,
  candidates: EvidenceCandidate[],
  validations: ReturnType<typeof validateEvidence>[],
) {
  if (candidates.length === 0) return [];
  await transaction.requirementEvidence.createMany({
    data: candidates.map((evidence, index) => ({
      requirementId,
      version,
      ...evidence,
      validationStatus: validations[index]!.status,
      semanticSupport: validations[index]!.semanticSupport,
      sourceContentHash: validations[index]!.sourceContentHash,
      ...(validations[index]!.reason ? { validationReason: validations[index]!.reason } : {}),
    })),
  });
  return transaction.requirementEvidence.findMany({ where: { requirementId, version } });
}

async function copyEvidence(
  transaction: Tx,
  requirementId: string,
  version: number,
  evidence: Array<{
    sourceMessageId: string;
    quotation: string;
    startOffset: number;
    endOffset: number;
    sourceContentHash: string;
    validationStatus: EvidenceValidationStatus;
    semanticSupport: boolean;
    validationReason: string | null;
  }>,
) {
  if (evidence.length === 0) return [];
  await transaction.requirementEvidence.createMany({
    data: evidence.map((item) => ({
      requirementId,
      version,
      sourceMessageId: item.sourceMessageId,
      quotation: item.quotation,
      startOffset: item.startOffset,
      endOffset: item.endOffset,
      sourceContentHash: item.sourceContentHash,
      validationStatus: item.validationStatus,
      semanticSupport: item.semanticSupport,
      validationReason: item.validationReason ?? null,
    })),
  });
  return transaction.requirementEvidence.findMany({ where: { requirementId, version } });
}

async function createsCycle(prisma: PrismaClient, projectId: string, fromId: string, toId: string): Promise<boolean> {
  const edges = await prisma.requirementDependency.findMany({
    where: { projectId, status: "VALIDATED", toRequirementId: { not: null } },
    select: { fromRequirementId: true, toRequirementId: true },
  });
  const next = new Map<string, string[]>();
  for (const edge of edges)
    if (edge.toRequirementId)
      next.set(edge.fromRequirementId, [...(next.get(edge.fromRequirementId) ?? []), edge.toRequirementId]);
  const seen = new Set<string>();
  const visit = (node: string): boolean => {
    if (node === fromId) return true;
    if (seen.has(node)) return false;
    seen.add(node);
    return (next.get(node) ?? []).some(visit);
  };
  return visit(toId);
}

function contradictionDescription(first: string, second: string): string | undefined {
  const normalize = (value: string) =>
    new Set(
      (value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
        (token) => token.length > 3 && !["must", "should", "will", "with", "from"].includes(token),
      ),
    );
  const firstTokens = normalize(first);
  const secondTokens = normalize(second);
  const overlap = [...firstTokens].filter((token) => secondTokens.has(token));
  const firstNegative = /\b(not|no|never|without|mustn't|cannot)\b/i.test(first);
  const secondNegative = /\b(not|no|never|without|mustn't|cannot)\b/i.test(second);
  if (overlap.length > 0 && firstNegative !== secondNegative)
    return `Client statements conflict on: ${overlap.slice(0, 5).join(", ")}.`;
  return undefined;
}

export async function reviewDependency(
  prisma: PrismaClient,
  input: { projectId: string; dependencyId: string; status: "VALIDATED" | "REJECTED"; userId: string },
) {
  const existing = await prisma.requirementDependency.findFirst({
    where: { id: input.dependencyId, projectId: input.projectId },
  });
  if (!existing) throw new AppError("DEPENDENCY_NOT_FOUND", "The requested dependency was not found.", 404);
  if (existing.status === input.status) return existing;
  const updated = await prisma.requirementDependency.update({
    where: { id: existing.id },
    data: {
      status: input.status,
      ...(input.status === "VALIDATED" ? { validatedAt: new Date() } : { validatedAt: null }),
    },
  });
  await prisma.auditEvent.create({
    data: {
      projectId: input.projectId,
      actorId: input.userId,
      action: `DEPENDENCY_${input.status}`,
      metadata: { dependencyId: existing.id },
    },
  });
  return updated;
}

function isEmptyJsonArray(value: unknown): boolean {
  return !Array.isArray(value) || value.length === 0;
}
