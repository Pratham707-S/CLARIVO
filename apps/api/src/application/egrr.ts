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
import {
  isAnswerRelevantToClarification,
  isSemanticallySimilarQuestion,
  reconcileProjectClarifications,
} from "./clarification-reconciliation.js";
import { hasSufficientEvidence, validateEvidence } from "./evidence.js";
import { enqueueReportRefresh } from "./report.js";

type Tx = Prisma.TransactionClient;

export async function reviseRequirement(
  prisma: PrismaClient,
  input: {
    projectId: string;
    requirementId: string;
    userId: string | null;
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
  if (!input.transaction)
    await recomputeBlockers(prisma, {
      projectId: input.projectId,
      ...(input.userId ? { userId: input.userId } : {}),
    });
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
  const result = await prisma.$transaction(async (transaction) => {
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
    const updated = await transaction.requirement.updateMany({
      where: { id: input.requirementId, projectId: input.projectId, version: input.expectedVersion },
      data: { approvalStatus: input.decision },
    });
    if (updated.count !== 1)
      throw new AppError("REQUIREMENT_VERSION_CONFLICT", "The requirement changed before your review was saved.", 409);
    await transaction.requirementVersion.updateMany({
      where: { requirementId: input.requirementId, version: current.version },
      data: { approvalStatus: input.decision, decision: input.decision },
    });
    const requirement = await transaction.requirement.findUniqueOrThrow({ where: { id: input.requirementId } });
    await transaction.auditEvent.create({
      data: {
        projectId: input.projectId,
        actorId: input.userId,
        action: `REQUIREMENT_${input.decision}`,
        metadata: { requirementId: input.requirementId, version: current.version, reason: input.reason },
      },
    });
    return { requirement, evidence: current.evidence };
  });
  // A review changes whether the requirement contributes a blocker. Reconcile
  // immediately so clients do not have to rerun AI analysis to see the result.
  await recomputeBlockers(prisma, { projectId: input.projectId, userId: input.userId });
  return result;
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
  const persisted = await prisma.$transaction(async (transaction) => {
    const clarification = await transaction.clarification.findFirst({
      where: { id: input.clarificationId, projectId: input.projectId },
    });
    if (!clarification)
      throw new AppError("CLARIFICATION_NOT_FOUND", "The requested clarification could not be found.", 404);
    if (clarification.status !== "OPEN")
      throw new AppError("CLARIFICATION_ALREADY_CLOSED", "This clarification is already closed.", 409);

    const answer = input.answer?.trim();
    if (input.status === "RESOLVED" && !answer)
      throw new AppError("CLARIFICATION_EVIDENCE_REQUIRED", "A resolved clarification needs an answer.", 422);

    if (input.status === "DISMISSED") {
      const updated = await transaction.clarification.update({
        where: { id: input.clarificationId },
        data: { status: "DISMISSED" },
      });
      await transaction.auditEvent.create({
        data: {
          projectId: input.projectId,
          actorId: input.userId,
          action: "CLARIFICATION_DISMISSED",
          metadata: { clarificationId: input.clarificationId },
        },
      });
      return { clarification: updated, sourceMessageId: null as string | null, answer };
    }

    let sourceMessage: { id: string; content: string; createdAt: Date } | null = null;
    if (input.sourceMessageId) {
      sourceMessage = await transaction.sourceMessage.findFirst({
        where: { id: input.sourceMessageId, projectId: input.projectId },
        select: { id: true, content: true, createdAt: true },
      });
      if (!sourceMessage)
        throw new AppError("SOURCE_MESSAGE_NOT_FOUND", "The source message does not belong to this project.", 404);
      if (answer && sourceMessage.content !== answer)
        throw new AppError(
          "CLARIFICATION_SOURCE_MISMATCH",
          "The submitted answer does not match its source message.",
          422,
        );
    } else {
      // Reuse source evidence on an identical retry after an AI failure.
      const priorEvents = await transaction.auditEvent.findMany({
        where: { projectId: input.projectId, action: "CLARIFICATION_ANSWER_SUBMITTED" },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { metadata: true },
      });
      const priorSourceId = priorEvents
        .map(
          (event) =>
            event.metadata as { clarificationId?: unknown; answer?: unknown; sourceMessageId?: unknown } | null,
        )
        .find(
          (metadata) =>
            metadata?.clarificationId === input.clarificationId &&
            metadata.answer === answer &&
            typeof metadata.sourceMessageId === "string",
        )?.sourceMessageId;
      if (typeof priorSourceId === "string") {
        sourceMessage = await transaction.sourceMessage.findFirst({
          where: { id: priorSourceId, projectId: input.projectId },
          select: { id: true, content: true, createdAt: true },
        });
      }
      if (!sourceMessage) {
        sourceMessage = await transaction.sourceMessage.create({
          data: { projectId: input.projectId, content: answer!, channel: "client-portal" },
          select: { id: true, content: true, createdAt: true },
        });
      }
    }

    const existingAnswerEvent = await transaction.auditEvent.findFirst({
      where: { projectId: input.projectId, action: "CLARIFICATION_ANSWER_SUBMITTED" },
      orderBy: { createdAt: "desc" },
      select: { metadata: true },
    });
    const metadata = existingAnswerEvent?.metadata as { clarificationId?: unknown; sourceMessageId?: unknown } | null;
    if (metadata?.clarificationId !== input.clarificationId || metadata.sourceMessageId !== sourceMessage.id) {
      await transaction.auditEvent.create({
        data: {
          projectId: input.projectId,
          actorId: input.userId,
          action: "CLARIFICATION_ANSWER_SUBMITTED",
          metadata: { clarificationId: input.clarificationId, answer, sourceMessageId: sourceMessage.id },
        },
      });
    }

    // Do not close yet. The open question and its requirement link are needed
    // by EGRR analysis to create an evidence-backed requirement revision.
    return { clarification, sourceMessageId: sourceMessage.id, answer };
  });

  if (input.status === "RESOLVED" && persisted.sourceMessageId && input.provider) {
    // Provider failures are surfaced. The source answer remains persisted and
    // the clarification remains open, so a retry can safely resume analysis.
    await runProjectAnalysis(
      { prisma, provider: input.provider, model: input.model ?? "gemini-2.5-flash" },
      { projectId: input.projectId, idempotencyKey: `clarification-analysis-${persisted.sourceMessageId}` },
    );
    await reconcileProjectClarifications(prisma, { projectId: input.projectId, actorId: input.userId });
    // Finalize this specific answer only when EGRR has attached it as valid
    // evidence to the current, confirmed requirement version and no linked
    // conflict remains. This also handles older clarifications that had no
    // requirementId when they were first created.
    const currentClarification = await prisma.clarification.findFirstOrThrow({
      where: { id: input.clarificationId, projectId: input.projectId },
    });
    let requirementId = currentClarification.requirementId;
    if (!requirementId && persisted.answer) {
      const requirements = await prisma.requirement.findMany({
        where: { projectId: input.projectId, approvalStatus: { not: "REJECTED" } },
        select: { id: true, description: true, unresolvedDecisions: true },
      });
      const matches = requirements.filter((requirement) => {
        const decisions = Array.isArray(requirement.unresolvedDecisions)
          ? requirement.unresolvedDecisions.filter((decision): decision is string => typeof decision === "string")
          : [];
        return (
          decisions.some((decision) => isSemanticallySimilarQuestion(currentClarification.question, decision)) ||
          isSemanticallySimilarQuestion(currentClarification.question, requirement.description)
        );
      });
      if (matches.length === 1) {
        requirementId = matches[0]!.id;
        await prisma.clarification.updateMany({
          where: { id: currentClarification.id, projectId: input.projectId, requirementId: null },
          data: { requirementId },
        });
      }
    }
    if (requirementId && persisted.sourceMessageId) {
      const [requirement, openConflicts] = await Promise.all([
        prisma.requirement.findFirst({
          where: { id: requirementId, projectId: input.projectId },
          include: { evidence: { where: { sourceMessageId: persisted.sourceMessageId } } },
        }),
        prisma.requirementConflict.count({
          where: { projectId: input.projectId, requirementId, status: "OPEN" },
        }),
      ]);
      const answerIsGrounded = Boolean(
        requirement &&
        requirement.classification === "CONFIRMED" &&
        requirement.validationStatus === "VALID" &&
        requirement.evidence.some(
          (evidence) =>
            evidence.version === requirement.version &&
            evidence.validationStatus === "VALID" &&
            evidence.semanticSupport,
        ),
      );
      if (answerIsGrounded && openConflicts === 0) {
        const closed = await prisma.clarification.updateMany({
          where: { id: currentClarification.id, projectId: input.projectId, status: "OPEN" },
          data: { status: "RESOLVED", requirementId },
        });
        if (closed.count === 1) {
          await prisma.interviewQuestion.updateMany({
            where: { clarificationId: currentClarification.id, status: { in: ["OPEN", "SKIPPED"] } },
            data: { status: "ANSWERED", answeredAt: new Date() },
          });
          const remainingOpen = await prisma.clarification.count({
            where: { projectId: input.projectId, requirementId, status: "OPEN" },
          });
          if (remainingOpen === 0) {
            await prisma.requirement.update({
              where: { id: requirementId },
              data: { clarificationStatus: "RESOLVED", unresolvedDecisions: [] },
            });
          }
          await prisma.auditEvent.create({
            data: {
              projectId: input.projectId,
              actorId: input.userId,
              action: "CLARIFICATION_RESOLVED",
              metadata: {
                clarificationId: currentClarification.id,
                sourceMessageId: persisted.sourceMessageId,
                answer: persisted.answer,
                reconciledWithCurrentRequirementEvidence: true,
              },
            },
          });
        }
      }
    }
    await enqueueReportRefresh(prisma, input.projectId, 1).catch(() => undefined);
  } else if (input.status === "RESOLVED" && persisted.sourceMessageId && !input.provider) {
    // An unlinked question may be resolved directly. A linked requirement needs
    // the analyzer to validate and attach the answer as current-version evidence.
    if (
      !persisted.clarification.requirementId &&
      persisted.answer &&
      isAnswerRelevantToClarification(persisted.clarification.question, persisted.answer)
    ) {
      await prisma.clarification.updateMany({
        where: { id: input.clarificationId, projectId: input.projectId, status: "OPEN" },
        data: { status: "RESOLVED" },
      });
    }
  } else if (input.status === "DISMISSED") {
    await enqueueReportRefresh(prisma, input.projectId, 1).catch(() => undefined);
  }

  return prisma.clarification.findFirstOrThrow({
    where: { id: input.clarificationId, projectId: input.projectId },
  });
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
        requirement.approvalStatus !== "REJECTED" &&
        (requirement.classification === "MISSING" ||
          requirement.classification === "UNCLEAR" ||
          requirement.validationStatus === "INVALID")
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
