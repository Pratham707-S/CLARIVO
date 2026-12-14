import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { AnalysisOutputSchema, type AnalysisOutput } from "@clarivo/contracts";
import { AppError } from "../http/errors.js";
import {
  filterNewClarifications,
  isAnswerRelevantToClarification,
  isSemanticallySimilarQuestion,
  reconcileProjectClarifications,
} from "./clarification-reconciliation.js";
import { evidenceAdjustedClassification, resolveEvidenceOffsets, validateEvidence } from "./evidence.js";
import { reviseRequirement } from "./egrr.js";
import { AIProviderError, type AIProvider } from "../integrations/ai/provider.js";
import { recomputeBlockers, writeVersion } from "./egrr.js";
import {
  extractStructuredProjectFacts,
  isExplicitExclusionEvidence,
  objectiveGroundedInEvidence,
} from "./project-facts.js";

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
        const normalized = resolveEvidenceOffsets(item, sourceMessage);
        const validation = validateEvidence(normalized, sourceMessage, candidate.description);
        return {
          ...normalized,
          validationStatus: validation.status,
          semanticSupport: validation.semanticSupport,
          sourceContentHash: validation.sourceContentHash,
          validationReason: validation.reason ?? null,
        };
      });
      const classification = evidenceAdjustedClassification(
        candidate.classification,
        evidence.map((item) => ({ status: item.validationStatus, semanticSupport: item.semanticSupport })),
      );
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
  input: { projectId: string; idempotencyKey: string; force?: boolean },
) {
  const [messages, existingRequirements, technicalPlans, openClarifications] = await Promise.all([
    dependencies.prisma.sourceMessage.findMany({
      where: { projectId: input.projectId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
    dependencies.prisma.requirement.findMany({
      where: { projectId: input.projectId },
      orderBy: { id: "asc" },
      select: { id: true, version: true, description: true, classification: true },
    }),
    dependencies.prisma.technicalPlan.findMany({
      where: { projectId: input.projectId },
      orderBy: { id: "asc" },
      select: { id: true, recommendations: true, requirementReferences: { select: { requirementId: true } } },
    }),
    dependencies.prisma.clarification.findMany({
      where: { projectId: input.projectId, status: "OPEN" },
      orderBy: { question: "asc" },
      select: { question: true, priority: true },
    }),
  ]);
  if (messages.length === 0)
    throw new AppError("NO_SOURCE_MESSAGES", "Add at least one client source message before analysis.", 400);
  const requestHash = hashAnalysisContext(messages, existingRequirements, technicalPlans, openClarifications);
  const scope = `analysis:start:${input.projectId}`;
  const completedForSameSource = input.force
    ? null
    : await dependencies.prisma.analysisRun.findFirst({
        where: { projectId: input.projectId, requestHash, status: "SUCCEEDED" },
        orderBy: { completedAt: "desc" },
      });
  if (completedForSameSource) {
    const [requirementCount, invalidEvidenceCount] = await Promise.all([
      dependencies.prisma.requirement.count({ where: { projectId: input.projectId } }),
      dependencies.prisma.requirementEvidence.count({
        where: { requirement: { projectId: input.projectId }, validationStatus: "INVALID" },
      }),
    ]);
    if (requirementCount > 0 && invalidEvidenceCount === 0)
      return { analysisRunId: completedForSameSource.id, status: "SUCCEEDED", requirementCount };
  }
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
    if (existing.status !== "failed")
      throw new AppError("ANALYSIS_IN_PROGRESS", "An analysis is already in progress for this request.", 409);
  }

  let runId: string;
  try {
    if (existing?.status === "failed") {
      const restarted = await dependencies.prisma.$transaction(async (transaction) => {
        const claimed = await transaction.analysisRun.updateMany({
          where: { projectId: input.projectId, idempotencyKey: input.idempotencyKey, status: "FAILED" },
          data: {
            status: "PENDING",
            model: dependencies.model,
            errorCode: null,
            completedAt: null,
            startedAt: null,
            activeProjectId: input.projectId,
          },
        });
        if (claimed.count !== 1)
          throw new AppError("ANALYSIS_IN_PROGRESS", "This analysis retry is already being processed.", 409);
        await transaction.idempotencyRecord.update({
          where: { scope_key: { scope, key: input.idempotencyKey } },
          data: { status: "pending" },
        });
        return transaction.analysisRun.findUniqueOrThrow({
          where: { projectId_idempotencyKey: { projectId: input.projectId, idempotencyKey: input.idempotencyKey } },
        });
      });
      runId = restarted.id;
    } else {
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
    }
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
    const providerOutput = await dependencies.provider.analyze({
      projectId: input.projectId,
      messages,
      existingRequirements,
      technicalPlans: technicalPlans.map((plan) => ({
        id: plan.id,
        modules: readTechnicalPlanModules(plan.recommendations),
        requirementIds: plan.requirementReferences.map((reference) => reference.requirementId),
      })),
      openClarifications,
    });
    const parsed = AnalysisOutputSchema.safeParse(providerOutput);
    if (!parsed.success)
      throw new AIProviderError("INVALID_AI_OUTPUT", "The AI response did not match the required structure.");
    const result = await persistAnalysis(
      dependencies.prisma,
      input.projectId,
      runId,
      scope,
      input.idempotencyKey,
      parsed.data,
      requestHash,
    );
    await reconcileProjectClarifications(dependencies.prisma, {
      projectId: input.projectId,
      messages,
      openQuestionsFromAnalysis: parsed.data.clarificationQuestions,
    });
    await recomputeBlockers(dependencies.prisma, { projectId: input.projectId });
    return result;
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
  requestHash: string,
) {
  return prisma.$transaction(
    async (transaction) => {
      const [currentMessages, currentRequirements, currentPlans, currentClarifications] = await Promise.all([
        transaction.sourceMessage.findMany({
          where: { projectId },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        }),
        transaction.requirement.findMany({
          where: { projectId },
          orderBy: { id: "asc" },
          select: { id: true, version: true, description: true, classification: true },
        }),
        transaction.technicalPlan.findMany({
          where: { projectId },
          orderBy: { id: "asc" },
          select: { id: true, recommendations: true, requirementReferences: { select: { requirementId: true } } },
        }),
        transaction.clarification.findMany({
          where: { projectId, status: "OPEN" },
          orderBy: { question: "asc" },
          select: { question: true, priority: true },
        }),
      ]);
      if (
        hashAnalysisContext(currentMessages, currentRequirements, currentPlans, currentClarifications) !== requestHash
      )
        throw new AppError(
          "ANALYSIS_STALE",
          "Project evidence or decisions changed during analysis. Retry using the latest project state.",
          409,
        );
      const messages = currentMessages;
      const intelligence = await validateAndPersistIntelligence(transaction, projectId, output.intelligence, messages);
      const resolvedClarifications = await transaction.clarification.findMany({
        where: { projectId, status: "RESOLVED" },
        select: { id: true, question: true },
      });
      const createdRequirements = [];
      for (const candidate of output.requirements) {
        const normalizedEvidence = candidate.evidence.map((evidence) =>
          resolveEvidenceOffsets(
            evidence,
            messages.find((message) => message.id === evidence.sourceMessageId),
          ),
        );
        const validations = normalizedEvidence.map((evidence) =>
          validateEvidence(
            evidence,
            messages.find((message) => message.id === evidence.sourceMessageId),
            candidate.description,
          ),
        );
        const validEvidence = validations.filter((item) => item.status === "VALID");
        const candidateSourceIds = new Set(
          normalizedEvidence.flatMap((evidence, index) =>
            validations[index]?.status === "VALID" ? [evidence.sourceMessageId] : [],
          ),
        );
        const matchingRevisions = intelligence.contradictions.filter(
          (relation) =>
            relation.kind === "REVISION" &&
            relation.proposedDescription &&
            candidateSourceIds.has(relation.sourceMessageId) &&
            (relation.proposedDescription.trim() === candidate.description.trim() ||
              isSemanticallySimilar(relation.proposedDescription, candidate.description)),
        );
        const proposedRevision = matchingRevisions.length === 1 ? matchingRevisions[0] : undefined;
        const clientUnresolvedDecisions = candidate.unresolvedDecisions.filter(
          (decision) =>
            !isDeveloperOwnedTechnicalDecision(decision) &&
            !resolvedClarifications.some((rc) => isSemanticallySimilarQuestion(rc.question, decision)),
        );
        let classification = evidenceAdjustedClassification(candidate.classification, validations);
        if (isDeferredScopeDescription(candidate.description)) {
          classification = "SUGGESTED";
        }
        let existingRequirement = await transaction.requirement.findFirst({
          where: {
            projectId,
            description: candidate.description,
          },
          include: { evidence: true },
        });
        const projectRequirements = await transaction.requirement.findMany({
          where: { projectId },
          include: { evidence: true },
        });
        if (!existingRequirement && isCompoundRedundantCandidate(candidate.description, projectRequirements)) {
          continue;
        }
        if (!existingRequirement) {
          existingRequirement =
            projectRequirements.find((item) => isSemanticallySimilar(item.description, candidate.description)) ?? null;
        }
        if (proposedRevision) {
          const target = projectRequirements.find((item) => item.id === proposedRevision.requirementId);
          if (target && target.description !== candidate.description.trim()) {
            const revisionClassification = classification === "SUGGESTED" ? "UNCLEAR" : classification;
            await reviseRequirement(prisma, {
              projectId,
              requirementId: target.id,
              userId: null,
              transaction,
              revision: {
                description: candidate.description,
                classification: revisionClassification,
                evidence: normalizedEvidence,
                unresolvedDecisions: clientUnresolvedDecisions,
                changeReason: "Evidence-backed client revision proposed by AI; developer approval is required.",
                expectedVersion: target.version,
              },
            });
          }
          // A revision is reconciled against its existing requirement, never
          // persisted as a second overlapping requirement.
          continue;
        }
        if (existingRequirement) {
          const existingTokens = tokenizeDescription(existingRequirement.description);
          const candidateTokens = tokenizeDescription(candidate.description);
          let addedTokens = 0;
          for (const token of candidateTokens) {
            if (!existingTokens.has(token)) addedTokens += 1;
          }
          const materiallyExtends =
            candidate.description.trim() !== existingRequirement.description.trim() &&
            addedTokens >= 2 &&
            validations.some((v) => v.status === "VALID");

          const targetVersion = materiallyExtends ? existingRequirement.version + 1 : existingRequirement.version;
          const newEvidence: Array<{
            requirementId: string;
            sourceMessageId: string;
            quotation: string;
            startOffset: number;
            endOffset: number;
            version: number;
            validationStatus: "VALID" | "INVALID";
            semanticSupport: boolean;
            sourceContentHash: string;
            validationReason?: string;
          }> = [];
          for (const [index, evidence] of normalizedEvidence.entries()) {
            const validation = validations[index]!;
            const current = existingRequirement.evidence.find(
              (item) =>
                item.version === existingRequirement.version &&
                item.sourceMessageId === evidence.sourceMessageId &&
                item.quotation === evidence.quotation,
            );
            if (
              !materiallyExtends &&
              current &&
              current.validationStatus === "INVALID" &&
              validation.status === "VALID"
            )
              await transaction.requirementEvidence.update({
                where: { id: current.id },
                data: {
                  startOffset: evidence.startOffset,
                  endOffset: evidence.endOffset,
                  validationStatus: validation.status,
                  semanticSupport: validation.semanticSupport,
                  sourceContentHash: validation.sourceContentHash,
                  validationReason: null,
                },
              });
            else if (!current || materiallyExtends)
              newEvidence.push({
                requirementId: existingRequirement.id,
                ...evidence,
                version: targetVersion,
                validationStatus: validation.status,
                semanticSupport: validation.semanticSupport,
                sourceContentHash: validation.sourceContentHash,
                ...(validation.reason ? { validationReason: validation.reason } : {}),
              });
          }

          if (materiallyExtends) {
            // Preserve prior-version evidence on the new version and record a full RequirementVersion
            const priorValidEvidence = existingRequirement.evidence.filter(
              (ev) =>
                ev.version === existingRequirement.version &&
                !newEvidence.some((ne) => ne.sourceMessageId === ev.sourceMessageId && ne.quotation === ev.quotation),
            );
            const nextValidationStatus =
              validations.length === 0
                ? "UNVALIDATED"
                : validEvidence.length === validations.length
                  ? "VALID"
                  : "INVALID";
            await transaction.requirement.update({
              where: { id: existingRequirement.id },
              data: {
                description: candidate.description,
                version: targetVersion,
                approvalStatus: "PENDING",
                classification,
                validationStatus: nextValidationStatus,
                unresolvedDecisions: clientUnresolvedDecisions,
                dependencyCandidates: candidate.dependencyCandidates,
                contradictionCandidates: candidate.contradictionCandidates,
                clarificationStatus:
                  clientUnresolvedDecisions.length > 0 ? "OPEN" : existingRequirement.clarificationStatus,
              },
            });
            await transaction.requirementVersion.create({
              data: {
                requirementId: existingRequirement.id,
                version: targetVersion,
                description: candidate.description,
                classification,
                validationStatus: nextValidationStatus,
                approvalStatus: "PENDING",
                snapshot: {
                  description: candidate.description,
                  classification,
                  changeReason: "Materially extended from new client evidence.",
                },
              },
            });
            if (existingRequirement.approvalStatus === "APPROVED") {
              await transaction.projectAgreement.updateMany({
                where: { projectId, status: { in: ["APPROVED", "PARTIALLY_APPROVED"] } },
                data: { status: "INVALIDATED" },
              });
              await transaction.technicalPlan.updateMany({
                where: { projectId, status: "APPROVED" },
                data: { status: "PROPOSED" },
              });
            }
            const carryOver = priorValidEvidence.map((ev) => ({
              requirementId: existingRequirement.id,
              sourceMessageId: ev.sourceMessageId,
              quotation: ev.quotation,
              startOffset: ev.startOffset,
              endOffset: ev.endOffset,
              version: targetVersion,
              validationStatus: ev.validationStatus,
              semanticSupport: ev.semanticSupport,
              sourceContentHash: ev.sourceContentHash,
            }));
            if (carryOver.length + newEvidence.length > 0) {
              await transaction.requirementEvidence.createMany({ data: [...carryOver, ...newEvidence] });
            }
          } else {
            if (existingRequirement.approvalStatus === "PENDING")
              await transaction.requirement.update({
                where: { id: existingRequirement.id },
                data: {
                  classification,
                  validationStatus:
                    validations.length === 0
                      ? "UNVALIDATED"
                      : validEvidence.length === validations.length
                        ? "VALID"
                        : "INVALID",
                  unresolvedDecisions: clientUnresolvedDecisions,
                  dependencyCandidates: candidate.dependencyCandidates,
                  contradictionCandidates: candidate.contradictionCandidates,
                  clarificationStatus:
                    clientUnresolvedDecisions.length > 0 ? "OPEN" : existingRequirement.clarificationStatus,
                },
              });
            if (newEvidence.length > 0) await transaction.requirementEvidence.createMany({ data: newEvidence });
          }
          continue;
        }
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
            clarificationStatus: clientUnresolvedDecisions.length > 0 ? "OPEN" : "DISMISSED",
            unresolvedDecisions: clientUnresolvedDecisions,
            dependencyCandidates: candidate.dependencyCandidates,
            contradictionCandidates: candidate.contradictionCandidates,
          },
        });
        await transaction.requirementEvidence.createMany({
          data: normalizedEvidence.map((evidence, index) => ({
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
      await materializeRequirementDependencies(transaction, projectId, runId, intelligence, messages);
      const [allProjectRequirements, allProjectConflicts] = await Promise.all([
        transaction.requirement.findMany({
          where: { projectId },
          select: { id: true, description: true, classification: true, unresolvedDecisions: true },
        }),
        transaction.requirementConflict.findMany({
          where: { projectId, status: "OPEN" },
          select: { description: true },
        }),
      ]);

      const [existingClarifications, openConflicts] = await Promise.all([
        transaction.clarification.findMany({
          where: { projectId },
          select: { id: true, question: true, status: true },
        }),
        transaction.requirementConflict.findMany({
          where: { projectId, status: "OPEN" },
          select: { description: true },
        }),
      ]);
      const revisionSubjects = intelligence.contradictions
        .filter((relation) => relation.kind === "REVISION" && relation.proposedDescription)
        .map((relation) => {
          const previous = currentRequirements.find((requirement) => requirement.id === relation.requirementId);
          return `${previous?.description ?? ""} ${relation.proposedDescription ?? ""}`.trim();
        });
      const prioritizedQuestions = output.clarificationQuestions
        .filter(
          (question) => !revisionSubjects.some((subject) => isSemanticallySimilarQuestion(question.question, subject)),
        )
        .map((question) => ({
          ...question,
          priority: prioritizeClarification(
            question.question,
            question.priority,
            intelligence,
            allProjectRequirements,
            allProjectConflicts,
          ),
        }));
      const filteredClarifications = filterNewClarifications(
        prioritizedQuestions.filter((q) => !isDeveloperOwnedTechnicalDecision(q.question)),
        existingClarifications,
        openConflicts,
      );
      if (filteredClarifications.length > 0) {
        await transaction.clarification.createMany({
          data: filteredClarifications.map((question) => {
            const matches = allProjectRequirements.filter((requirement) => {
              const decisions = Array.isArray(requirement.unresolvedDecisions)
                ? requirement.unresolvedDecisions.filter((item): item is string => typeof item === "string")
                : [];
              return (
                decisions.some((decision) => isSemanticallySimilarQuestion(decision, question.question)) ||
                isSemanticallySimilarQuestion(requirement.description, question.question)
              );
            });
            return {
              projectId,
              analysisRunId: runId,
              requirementId: matches.length === 1 ? matches[0]!.id : null,
              question: question.question,
              priority: question.priority,
            };
          }),
        });
      }
      // FINAL-03: Ensure every requirement's client-owned unresolvedDecisions has an actionable OPEN clarification
      const reqsWithDecisions = await transaction.requirement.findMany({
        where: { projectId },
        select: { id: true, unresolvedDecisions: true },
      });
      const allClarificationsNow = await transaction.clarification.findMany({
        where: { projectId },
        select: { id: true, question: true, status: true, requirementId: true },
      });
      const decisionClarifications: Array<{
        projectId: string;
        analysisRunId: string;
        requirementId: string;
        question: string;
        priority: "HIGH" | "MEDIUM" | "LOW";
      }> = [];
      for (const req of reqsWithDecisions) {
        const decisions = Array.isArray(req.unresolvedDecisions)
          ? req.unresolvedDecisions.filter((d): d is string => typeof d === "string" && d.trim().length > 0)
          : [];
        for (const decision of decisions) {
          if (isDeveloperOwnedTechnicalDecision(decision)) continue;
          const questionText = decision.trim().endsWith("?")
            ? decision.trim()
            : `Please clarify or decide: ${decision.trim()}`;
          const alreadyCovered = [...allClarificationsNow, ...decisionClarifications].some(
            (c) =>
              isSemanticallySimilarQuestion(c.question, questionText) ||
              isSemanticallySimilarQuestion(c.question, decision),
          );
          if (!alreadyCovered) {
            decisionClarifications.push({
              projectId,
              analysisRunId: runId,
              requirementId: req.id,
              question: questionText,
              priority: "HIGH",
            });
          }
        }
      }
      if (decisionClarifications.length > 0) {
        await transaction.clarification.createMany({ data: decisionClarifications });
      }
      // Every persisted contradiction needs an actionable client decision, even
      // when Gemini emits the conflict signal but omits clarificationQuestions.
      const persistedConflicts = await transaction.requirementConflict.findMany({
        where: { projectId, status: "OPEN" },
        include: {
          firstMessage: { select: { content: true } },
          secondMessage: { select: { content: true } },
        },
      });
      const openClarificationsForConflicts = await transaction.clarification.findMany({
        where: { projectId, status: "OPEN" },
        select: { id: true, question: true, requirementId: true },
      });
      const conflictClarifications: Array<{
        projectId: string;
        analysisRunId: string;
        requirementId: string | null;
        question: string;
        priority: "HIGH";
      }> = [];
      for (const conflict of persistedConflicts) {
        const question = `These client statements conflict: “${truncateEvidence(conflict.firstMessage.content)}” and “${truncateEvidence(conflict.secondMessage.content)}”. Which rule should the project follow?`;
        const allOpenConflictClarifications = [...openClarificationsForConflicts, ...conflictClarifications];
        const covering =
          allOpenConflictClarifications.find(
            (item) =>
              item.requirementId === conflict.requirementId && /^please clarify or decide:/i.test(item.question),
          ) ??
          allOpenConflictClarifications.find((item) =>
            hasConflictQuestionOverlap(item.question, conflict.firstMessage.content, conflict.secondMessage.content),
          ) ??
          allOpenConflictClarifications.find(
            (item) =>
              (item.requirementId === conflict.requirementId &&
                isSemanticallySimilarQuestion(item.question, question)) ||
              isSemanticallySimilarQuestion(item.question, conflict.description),
          );
        if (covering) {
          if ("id" in covering)
            await transaction.clarification.update({
              where: { id: covering.id },
              data: { question, priority: "HIGH", requirementId: conflict.requirementId },
            });
        } else
          conflictClarifications.push({
            projectId,
            analysisRunId: runId,
            requirementId: conflict.requirementId,
            question,
            priority: "HIGH",
          });
      }
      if (conflictClarifications.length > 0)
        await transaction.clarification.createMany({ data: conflictClarifications });
      const [existingDraft, latestMessages, latestClarifications] = await Promise.all([
        transaction.briefDraft.findUnique({ where: { projectId } }),
        transaction.sourceMessage.findMany({ where: { projectId }, orderBy: { createdAt: "asc" } }),
        transaction.clarification.findMany({
          where: { projectId },
          orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
        }),
      ]);
      const extractedFacts = extractStructuredProjectFacts(latestMessages);
      const groundedExclusionFacts = intelligence.facts
        .filter((fact) => fact.kind === "EXCLUSION")
        .filter((fact) => {
          const source = latestMessages.find((message) => message.id === fact.sourceMessageId);
          return Boolean(
            source &&
            source.content.includes(fact.evidenceQuotation) &&
            isExplicitExclusionEvidence(fact.evidenceQuotation),
          );
        })
        .map((fact) => fact.value.trim())
        .filter(Boolean);
      const structuredFacts = {
        ...extractedFacts,
        exclusions: [...new Set([...extractedFacts.exclusions, ...groundedExclusionFacts])],
      };
      const briefContent = {
        ...output.briefDraft,
        objective: objectiveGroundedInEvidence(output.briefDraft.objective ?? output.projectObjective, messages),
        projectObjective: objectiveGroundedInEvidence(output.projectObjective, messages),
        scopeAmbiguities: output.scopeAmbiguities,
        budget: structuredFacts.budget,
        timeline: structuredFacts.timeline,
        targetUsers: structuredFacts.targetUsers,
        targetAudience: structuredFacts.targetUsers,
        exclusions: structuredFacts.exclusions,
        futureScope: structuredFacts.futureScope,
        structuredFacts,
        evidenceBackedFacts: intelligence.facts,
        clarifications: latestClarifications.map((item) => ({
          id: item.id,
          question: item.question,
          priority: item.priority,
          status: item.status,
        })),
      };
      if (!existingDraft)
        await transaction.briefDraft.create({ data: { projectId, analysisRunId: runId, content: briefContent } });
      else if (!existingDraft.manuallyEdited)
        await transaction.briefDraft.update({
          where: { projectId },
          data: { analysisRunId: runId, content: briefContent, version: { increment: 1 } },
        });
      await transaction.analysisRun.update({
        where: { id: runId },
        data: { intelligence: intelligence as Prisma.InputJsonValue },
      });
      const scopeChanges = await transaction.scopeChangeRequest.findMany({
        where: {
          projectId,
          status: "PENDING",
          sourceMessageId: { in: intelligence.scopeImpacts.map((impact) => impact.sourceMessageId) },
        },
        select: { id: true, sourceMessageId: true },
      });
      for (const change of scopeChanges) {
        const impact = intelligence.scopeImpacts.find(
          (candidate) => candidate.sourceMessageId === change.sourceMessageId,
        );
        if (impact)
          await transaction.scopeChangeRequest.update({
            where: { id: change.id },
            data: { impact: impact as Prisma.InputJsonValue },
          });
      }
      const requirementCount = await transaction.requirement.count({ where: { projectId } });
      const result = { analysisRunId: runId, status: "SUCCEEDED", requirementCount };
      await transaction.analysisRun.update({
        where: { id: runId },
        data: { status: "SUCCEEDED", completedAt: new Date(), activeProjectId: null },
      });
      await transaction.idempotencyRecord.update({
        where: { scope_key: { scope, key: idempotencyKey } },
        data: { status: "completed", response: result },
      });
      return result;
    },
    { maxWait: 10000, timeout: 30000, isolationLevel: "Serializable" },
  );
}

type Intelligence = AnalysisOutput["intelligence"];

function hashAnalysisContext(
  messages: Array<{ id: string; content: string; channel: string; createdAt: Date }>,
  requirements: Array<{ id: string; version: number; description: string; classification: string }>,
  plans: Array<{
    id: string;
    recommendations: Prisma.JsonValue;
    requirementReferences: Array<{ requirementId: string }>;
  }>,
  clarifications: Array<{ question: string; priority: string }>,
): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        messages: messages.map(({ id, content, channel, createdAt }) => ({ id, content, channel, createdAt })),
        requirements: requirements
          .map(({ id, version, description, classification }) => ({ id, version, description, classification }))
          .sort((a, b) => a.id.localeCompare(b.id)),
        plans: plans
          .map((plan) => ({
            id: plan.id,
            recommendations: plan.recommendations,
            requirementIds: plan.requirementReferences.map((reference) => reference.requirementId).sort(),
          }))
          .sort((a, b) => a.id.localeCompare(b.id)),
        clarifications: clarifications
          .map(({ question, priority }) => ({ question, priority }))
          .sort((a, b) => a.question.localeCompare(b.question)),
      }),
    )
    .digest("hex");
}

function readTechnicalPlanModules(value: unknown): string[] {
  if (!value || typeof value !== "object" || !("modules" in value) || !Array.isArray(value.modules)) return [];
  return value.modules.flatMap((item) =>
    item && typeof item === "object" && "name" in item && typeof item.name === "string" ? [item.name] : [],
  );
}

async function validateAndPersistIntelligence(
  transaction: Prisma.TransactionClient,
  projectId: string,
  proposed: Intelligence,
  messages: Array<{ id: string; content: string; channel: string; createdAt: Date }>,
): Promise<Intelligence> {
  const [requirements, dependencies, plans] = await Promise.all([
    transaction.requirement.findMany({
      where: { projectId },
      include: { evidence: true },
    }),
    transaction.requirementDependency.findMany({
      where: { projectId },
      select: { fromRequirementId: true, toRequirementId: true, status: true },
    }),
    transaction.technicalPlan.findMany({ where: { projectId }, select: { id: true, recommendations: true } }),
  ]);
  const messageById = new Map(messages.map((message) => [message.id, message]));
  const requirementById = new Map(requirements.map((requirement) => [requirement.id, requirement]));
  const planById = new Map(plans.map((plan) => [plan.id, plan]));
  const hasExactEvidence = (messageId: string, quotation: string) => {
    const message = messageById.get(messageId);
    return Boolean(message && quotation.trim() && message.content.includes(quotation.trim()));
  };

  const contradictions: Intelligence["contradictions"] = [];
  for (const relation of proposed.contradictions) {
    const requirement = requirementById.get(relation.requirementId);
    if (!requirement || !hasExactEvidence(relation.sourceMessageId, relation.evidenceQuotation)) continue;
    const openClarification =
      requirement.clarificationStatus === "OPEN"
        ? await transaction.clarification.findFirst({
            where: { projectId, requirementId: requirement.id, status: "OPEN" },
            select: { question: true },
          })
        : null;
    const answersOpenClarification = Boolean(
      openClarification &&
      isAnswerRelevantToClarification(openClarification.question, messageById.get(relation.sourceMessageId)!.content),
    );
    // Model labels cannot turn an unmarked new policy into an approved
    // replacement. Preserve it as a conflict unless the source message
    // explicitly signals a correction or replacement, or directly answers an
    // already-open clarification for this unclear requirement.
    const sourceText = messageById.get(relation.sourceMessageId)?.content ?? relation.evidenceQuotation;
    const normalizedRelation =
      relation.kind === "REVISION" && !hasExplicitRevisionCue(sourceText) && !answersOpenClarification
        ? { ...relation, kind: "CONTRADICTION" as const }
        : relation.kind === "CONTRADICTION" && answersOpenClarification
          ? { ...relation, kind: "REVISION" as const }
          : relation;
    contradictions.push(normalizedRelation);
    if (normalizedRelation.kind !== "CONTRADICTION") continue;
    const priorEvidence = requirement.evidence.find(
      (evidence) =>
        evidence.version === requirement.version &&
        evidence.sourceMessageId !== relation.sourceMessageId &&
        hasExactEvidence(evidence.sourceMessageId, evidence.quotation),
    );
    if (!priorEvidence) continue;
    const pair = [priorEvidence.sourceMessageId, relation.sourceMessageId].sort();
    const [firstMessageId, secondMessageId] = pair as [string, string];
    const existing = await transaction.requirementConflict.findFirst({
      where: { projectId, firstMessageId, secondMessageId, requirementId: requirement.id },
    });
    // Re-analysis can return a stale contradiction signal after the client has
    // resolved that exact pair. Do not reopen the authoritative requirement;
    // a new conflicting message produces a different pair and is still gated.
    if (existing?.status === "RESOLVED") continue;
    if (!existing)
      await transaction.requirementConflict.create({
        data: {
          projectId,
          requirementId: requirement.id,
          firstMessageId,
          secondMessageId,
          description: relation.rationale,
        },
      });
    // A confirmed requirement cannot remain confirmed while its evidence is in
    // an unresolved contradiction. Preserve both source messages and require
    // review; an explicit REVISION is handled separately above.
    await transaction.requirement.updateMany({
      where: { id: requirement.id, projectId, classification: "CONFIRMED" },
      data: {
        classification: "UNCLEAR",
        approvalStatus: "PENDING",
        clarificationStatus: "OPEN",
        unresolvedDecisions: [relation.rationale],
      },
    });
  }

  const acceptedDependencies: Intelligence["dependencies"] = [];
  const graph = dependencies.flatMap((edge) =>
    edge.toRequirementId ? [[edge.fromRequirementId, edge.toRequirementId] as [string, string]] : [],
  );
  const explicitDependencies = deriveExplicitRequirementDependencies(messages, requirements);
  for (const relation of [...proposed.dependencies, ...explicitDependencies]) {
    if (
      relation.fromRequirementId === relation.toRequirementId ||
      !requirementById.has(relation.fromRequirementId) ||
      !requirementById.has(relation.toRequirementId)
    )
      continue;
    if (!hasExactEvidence(relation.sourceMessageId, relation.evidenceQuotation)) continue;
    if (await wouldCreateCycle(graph, relation.fromRequirementId, relation.toRequirementId)) continue;
    const duplicate = graph.some(
      ([fromId, toId]) => fromId === relation.fromRequirementId && toId === relation.toRequirementId,
    );
    if (duplicate) continue;
    const from = requirementById.get(relation.fromRequirementId)!;
    const to = requirementById.get(relation.toRequirementId)!;
    const rationale = `${from.description} depends on ${to.description}. ${relation.rationale}`;
    const acceptedRelation = { ...relation, rationale };
    await transaction.requirementDependency.create({
      data: {
        projectId,
        fromRequirementId: relation.fromRequirementId,
        toRequirementId: relation.toRequirementId,
        description: rationale,
        status: "PROPOSED",
        source: "AI",
      },
    });
    graph.push([relation.fromRequirementId, relation.toRequirementId]);
    acceptedDependencies.push(acceptedRelation);
  }

  const scopeImpacts = proposed.scopeImpacts.flatMap((impact) => {
    if (!hasExactEvidence(impact.sourceMessageId, impact.evidenceQuotation)) return [];
    const validPlans = impact.affectedTechnicalPlanIds.filter((id) => planById.has(id));
    const moduleNames = new Set(
      validPlans
        .flatMap((id) => readTechnicalPlanModules(planById.get(id)?.recommendations))
        .map((name) => name.toLocaleLowerCase()),
    );
    const evidenceWords = new Set(tokenizeDescription(impact.evidenceQuotation));
    const projectRequirementDescriptions = requirements.map((item) => item.description);
    const groundedModules = [...new Set(impact.affectedModules)].filter((name) => {
      if (moduleNames.has(name.toLocaleLowerCase())) return true;
      if (validPlans.length > 0) return false;
      const moduleTokens = tokenizeDescription(name);
      const supportedByEvidence = [...moduleTokens].some((token) => evidenceWords.has(token));
      const representsExistingCapability = projectRequirementDescriptions.some((description) =>
        [...moduleTokens].some((token) => tokenizeDescription(description).has(token)),
      );
      return supportedByEvidence && representsExistingCapability;
    });
    const proposedModules = [...new Set(impact.proposedModules)].filter((name) => {
      const moduleTokens = tokenizeDescription(name);
      return [...moduleTokens].some((token) => evidenceWords.has(token));
    });
    return [
      {
        ...impact,
        affectedRequirementIds: [...new Set(impact.affectedRequirementIds.filter((id) => requirementById.has(id)))],
        affectedTechnicalPlanIds: [...new Set(validPlans)],
        affectedModules: groundedModules,
        proposedModules: proposedModules.filter(
          (name) => !groundedModules.some((existing) => existing.toLocaleLowerCase() === name.toLocaleLowerCase()),
        ),
        deliveryConstraints: [
          ...new Set(
            impact.deliveryConstraints.filter((constraint) =>
              impact.evidenceQuotation.toLocaleLowerCase().includes(constraint.toLocaleLowerCase()),
            ),
          ),
        ],
      },
    ];
  });
  const facts = proposed.facts.filter((fact) => hasExactEvidence(fact.sourceMessageId, fact.evidenceQuotation));
  return { contradictions, dependencies: acceptedDependencies, scopeImpacts, facts };
}

function hasExplicitRevisionCue(text: string): boolean {
  return /\b(?:actually|instead|replace(?:d|ment)?|change(?:d)?\s+(?:the\s+)?(?:rule|policy|requirement)?\s*(?:to|with)|update(?:d)?\s+(?:the\s+)?(?:rule|policy|requirement)?|correction|no\s+longer|rather\s+than|from\s+now\s+on|going\s+forward|make\s+that|switch\s+to|the\s+new\s+(?:rule|policy)\s+is)\b/i.test(
    text,
  );
}

function truncateEvidence(text: string, maximum = 180): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  return normalized.length <= maximum ? normalized : `${normalized.slice(0, maximum - 1)}…`;
}

async function materializeRequirementDependencies(
  transaction: Prisma.TransactionClient,
  projectId: string,
  analysisRunId: string,
  intelligence: Intelligence,
  messages: Array<{ id: string; content: string }>,
): Promise<void> {
  const [requirements, existingEdges] = await Promise.all([
    transaction.requirement.findMany({
      where: { projectId },
      include: { evidence: { where: { validationStatus: "VALID" } } },
    }),
    transaction.requirementDependency.findMany({
      where: { projectId },
      select: { fromRequirementId: true, toRequirementId: true },
    }),
  ]);
  if (requirements.length < 2) return;

  const messageById = new Map(messages.map((message) => [message.id, message]));
  const requirementById = new Map(requirements.map((requirement) => [requirement.id, requirement]));
  const graph: Array<[string, string]> = existingEdges.flatMap((edge) =>
    edge.toRequirementId ? [[edge.fromRequirementId, edge.toRequirementId] as [string, string]] : [],
  );

  const candidates: Intelligence["dependencies"] = [...deriveExplicitRequirementDependencies(messages, requirements)];

  for (const requirement of requirements) {
    const firstEvidence = requirement.evidence[0];
    if (!firstEvidence || !messageById.get(firstEvidence.sourceMessageId)?.content.includes(firstEvidence.quotation)) {
      continue;
    }
    const rawCandidates = Array.isArray(requirement.dependencyCandidates) ? requirement.dependencyCandidates : [];
    for (const entry of rawCandidates) {
      if (!entry || typeof entry !== "object") continue;
      const targetDescription =
        ("relatedRequirementDescription" in entry ? String(entry.relatedRequirementDescription ?? "").trim() : "") ||
        ("targetDescription" in entry ? String(entry.targetDescription ?? "").trim() : "") ||
        ("description" in entry ? String(entry.description ?? "").trim() : "");
      const rationale =
        ("description" in entry ? String(entry.description ?? "").trim() : "") ||
        ("rationale" in entry ? String(entry.rationale ?? "").trim() : "");
      if (!targetDescription) continue;

      let bestTarget: { id: string; score: number } | undefined;
      let tied = false;
      for (const candidateTarget of requirements) {
        if (candidateTarget.id === requirement.id) continue;
        const score = dependencyPhraseMatch(targetDescription, candidateTarget.description);
        if (score < 0.55) continue;
        if (!bestTarget || score > bestTarget.score) {
          bestTarget = { id: candidateTarget.id, score };
          tied = false;
        } else if (score === bestTarget.score && bestTarget.id !== candidateTarget.id) {
          tied = true;
        }
      }
      if (bestTarget && !tied) {
        candidates.push({
          fromRequirementId: requirement.id,
          toRequirementId: bestTarget.id,
          sourceMessageId: firstEvidence.sourceMessageId,
          evidenceQuotation: firstEvidence.quotation,
          rationale:
            rationale || `Depends on "${requirementById.get(bestTarget.id)?.description ?? targetDescription}".`,
        });
      }
    }
  }

  let added = false;
  for (const relation of candidates) {
    if (
      relation.fromRequirementId === relation.toRequirementId ||
      !requirementById.has(relation.fromRequirementId) ||
      !requirementById.has(relation.toRequirementId)
    ) {
      continue;
    }
    if (await wouldCreateCycle(graph, relation.fromRequirementId, relation.toRequirementId)) continue;
    const duplicate = graph.some(
      ([fromId, toId]) => fromId === relation.fromRequirementId && toId === relation.toRequirementId,
    );
    if (duplicate) continue;

    const fromRequirement = requirementById.get(relation.fromRequirementId)!;
    const toRequirement = requirementById.get(relation.toRequirementId)!;
    const rationale = `${fromRequirement.description} depends on ${toRequirement.description}. ${relation.rationale}`;
    await transaction.requirementDependency.create({
      data: {
        projectId,
        fromRequirementId: relation.fromRequirementId,
        toRequirementId: relation.toRequirementId,
        description: rationale,
        status: "PROPOSED",
        source: "AI",
      },
    });
    graph.push([relation.fromRequirementId, relation.toRequirementId]);
    intelligence.dependencies.push({ ...relation, rationale });
    added = true;
  }

  if (added) {
    await transaction.analysisRun.update({
      where: { id: analysisRunId },
      data: { intelligence: intelligence as Prisma.InputJsonValue },
    });
  }
}

export function deriveExplicitRequirementDependencies(
  messages: Array<{ id: string; content: string }>,
  requirements: Array<{ id: string; description: string }>,
): Intelligence["dependencies"] {
  const relations: Intelligence["dependencies"] = [];
  const patterns = [
    { expression: /^(.+?)\s+(?:depends on|requires|cannot\b[^.!?]{0,50}?\buntil)\s+(.+)$/i, reverse: false },
    { expression: /^(.+?)\s+(?:is blocked|cannot proceed|can only proceed)\s+until\s+(.+)$/i, reverse: false },
    {
      expression:
        /^(.+?)\s+(?:can only|must)\s+(?:happen|occur|run|start|proceed|be (?:completed|confirmed|approved))\s+after\s+(.+)$/i,
      reverse: false,
    },
    { expression: /^(.+?)\s+must\b[^.!?]{0,50}?\bbefore\s+(.+)$/i, reverse: true },
  ];
  for (const message of messages) {
    for (const sentence of message.content
      .split(/(?<=[.!?])\s+|\n+/)
      .map((part) => part.trim())
      .filter(Boolean)) {
      for (const pattern of patterns) {
        const match = sentence.match(pattern.expression);
        if (!match?.[1] || !match[2]) continue;
        const left = normalizeDependencyPhrase(match[1]);
        const right = normalizeDependencyPhrase(match[2]);
        let best: { from: string; to: string; score: number } | undefined;
        let tied = false;
        for (const dependent of requirements)
          for (const prerequisite of requirements) {
            if (dependent.id === prerequisite.id) continue;
            const dependentPhrase = pattern.reverse ? right : left;
            const prerequisitePhrase = pattern.reverse ? left : right;
            const score =
              dependencyPhraseMatch(dependentPhrase, dependent.description) +
              dependencyPhraseMatch(prerequisitePhrase, prerequisite.description);
            if (score < 1.25) continue;
            if (!best || score > best.score) {
              best = { from: dependent.id, to: prerequisite.id, score };
              tied = false;
            } else if (score === best.score && (best.from !== dependent.id || best.to !== prerequisite.id)) tied = true;
          }
        if (best && !tied)
          relations.push({
            fromRequirementId: best.from,
            toRequirementId: best.to,
            sourceMessageId: message.id,
            evidenceQuotation: sentence,
            rationale: "The client explicitly described this prerequisite relationship.",
          });
        break;
      }
    }
  }
  return relations;
}

function normalizeDependencyPhrase(value: string): string {
  return value
    .replace(/^(?:the|a|an)\s+/i, "")
    .replace(/[.!?]+$/g, "")
    .trim();
}

function dependencyPhraseMatch(phrase: string, description: string): number {
  const phraseTokens = tokenizeDescription(phrase);
  const descriptionTokens = tokenizeDescription(description);
  if (phraseTokens.size === 0 || descriptionTokens.size === 0) return 0;
  let overlap = 0;
  for (const token of phraseTokens) if (descriptionTokens.has(token)) overlap += 1;
  return (overlap / phraseTokens.size) * 0.7 + (overlap / descriptionTokens.size) * 0.3;
}

async function wouldCreateCycle(edges: Array<[string, string]>, from: string, to: string): Promise<boolean> {
  const adjacency = new Map<string, string[]>();
  for (const [source, target] of edges) adjacency.set(source, [...(adjacency.get(source) ?? []), target]);
  const stack = [to];
  const visited = new Set<string>();
  while (stack.length) {
    const current = stack.pop()!;
    if (current === from) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    stack.push(...(adjacency.get(current) ?? []));
  }
  return false;
}

function prioritizeClarification(
  question: string,
  base: "HIGH" | "MEDIUM" | "LOW",
  intelligence: Intelligence,
  requirements: Array<{ id: string; description: string; classification: string; unresolvedDecisions: unknown }>,
  conflicts: Array<{ description: string }>,
): "HIGH" | "MEDIUM" | "LOW" {
  const linked = requirements.filter(
    (requirement) =>
      isSemanticallySimilarQuestion(question, requirement.description) ||
      (Array.isArray(requirement.unresolvedDecisions) &&
        requirement.unresolvedDecisions.some(
          (item) => typeof item === "string" && isSemanticallySimilarQuestion(question, item),
        )),
  );
  const isConflict = intelligence.contradictions.some(
    (item) => item.kind === "CONTRADICTION" && linked.some((requirement) => requirement.id === item.requirementId),
  );
  const highImpact =
    /\b(payment|price|budget|deadline|security|privacy|permission|refund|legal|safety|data loss|compliance)\b/i.test(
      question,
    );
  const uncertain = /\b(unclear|not sure|decide|confirm|which|whether|how many|how much)\b/i.test(question);
  const dependedOn = intelligence.dependencies.some((edge) =>
    linked.some((requirement) => edge.fromRequirementId === requirement.id || edge.toRequirementId === requirement.id),
  );
  const unresolved = linked.some(
    (requirement) => requirement.classification === "MISSING" || requirement.classification === "UNCLEAR",
  );
  const relatedConflictText = conflicts.some((conflict) =>
    isSemanticallySimilarQuestion(question, conflict.description),
  );
  if (isConflict || relatedConflictText || highImpact || (uncertain && unresolved)) return "HIGH";
  if (dependedOn || uncertain || unresolved) return base === "LOW" ? "MEDIUM" : base;
  return base;
}

function tokenizeDescription(value: string): Set<string> {
  const stopWords = new Set([
    "the",
    "and",
    "for",
    "with",
    "that",
    "this",
    "from",
    "must",
    "should",
    "will",
    "able",
    "have",
    "into",
    "are",
    "was",
    "is",
    "are",
    "be",
    "been",
    "before",
    "after",
    "until",
    "must",
    "can",
    "cannot",
    "will",
    "not",
    "captured",
    "confirmed",
    "time",
  ]);
  const synonyms: Record<string, string> = { payment: "pay", paid: "pay", orders: "order", ordering: "order" };
  return new Set(
    (value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
      .map((token) => (token.length > 4 && token.endsWith("s") ? token.slice(0, -1) : token))
      .map((token) => synonyms[token] ?? token)
      .filter((token) => token.length > 2 && !stopWords.has(token)),
  );
}

function hasConflictQuestionOverlap(question: string, firstEvidence: string, secondEvidence: string): boolean {
  const questionTokens = tokenizeDescription(question);
  const evidenceTokens = new Set([...tokenizeDescription(firstEvidence), ...tokenizeDescription(secondEvidence)]);
  let overlap = 0;
  for (const token of questionTokens) {
    if (evidenceTokens.has(token)) overlap += 1;
    if (overlap >= 2) return true;
  }
  return false;
}

export function isCompoundRedundantCandidate(
  candidateDescription: string,
  existingRequirements: Array<{ id: string; description: string; evidence: Array<{ sourceMessageId: string }> }>,
): boolean {
  if (existingRequirements.length < 2) return false;
  const synonyms: Record<string, string> = {
    reserve: "book",
    reservation: "book",
    check: "view",
    slot: "avail",
    slots: "avail",
    available: "avail",
    availability: "avail",
    online: "paymt",
    website: "web",
    cod: "paymt",
    cash: "paymt",
    prepaid: "paymt",
    payment: "paymt",
    payments: "paymt",
    pay: "paymt",
    upi: "paymt",
    card: "paymt",
    cards: "paymt",
    razorpay: "paymt",
    stripe: "paymt",
    checkout: "order",
  };
  const rootOf = (t: string) => (synonyms[t] ?? t).slice(0, 5);
  const candidateRoots = Array.from(new Set(Array.from(tokenizeDescription(candidateDescription)).map(rootOf)));
  if (candidateRoots.length < 4) return false;

  const coveredRoots = new Set<string>();
  let matchedReqCount = 0;

  for (const req of existingRequirements) {
    const reqRoots = new Set(Array.from(tokenizeDescription(req.description)).map(rootOf));
    // A compound candidate may paraphrase requirements extracted from
    // different messages. Evidence validates the candidate separately; duplicate
    // detection compares the complete project requirement set.
    let hits = 0;
    for (const root of candidateRoots) {
      if (reqRoots.has(root)) {
        coveredRoots.add(root);
        hits += 1;
      }
    }
    if (hits >= 2) matchedReqCount += 1;
  }

  return matchedReqCount >= 2 && coveredRoots.size / candidateRoots.length >= 0.9;
}

function isDeveloperOwnedTechnicalDecision(text: string): boolean {
  const lower = text.toLowerCase();
  const developerDelegatePattern =
    /\b(for the developer to decide|developer decision|developer decisions|developer should choose|within our budget)\b/i;
  const infraPattern =
    /\b(hosting|database infrastructure|email provider|email infrastructure|smtp|authentication implementation|tech stack|technical architecture)\b/i;
  return (
    developerDelegatePattern.test(lower) ||
    (infraPattern.test(lower) && /\b(decide|choose|select|provider|implementation)\b/i.test(lower))
  );
}

function normalizeComparisonToken(token: string): string {
  const synonyms: Record<string, string> = {
    exportable: "export",
    exports: "export",
    exported: "export",
    filtering: "filter",
    filtered: "filter",
    filters: "filter",
    restricted: "restrict",
    restricting: "restrict",
    administrator: "admin",
    administrators: "admin",
    required: "require",
    requires: "require",
    automatic: "auto",
    automatically: "auto",
    reporting: "report",
    reports: "report",
    delivery: "deliver",
    generation: "generate",
    generated: "generate",
    reserve: "book",
    reservation: "book",
  };
  return synonyms[token] ?? token;
}

function isDeferredScopeDescription(description: string): boolean {
  return /\b(phase\s*2|future\s+release|later\s+phase|post-launch)\b/i.test(description);
}

export function isSemanticallySimilar(first: string, second: string): boolean {
  const negative = (value: string) =>
    /\b(?:no|not|never|without|unsupported|excluded|out of scope|do not|don't|cannot)\b/i.test(value);
  if (negative(first) !== negative(second)) return false;
  if (hasDistinctActorScope(first, second)) return false;
  const a = new Set(Array.from(tokenizeDescription(first)).map(normalizeComparisonToken));
  const b = new Set(Array.from(tokenizeDescription(second)).map(normalizeComparisonToken));
  if (a.size === 0 || b.size === 0) return first.trim().toLowerCase() === second.trim().toLowerCase();
  let overlap = 0;
  for (const token of a) if (b.has(token)) overlap += 1;
  const minSize = Math.min(a.size, b.size);
  const maxSize = Math.max(a.size, b.size);
  const unionSize = a.size + b.size - overlap;
  // Cross-channel analyses often add surrounding prose while repeating the same
  // concrete feature phrase (for example, "interactive cake catalog" plus a
  // channel-specific paraphrase). Preserve those as evidence on the existing
  // requirement. Keep distinct capability nouns such as "checkout" and
  // "payment processing" separate, and never merge positive and negative scope.
  const contextWords = new Set([
    "customer",
    "order",
    "online",
    "product",
    "user",
    "system",
    "project",
    "business",
    "support",
    "allow",
    "provide",
    "manage",
    "capability",
    "feature",
  ]);
  const featureA = [...a].filter((token) => !contextWords.has(token));
  const featureB = [...b].filter((token) => !contextWords.has(token));
  const featureOverlap = featureA.filter((token) => featureB.includes(token)).length;
  const minFeatureSize = Math.min(featureA.length, featureB.length);
  const sharedFeatureCore = minFeatureSize >= 3 && featureOverlap >= 3 && featureOverlap / minFeatureSize >= 0.45;
  return (
    (minSize >= 2 && overlap === minSize && maxSize - minSize <= 3) || overlap / unionSize >= 0.62 || sharedFeatureCore
  );
}

function hasDistinctActorScope(first: string, second: string): boolean {
  const genericActors = new Set([
    "system",
    "application",
    "app",
    "platform",
    "software",
    "service",
    "website",
    "product",
    "project",
    "solution",
    "user",
    "customer",
    "person",
    "people",
    "visitor",
    "everyone",
    "anyone",
    "online",
    "mobile",
    "digital",
    "web",
  ]);
  const extractActor = (description: string): string[] => {
    const firstClause = description.split(/[.;:]/, 1)[0] ?? description;
    const subject = firstClause.match(
      /^\s*(.*?)\s+(?:must|can|could|should|may|might|will|shall|needs?\s+to|has\s+to|have\s+to|is\s+able\s+to|are\s+able\s+to)\b/i,
    )?.[1];
    const actorTokens = (value: string | undefined): string[] =>
      value
        ? [...tokenizeDescription(value)]
            .map(normalizeComparisonToken)
            .filter((token) => !genericActors.has(token))
            .sort()
        : [];
    const subjectTokens = actorTokens(subject);
    if (subjectTokens.length > 0) return subjectTokens;
    const delegatedSubject = firstClause.match(
      /\b(?:allow|allows|allowed|enable|enables|enabled|permit|permits|permitted|authorize|authorizes|authorized)\s+(.+?)\s+(?:to\b|access\b|manage\b|view\b|create\b|read\b|update\b|delete\b)/i,
    )?.[1];
    const tokens = actorTokens(delegatedSubject);
    return tokens;
  };
  const firstActor = extractActor(first);
  const secondActor = extractActor(second);
  if (firstActor.length === 0 || secondActor.length === 0) return false;
  return firstActor.join(" ") !== secondActor.join(" ");
}

function isUniqueConstraint(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
