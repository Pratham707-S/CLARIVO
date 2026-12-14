import type { Prisma, PrismaClient } from "@prisma/client";
import type { ReadinessCheck } from "@clarivo/contracts";
import { AppError } from "../http/errors.js";

type ReadinessInput = { projectId: string; actorId: string };

export async function evaluateReadiness(prisma: PrismaClient | Prisma.TransactionClient, input: ReadinessInput) {
  const project = await prisma.project.findUnique({
    where: { id: input.projectId },
    include: {
      requirements: { include: { evidence: true, conflicts: { where: { status: "OPEN" } } } },
      clarifications: { where: { status: "OPEN" } },
      dependencies: { where: { status: "VALIDATED" } },
      blockers: { where: { status: "OPEN" } },
      briefDraft: true,
      interviewSessions: { include: { questions: { where: { status: "SKIPPED" } } } },
      analysisRuns: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { status: true, intelligence: true, createdAt: true },
      },
      messages: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, select: { createdAt: true } },
    },
  });
  if (!project) throw new AppError("PROJECT_NOT_FOUND", "The requested project could not be found.", 404);

  const content = asRecord(project.briefDraft?.content);
  const checks: ReadinessCheck[] = [];
  const blockingRequirementIds = new Set<string>();
  const recommendedActions = new Set<string>();
  const addCheck = (check: ReadinessCheck) => {
    checks.push(check);
    if (!check.passed && check.recommendedAction) recommendedActions.add(check.recommendedAction);
    if (!check.passed && check.blocking) check.requirementIds.forEach((id) => blockingRequirementIds.add(id));
  };

  const objective = typeof content.objective === "string" ? content.objective.trim() : "";
  addCheck({
    code: "OBJECTIVE_COMPLETE",
    label: "Project objective",
    passed: objective.length > 0,
    blocking: true,
    details: objective.length > 0 ? "An objective is recorded." : "The project objective is missing.",
    requirementIds: [],
    evidenceIds: [],
    recommendedAction: objective.length > 0 ? null : "Define the project objective in the brief.",
  });

  addCheck({
    code: "REQUIREMENTS_PRESENT",
    label: "Requirements extracted",
    passed: project.requirements.length > 0,
    blocking: true,
    details:
      project.requirements.length > 0
        ? `${project.requirements.length} requirement(s) are recorded.`
        : "No requirements are recorded.",
    requirementIds: [],
    evidenceIds: [],
    recommendedAction:
      project.requirements.length > 0 ? null : "Analyze the client source before requesting agreement.",
  });

  const activeRequirements = deduplicateRequirementsForReadiness(project.requirements);

  for (const requirement of activeRequirements) {
    if (requirement.approvalStatus === "REJECTED") {
      continue;
    }
    const validEvidence = requirement.evidence.filter(
      (evidence) =>
        evidence.version === requirement.version && evidence.validationStatus === "VALID" && evidence.semanticSupport,
    );
    const unresolved =
      requirement.classification === "MISSING" ||
      requirement.classification === "UNCLEAR" ||
      requirement.validationStatus === "INVALID";
    const suggested = requirement.classification === "SUGGESTED";
    const approved = requirement.approvalStatus === "APPROVED";
    const shortDesc =
      requirement.description.length > 72 ? `${requirement.description.slice(0, 69)}...` : requirement.description;
    const specificDetails = suggested
      ? "This is an optional AI suggestion and is not treated as a confirmed requirement."
      : requirement.classification === "UNCLEAR"
        ? `"${shortDesc}" needs client clarification or developer review before approval.`
        : requirement.classification === "MISSING"
          ? `"${shortDesc}" is missing required scope details.`
          : requirement.validationStatus === "INVALID" || validEvidence.length === 0
            ? `"${shortDesc}" lacks valid current-version source evidence.`
            : !approved
              ? `"${shortDesc}" is evidence-backed and awaiting developer approval.`
              : "The requirement is approved and evidence-backed.";
    addCheck({
      code: `REQUIREMENT_${requirement.id}`,
      label: shortDesc,
      passed: suggested || (!unresolved && approved && validEvidence.length > 0),
      blocking: !suggested,
      details: specificDetails,
      requirementIds: [requirement.id],
      evidenceIds: validEvidence.map((evidence) => evidence.id),
      recommendedAction: suggested
        ? "Keep this suggestion outside the confirmed scope or resolve it explicitly."
        : approved && !unresolved && validEvidence.length > 0
          ? null
          : `Review "${shortDesc}".`,
    });
  }

  const highClarifications = project.clarifications.filter((clarification) => clarification.priority === "HIGH");
  addCheck({
    code: "CRITICAL_CLARIFICATIONS",
    label: "Critical clarifications",
    passed: highClarifications.length === 0,
    blocking: true,
    details:
      highClarifications.length === 0
        ? "No high-priority clarification remains open."
        : `${highClarifications.length} high-priority clarification(s) remain open.`,
    requirementIds: highClarifications.flatMap((item) => (item.requirementId ? [item.requirementId] : [])),
    evidenceIds: [],
    recommendedAction:
      highClarifications.length === 0 ? null : "Resolve every high-priority clarification with source evidence.",
  });

  const skippedQuestions = project.interviewSessions.flatMap((session) => session.questions);
  const criticalSkippedQuestions = skippedQuestions.filter((question) => question.priority === "HIGH");
  addCheck({
    code: "SKIPPED_INTERVIEW_QUESTIONS",
    label: "Skipped interview decisions",
    passed: skippedQuestions.length === 0,
    blocking: criticalSkippedQuestions.length > 0,
    details:
      skippedQuestions.length === 0
        ? "No interview question has been left unanswered."
        : `${skippedQuestions.length} interview question(s) still need a client decision.${criticalSkippedQuestions.length > 0 ? ` ${criticalSkippedQuestions.length} is critical.` : ""}`,
    requirementIds: criticalSkippedQuestions.flatMap((question) =>
      question.requirementId ? [question.requirementId] : [],
    ),
    evidenceIds: [],
    recommendedAction:
      skippedQuestions.length === 0
        ? null
        : "Revisit every skipped interview question before confirming the project plan.",
  });

  const openConflicts = project.requirements.flatMap((requirement) => requirement.conflicts);
  addCheck({
    code: "CONTRADICTIONS_RESOLVED",
    label: "Contradictions",
    passed: openConflicts.length === 0,
    blocking: true,
    details:
      openConflicts.length === 0
        ? "No open requirement contradictions remain."
        : `${openConflicts.length} contradiction(s) remain open.`,
    requirementIds: openConflicts.flatMap((conflict) => (conflict.requirementId ? [conflict.requirementId] : [])),
    evidenceIds: [],
    recommendedAction: openConflicts.length === 0 ? null : "Review conflicting client statements before agreement.",
  });

  const dependencyBlockers = project.dependencies.filter((dependency) => !dependency.toRequirementId);
  const latestAnalysis = project.analysisRuns[0];
  const latestMessage = project.messages[0];
  const dependencyAnalysisCurrent = Boolean(
    latestAnalysis?.status === "SUCCEEDED" &&
    latestAnalysis.intelligence &&
    typeof latestAnalysis.intelligence === "object" &&
    "dependencies" in latestAnalysis.intelligence &&
    (!latestMessage || latestMessage.createdAt <= latestAnalysis.createdAt),
  );
  addCheck({
    code: "VALIDATED_DEPENDENCIES",
    label: "Validated dependencies",
    passed: dependencyBlockers.length === 0 && dependencyAnalysisCurrent,
    blocking: dependencyBlockers.length > 0,
    details:
      dependencyBlockers.length > 0
        ? `${dependencyBlockers.length} validated dependency blocker(s) have no target.`
        : dependencyAnalysisCurrent
          ? "Dependency analysis is complete for the current client evidence; no unresolved dependency targets remain."
          : "Dependency analysis has not been completed for the latest client evidence.",
    requirementIds: dependencyBlockers.map((dependency) => dependency.fromRequirementId),
    evidenceIds: [],
    recommendedAction:
      dependencyBlockers.length > 0
        ? "Resolve every validated dependency target."
        : dependencyAnalysisCurrent
          ? null
          : "Analyze the latest project request to review dependencies.",
  });

  addCheck({
    code: "SCOPE_BOUNDARIES",
    label: "Scope boundaries",
    passed: hasArray(content.scope) || hasArray(content.scopeBoundaries),
    blocking: false,
    details:
      hasArray(content.scope) || hasArray(content.scopeBoundaries)
        ? "Scope information is present."
        : "Scope boundaries are not yet recorded.",
    requirementIds: [],
    evidenceIds: [],
    recommendedAction:
      hasArray(content.scope) || hasArray(content.scopeBoundaries)
        ? null
        : "Add scope boundaries if the project needs explicit exclusions.",
  });
  addCheck({
    code: "ACCEPTANCE_CRITERIA",
    label: "Acceptance criteria",
    passed: hasArray(content.acceptanceCriteria),
    blocking: false,
    details: hasArray(content.acceptanceCriteria)
      ? "Acceptance criteria are present."
      : "Acceptance criteria are not recorded.",
    requirementIds: [],
    evidenceIds: [],
    recommendedAction: hasArray(content.acceptanceCriteria)
      ? null
      : "Add acceptance criteria when the client can define them.",
  });
  addCheck({
    code: "CLIENT_RESPONSIBILITIES",
    label: "Client responsibilities",
    passed: hasArray(content.clientResponsibilities),
    blocking: false,
    details: hasArray(content.clientResponsibilities)
      ? "Client responsibilities are present."
      : "Client responsibilities are not recorded.",
    requirementIds: [],
    evidenceIds: [],
    recommendedAction: hasArray(content.clientResponsibilities)
      ? null
      : "Record client responsibilities where applicable.",
  });

  for (const blocker of project.blockers) {
    const linkedRequirement = blocker.requirementId
      ? project.requirements.find((r) => r.id === blocker.requirementId)
      : undefined;
    const isStaleRequirementBlocker =
      blocker.kind === "REQUIREMENT" &&
      linkedRequirement &&
      linkedRequirement.classification !== "MISSING" &&
      linkedRequirement.classification !== "UNCLEAR" &&
      linkedRequirement.validationStatus !== "INVALID";
    if (isStaleRequirementBlocker) continue;
    if (blocker.requirementId) blockingRequirementIds.add(blocker.requirementId);
    const details =
      linkedRequirement && blocker.description.includes(linkedRequirement.id)
        ? blocker.description.replace(
            `Requirement ${linkedRequirement.id}`,
            `"${linkedRequirement.description.slice(0, 72)}"`,
          )
        : blocker.description;
    addCheck({
      code: `PROJECT_BLOCKER_${blocker.id}`,
      label: "Existing project blocker",
      passed: false,
      blocking: true,
      details,
      requirementIds: blocker.requirementId ? [blocker.requirementId] : [],
      evidenceIds: [],
      recommendedAction: "Resolve the existing project blocker before agreement.",
    });
  }

  const hasBlockingFailure = checks.some((check) => !check.passed && check.blocking);
  const hasRecommendation = checks.some((check) => !check.passed && !check.blocking);
  const status = hasBlockingFailure ? "BLOCKED" : hasRecommendation ? "NEEDS_REVIEW" : "READY";
  const evaluation = await prisma.readinessEvaluation.create({
    data: {
      projectId: input.projectId,
      status,
      checks: checks as unknown as object,
      blockingRequirementIds: [...blockingRequirementIds],
      recommendedActions: [...recommendedActions],
    },
  });
  void input.actorId;
  return {
    ...evaluation,
    checks,
    blockingRequirementIds: [...blockingRequirementIds],
    recommendedActions: [...recommendedActions],
  };
}

export async function latestReadiness(prisma: PrismaClient, projectId: string) {
  return prisma.readinessEvaluation.findFirst({ where: { projectId }, orderBy: { createdAt: "desc" } });
}

function normalizeRequirementKey(description: string): string {
  return description
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ");
}

function deduplicateRequirementsForReadiness<
  T extends {
    id: string;
    description: string;
    approvalStatus: string;
    classification: string;
    version: number;
  },
>(requirements: T[]): T[] {
  const byKey = new Map<string, T>();
  const rank = (item: T) =>
    (item.approvalStatus === "APPROVED" ? 40 : item.approvalStatus === "REJECTED" ? -10 : 10) +
    (item.classification === "CONFIRMED" ? 20 : 0) +
    item.version;

  for (const item of requirements) {
    const key = normalizeRequirementKey(item.description);
    const existing = byKey.get(key);
    if (!existing || rank(item) > rank(existing)) {
      byKey.set(key, item);
    }
  }
  return Array.from(byKey.values());
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function hasArray(value: unknown): boolean {
  return Array.isArray(value) && value.length > 0;
}
