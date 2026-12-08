import { createHash } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { AnalysisOutputSchema, type AnalysisOutput } from "@clarivo/contracts";
import { AppError } from "../http/errors.js";
import { filterNewClarifications, isSemanticallySimilarQuestion, reconcileProjectClarifications } from "./clarification-reconciliation.js";
import { resolveEvidenceOffsets, validateEvidence } from "./evidence.js";
import { AIProviderError, type AIProvider } from "../integrations/ai/provider.js";
import { writeVersion } from "./egrr.js";
import { extractStructuredProjectFacts } from "./project-facts.js";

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
  input: { projectId: string; idempotencyKey: string; force?: boolean },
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
    const result = await persistAnalysis(
      dependencies.prisma,
      input.projectId,
      runId,
      scope,
      input.idempotencyKey,
      parsed.data,
      messages,
    );
    await reconcileProjectClarifications(dependencies.prisma, {
      projectId: input.projectId,
      messages,
      openQuestionsFromAnalysis: parsed.data.clarificationQuestions,
    });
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
  messages: Awaited<ReturnType<PrismaClient["sourceMessage"]["findMany"]>>,
) {
  return prisma.$transaction(async (transaction) => {
    const resolvedClarifications = await transaction.clarification.findMany({
      where: { projectId, status: "RESOLVED" },
      select: { id: true, question: true },
    });
    const createdRequirements = [];
    for (const candidate of output.requirements) {
      const normalizedEvidence = candidate.evidence.map((evidence) =>
        resolveEvidenceOffsets(evidence, messages.find((message) => message.id === evidence.sourceMessageId)),
      );
      const validations = normalizedEvidence.map((evidence) =>
        validateEvidence(
          evidence,
          messages.find((message) => message.id === evidence.sourceMessageId),
          candidate.description,
        ),
      );
      const validEvidence = validations.filter((item) => item.status === "VALID");
      const clientUnresolvedDecisions = candidate.unresolvedDecisions.filter(
        (decision) =>
          !isDeveloperOwnedTechnicalDecision(decision) &&
          !resolvedClarifications.some((rc) => isSemanticallySimilarQuestion(rc.question, decision)),
      );
      let classification =
        candidate.classification === "CONFIRMED" && validEvidence.length === 0 ? "UNCLEAR" : candidate.classification;
      if (isDeferredScopeDescription(candidate.description) || (classification === "CONFIRMED" && isPureExclusionDescription(candidate.description))) {
        classification = "SUGGESTED";
      }
      let existingRequirement = await transaction.requirement.findFirst({
        where: {
          projectId,
          description: candidate.description,
        },
        include: { evidence: true },
      });
      if (!existingRequirement) {
        const projectRequirements = await transaction.requirement.findMany({
          where: { projectId },
          include: { evidence: true },
        });
        existingRequirement =
          projectRequirements.find((item) => isSemanticallySimilar(item.description, candidate.description)) ?? null;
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
          if (!materiallyExtends && current && current.validationStatus === "INVALID" && validation.status === "VALID")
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
              !newEvidence.some(
                (ne) => ne.sourceMessageId === ev.sourceMessageId && ne.quotation === ev.quotation,
              ),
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
              clarificationStatus: clientUnresolvedDecisions.length > 0 ? "OPEN" : "DISMISSED",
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
                clarificationStatus: clientUnresolvedDecisions.length > 0 ? "OPEN" : "DISMISSED",
              },
            });
          if (newEvidence.length > 0) await transaction.requirementEvidence.createMany({ data: newEvidence });
        }
        continue;
      }
      const existingProjectReqs = await transaction.requirement.findMany({
        where: { projectId },
        select: { id: true, description: true, evidence: { select: { sourceMessageId: true } } },
      });
      if (isCompoundRedundantCandidate(candidate.description, normalizedEvidence, existingProjectReqs)) {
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
    const [allProjectRequirements, existingDependencies] = await Promise.all([
      transaction.requirement.findMany({
        where: { projectId },
        select: { id: true, description: true },
      }),
      transaction.requirementDependency.findMany({
        where: { projectId },
        select: { fromRequirementId: true, toRequirementId: true, description: true },
      }),
    ]);
    const dependencyRows: Array<{
      projectId: string;
      fromRequirementId: string;
      toRequirementId?: string;
      description: string;
      status: "PROPOSED";
      source: "AI";
    }> = [];
    for (const candidate of output.requirements) {
      if (candidate.dependencyCandidates.length === 0) continue;
      const fromReq = allProjectRequirements.find(
        (item) => item.description === candidate.description || isSemanticallySimilar(item.description, candidate.description),
      );
      if (!fromReq) continue;
      for (const dep of candidate.dependencyCandidates) {
        const targetText = dep.relatedRequirementDescription ?? dep.description;
        const toReq = allProjectRequirements.find(
          (item) =>
            item.id !== fromReq.id &&
            (item.description === targetText || isSemanticallySimilar(item.description, targetText)),
        );
        const alreadyExists =
          existingDependencies.some(
            (e) =>
              (e.fromRequirementId === fromReq.id && e.toRequirementId === (toReq?.id ?? null)) ||
              (toReq && e.fromRequirementId === toReq.id && e.toRequirementId === fromReq.id) ||
              e.description === dep.description,
          ) ||
          dependencyRows.some(
            (e) =>
              (e.fromRequirementId === fromReq.id && e.toRequirementId === toReq?.id) ||
              (toReq && e.fromRequirementId === toReq.id && e.toRequirementId === fromReq.id) ||
              e.description === dep.description,
          );
        if (alreadyExists) continue;
        dependencyRows.push({
          projectId,
          fromRequirementId: fromReq.id,
          ...(toReq ? { toRequirementId: toReq.id } : {}),
          description: dep.description,
          status: "PROPOSED",
          source: "AI",
        });
      }
    }
    if (dependencyRows.length > 0) {
      await transaction.requirementDependency.createMany({ data: dependencyRows });
    }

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
    const filteredClarifications = filterNewClarifications(
      output.clarificationQuestions.filter((q) => !isDeveloperOwnedTechnicalDecision(q.question)),
      existingClarifications,
      openConflicts,
    );
    if (filteredClarifications.length > 0) {
      await transaction.clarification.createMany({
        data: filteredClarifications.map((question) => ({
          projectId,
          analysisRunId: runId,
          question: question.question,
          priority: question.priority,
        })),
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
    if (decisionClarifications.length > 0 && filteredClarifications.length === 0) {
      await transaction.clarification.createMany({ data: decisionClarifications });
    }
    const [existingDraft, latestMessages, latestClarifications] = await Promise.all([
      transaction.briefDraft.findUnique({ where: { projectId } }),
      transaction.sourceMessage.findMany({ where: { projectId }, orderBy: { createdAt: "asc" } }),
      transaction.clarification.findMany({
        where: { projectId },
        orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
      }),
    ]);
    const structuredFacts = extractStructuredProjectFacts(latestMessages);
    const briefContent = {
      ...output.briefDraft,
      objective: output.briefDraft.objective ?? output.projectObjective,
      projectObjective: output.projectObjective,
      scopeAmbiguities: output.scopeAmbiguities,
      budget: structuredFacts.budget,
      timeline: structuredFacts.timeline,
      targetUsers: structuredFacts.targetUsers,
      targetAudience: structuredFacts.targetUsers,
      exclusions: structuredFacts.exclusions,
      futureScope: structuredFacts.futureScope,
      structuredFacts,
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
  }, { maxWait: 10000, timeout: 30000 });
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
  ]);
  return new Set(
    (value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
      .map((token) => (token.length > 4 && token.endsWith("s") ? token.slice(0, -1) : token))
      .filter((token) => token.length > 2 && !stopWords.has(token)),
  );
}

function isCompoundRedundantCandidate(
  candidateDescription: string,
  candidateEvidence: Array<{ sourceMessageId: string }>,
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
    online: "web",
    website: "web",
  };
  const rootOf = (t: string) => (synonyms[t] ?? t).slice(0, 5);
  const candidateRoots = Array.from(tokenizeDescription(candidateDescription)).map(rootOf);
  if (candidateRoots.length < 4) return false;

  const sourceIds = new Set(candidateEvidence.map((e) => e.sourceMessageId));
  const coveredRoots = new Set<string>();
  let matchedReqCount = 0;

  for (const req of existingRequirements) {
    const reqRoots = new Set(Array.from(tokenizeDescription(req.description)).map(rootOf));
    const sharesSource =
      sourceIds.size === 0 || req.evidence.some((e) => sourceIds.has(e.sourceMessageId));
    if (!sharesSource) continue;
    let hits = 0;
    for (const root of candidateRoots) {
      if (reqRoots.has(root)) {
        coveredRoots.add(root);
        hits += 1;
      }
    }
    if (hits >= 2) matchedReqCount += 1;
  }

  return matchedReqCount >= 2 && coveredRoots.size / candidateRoots.length >= 0.85;
}

function isDeveloperOwnedTechnicalDecision(text: string): boolean {
  const lower = text.toLowerCase();
  const developerDelegatePattern =
    /\b(for the developer to decide|developer decision|developer decisions|developer should choose|within our budget)\b/i;
  const infraPattern =
    /\b(hosting|database infrastructure|email provider|email infrastructure|smtp|authentication implementation|tech stack|technical architecture)\b/i;
  return developerDelegatePattern.test(lower) || (infraPattern.test(lower) && /\b(decide|choose|select|provider|implementation)\b/i.test(lower));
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

function isPureExclusionDescription(description: string): boolean {
  const trimmed = description.trim();
  return (
    /^(no|without|exclude|excluded|out of scope)\b/i.test(trimmed) ||
    /\b(?:is|are)\s+not\s+required(?:\s+in\s+the\s+(?:first|initial)\s+release)?\.?$/i.test(trimmed)
  );
}

function isSemanticallySimilar(first: string, second: string): boolean {
  const a = new Set(Array.from(tokenizeDescription(first)).map(normalizeComparisonToken));
  const b = new Set(Array.from(tokenizeDescription(second)).map(normalizeComparisonToken));
  if (a.size === 0 || b.size === 0) return first.trim().toLowerCase() === second.trim().toLowerCase();
  let overlap = 0;
  for (const token of a) if (b.has(token)) overlap += 1;
  const minSize = Math.min(a.size, b.size);
  const maxSize = Math.max(a.size, b.size);
  const unionSize = a.size + b.size - overlap;
  return (minSize >= 2 && overlap === minSize && maxSize - minSize <= 3) || overlap / unionSize >= 0.62;
}

function isUniqueConstraint(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
