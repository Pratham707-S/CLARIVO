import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { ExecutionPlanGeneratedSchema, type ExecutionPlanGenerated } from "@clarivo/contracts";
import { AppError } from "../http/errors.js";
import { AIProviderError, type AIProvider } from "../integrations/ai/provider.js";

type Db = PrismaClient | Prisma.TransactionClient;
type Deps = { prisma: PrismaClient; provider: AIProvider; model: string };
const executionPlanInclude = {
  requirements: { include: { requirement: { select: { id: true, description: true } } } },
  milestones: {
    include: {
      requirements: { include: { requirement: { select: { id: true, description: true } } } },
      tasks: {
        include: {
          requirements: { include: { requirement: { select: { id: true, description: true } } } },
          dependencies: { include: { dependsOn: { select: { stableKey: true, title: true } } } },
        },
      },
    },
  },
  reviews: { orderBy: { createdAt: "asc" as const } },
} satisfies Prisma.ExecutionPlanInclude;
type ExecutionPlanRow = Prisma.ExecutionPlanGetPayload<{ include: typeof executionPlanInclude }>;
const priorExecutionPlanInclude = {
  requirements: true,
  milestones: { include: { requirements: true } },
  tasks: { include: { requirements: true, dependencies: true } },
} satisfies Prisma.ExecutionPlanInclude;
type PriorExecutionPlanRow = Prisma.ExecutionPlanGetPayload<{ include: typeof priorExecutionPlanInclude }>;
const json = (value: unknown): Prisma.InputJsonValue => value as Prisma.InputJsonValue;
const asArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((x): x is string => typeof x === "string") : [];
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

async function sourceContext(db: Db, projectId: string) {
  const project = await db.project.findUnique({
    where: { id: projectId },
    include: {
      briefDraft: true,
      requirements: { include: { evidence: { include: { sourceMessage: true } } }, orderBy: { createdAt: "asc" } },
      dependencies: { where: { status: "VALIDATED" }, orderBy: { createdAt: "asc" } },
      conflicts: { where: { status: "OPEN" } },
      clarifications: { where: { status: "OPEN" } },
      blockers: { where: { status: "OPEN" } },
      interviewSessions: { include: { questions: { where: { status: "SKIPPED" } } } },
      scopeChangeRequests: { where: { status: { in: ["ACCEPTED", "PENDING"] } }, orderBy: { createdAt: "asc" } },
      agreements: { orderBy: { createdAt: "desc" }, take: 1, include: { snapshot: true } },
      technicalPlans: {
        where: { status: { in: ["APPROVED", "PROPOSED"] } },
        orderBy: { createdAt: "desc" },
        take: 1,
        include: { requirementReferences: true },
      },
    },
  });
  if (!project) throw new AppError("PROJECT_NOT_FOUND", "The project was not found.", 404);
  const brief = project.briefDraft?.content as Record<string, unknown> | null;
  const exclusions = asArray(brief?.exclusions);
  const validRequirements = project.requirements.filter(
    (requirement) =>
      requirement.classification === "CONFIRMED" &&
      requirement.approvalStatus === "APPROVED" &&
      requirement.validationStatus === "VALID" &&
      requirement.evidence.some(
        (item) => item.version === requirement.version && item.validationStatus === "VALID" && item.semanticSupport,
      ),
  );
  const technical = project.technicalPlans[0] ?? null;
  const latestAgreement = project.agreements[0] ?? null;
  const technicalRecommendations = technical?.recommendations as Record<string, unknown> | undefined;
  const namedTechnicalItems = (key: string) =>
    Array.isArray(technicalRecommendations?.[key])
      ? (technicalRecommendations[key] as Array<Record<string, unknown>>).flatMap((item) =>
          typeof item.name === "string"
            ? [{ name: item.name, description: typeof item.description === "string" ? item.description : "" }]
            : [],
        )
      : [];
  const baseline = {
    requirements: project.requirements.map(
      ({ id, version, description, classification, approvalStatus, validationStatus, evidence }) => ({
        id,
        version,
        description,
        classification,
        approvalStatus,
        validationStatus,
        evidence: evidence
          .map(
            ({
              id: evidenceId,
              sourceMessageId,
              quotation,
              version: evidenceVersion,
              sourceContentHash,
              validationStatus: evidenceStatus,
              semanticSupport,
              sourceMessage,
            }) => ({
              id: evidenceId,
              sourceMessageId,
              quotation,
              version: evidenceVersion,
              sourceContentHash,
              status: evidenceStatus,
              semanticSupport,
              channel: sourceMessage.channel,
              sourceMessageCreatedAt: sourceMessage.createdAt.toISOString(),
            }),
          )
          .sort((a, b) => a.id.localeCompare(b.id)),
      }),
    ),
    acceptedScopeChanges: project.scopeChangeRequests
      .filter((change) => change.status === "ACCEPTED")
      .map(({ id, requestedChange, affectedRequirementId }) => ({ id, requestedChange, affectedRequirementId })),
    technicalPlan: technical
      ? {
          id: technical.id,
          status: technical.status,
          updatedAt: technical.updatedAt.toISOString(),
          inputHash: technical.inputHash,
          requirements: technical.requirementReferences
            .map(({ requirementId, version }) => ({ requirementId, version }))
            .sort((a, b) => a.requirementId.localeCompare(b.requirementId)),
          modules: namedTechnicalItems("modules"),
          integrations: namedTechnicalItems("integrations"),
        }
      : null,
    brief: brief ? hash(brief) : null,
    agreement: latestAgreement
      ? {
          id: latestAgreement.id,
          status: latestAgreement.status,
          snapshotId: latestAgreement.snapshotId,
          contentHash: latestAgreement.snapshot.contentHash,
        }
      : null,
  };
  return {
    project,
    brief,
    exclusions,
    validRequirements,
    technical,
    latestAgreement,
    baseline,
    fingerprint: hash(baseline),
  };
}

function blockers(context: Awaited<ReturnType<typeof sourceContext>>) {
  const reasons: string[] = [];
  if (!context.project.briefDraft || typeof context.brief?.objective !== "string" || !context.brief.objective.trim())
    reasons.push("PROJECT_OBJECTIVE_MISSING");
  if (!context.validRequirements.length) reasons.push("NO_APPROVED_EVIDENCE_BACKED_REQUIREMENTS");
  if (
    context.project.requirements.some(
      (r) =>
        r.classification !== "SUGGESTED" &&
        r.approvalStatus !== "REJECTED" &&
        !context.validRequirements.some((v) => v.id === r.id),
    )
  )
    reasons.push("REQUIREMENTS_UNRESOLVED_OR_UNSUPPORTED");
  if (context.project.conflicts.length) reasons.push("OPEN_REQUIREMENT_CONFLICTS");
  if (context.project.clarifications.some((c) => c.priority === "HIGH"))
    reasons.push("HIGH_PRIORITY_CLARIFICATIONS_OPEN");
  if (context.project.blockers.length) reasons.push("OPEN_PROJECT_BLOCKERS");
  if (context.project.interviewSessions.some((s) => s.questions.some((q) => q.priority === "HIGH")))
    reasons.push("HIGH_PRIORITY_SKIPPED_QUESTIONS");
  if (context.project.scopeChangeRequests.some((c) => c.status === "PENDING"))
    reasons.push("SCOPE_CHANGE_REVIEW_PENDING");
  if (!context.technical || context.technical.status !== "APPROVED")
    reasons.push("CURRENT_TECHNICAL_PLAN_NOT_APPROVED");
  if (context.technical) {
    const currentVersions = new Map(context.validRequirements.map((r) => [r.id, r.version]));
    if (context.technical.requirementReferences.some((ref) => currentVersions.get(ref.requirementId) !== ref.version))
      reasons.push("TECHNICAL_PLAN_REQUIREMENTS_STALE");
    const plannedIds = new Set(context.technical.requirementReferences.map((ref) => ref.requirementId));
    if (context.validRequirements.some((r) => !plannedIds.has(r.id)))
      reasons.push("TECHNICAL_PLAN_REQUIREMENTS_UNCOVERED");
  }
  if (context.latestAgreement && context.latestAgreement.status !== "APPROVED")
    reasons.push("CURRENT_BRIEF_AGREEMENT_NOT_APPROVED");
  return [...new Set(reasons)];
}

function serializeBaseline(context: Awaited<ReturnType<typeof sourceContext>>) {
  const requirements = context.validRequirements.map((r, i) => ({
    reference: `req-${i + 1}`,
    requirementId: r.id,
    version: r.version,
    description: r.description,
    category: r.category,
  }));
  const refById = new Map(requirements.map((r) => [r.requirementId, r.reference]));
  const technicalRefs: Array<{ reference: string; label: string }> = [];
  if (context.technical) {
    const recommendations = context.technical.recommendations as Record<string, unknown>;
    for (const [group, value] of Object.entries(recommendations)) {
      if (!Array.isArray(value)) continue;
      for (const item of value)
        if (item && typeof item === "object" && "name" in item && typeof item.name === "string")
          technicalRefs.push({ reference: `tech-${technicalRefs.length + 1}`, label: `${group}: ${item.name}` });
    }
    for (const key of ["frontend", "backend", "database", "architecture"])
      if (recommendations[key]) technicalRefs.push({ reference: `tech-${technicalRefs.length + 1}`, label: key });
  }
  return {
    requirements,
    technicalRefs,
    dependencies: context.project.dependencies.flatMap((d) => {
      if (!d.toRequirementId || !refById.has(d.fromRequirementId) || !refById.has(d.toRequirementId)) return [];
      return [
        {
          fromReference: refById.get(d.fromRequirementId)!,
          toReference: refById.get(d.toRequirementId)!,
          rationale: d.description,
        },
      ];
    }),
  };
}

export function validateExecutionPlanOutput(
  plan: ExecutionPlanGenerated,
  refs: ReturnType<typeof serializeBaseline>,
  exclusions: string[],
) {
  const allowedRequirements = new Set(refs.requirements.map((r) => r.reference));
  const allowedTechnical = new Set(refs.technicalRefs.map((r) => r.reference));
  for (const milestone of plan.milestones)
    if (milestone.requirementReferences.some((r) => !allowedRequirements.has(r)))
      throw new AppError("EXECUTION_PLAN_INVALID_REFERENCE", "A milestone references unavailable approved scope.", 422);
  for (const task of plan.tasks) {
    if (
      task.requirementReferences.some((r) => !allowedRequirements.has(r)) ||
      task.technicalReferences.some((r) => !allowedTechnical.has(r))
    )
      throw new AppError(
        "EXECUTION_PLAN_INVALID_REFERENCE",
        "A task references unavailable approved scope or technical decisions.",
        422,
      );
    const wording = [
      task.title,
      task.description,
      task.deliverable,
      task.rationale,
      ...task.acceptanceCriteria,
      ...task.constraints,
    ]
      .join(" ")
      .toLowerCase();
    for (const exclusion of exclusions) {
      const subject = exclusion
        .toLowerCase()
        .replace(/^(?:no|do not|don't|exclude|excluded:?|native)\s+/, "")
        .replace(/\s+(?:is|are)\s+(?:explicitly\s+)?excluded.*$/, "")
        .replace(/\s+(?:in|for)\s+(?:the\s+)?(?:current|this)\s+(?:release|scope).*$/, "")
        .replace(/[.!?]+$/, "")
        .trim();
      if (!subject || subject.length < 4) continue;
      const escaped = subject.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const implementsExcludedScope = new RegExp(
        `\\b(?:build|implement|develop|create|add|launch|deliver|support|enable|integrate|provide)\\b[^.!?]{0,120}\\b${escaped}\\b`,
        "i",
      ).test(wording);
      const explicitlyNegated = new RegExp(
        `\\b(?:do not|don't|not|never|exclude|excluded|out of scope)\\b[^.!?]{0,80}\\b${escaped}\\b`,
        "i",
      ).test(wording);
      if (implementsExcludedScope && !explicitlyNegated)
        throw new AppError(
          "EXECUTION_PLAN_EXCLUSION_CONFLICT",
          "The proposed plan conflicts with an explicit project exclusion.",
          422,
        );
    }
  }
  const covered = new Set([
    ...plan.milestones.flatMap((m) => m.requirementReferences),
    ...plan.tasks.flatMap((t) => t.requirementReferences),
  ]);
  return refs.requirements
    .filter((r) => !covered.has(r.reference))
    .map((r) => ({ requirementId: r.requirementId, reference: r.reference, description: r.description }));
}

async function includePlan(prisma: Db, id: string) {
  return prisma.executionPlan.findUniqueOrThrow({
    where: { id },
    include: executionPlanInclude,
  });
}

export async function getExecutionReadiness(prisma: PrismaClient, projectId: string) {
  const context = await sourceContext(prisma, projectId);
  return {
    ready: blockers(context).length === 0,
    blockers: blockers(context),
    approvedRequirementCount: context.validRequirements.length,
    unresolvedRequirementCount: context.project.requirements.filter(
      (r) =>
        r.classification !== "SUGGESTED" &&
        r.approvalStatus !== "REJECTED" &&
        !context.validRequirements.some((v) => v.id === r.id),
    ).length,
    technicalPlanStatus: context.technical?.status ?? "MISSING",
    agreementStatus: context.latestAgreement?.status ?? "NOT_REQUIRED",
    sourceFingerprint: context.fingerprint,
  };
}

export async function generateExecutionPlan(
  deps: Deps,
  input: { projectId: string; actorId: string; idempotencyKey: string },
) {
  const scope = `execution-plan:${input.projectId}`;
  const requestHash = hash({ projectId: input.projectId });
  try {
    await deps.prisma.idempotencyRecord.create({
      data: { key: input.idempotencyKey, scope, requestHash, status: "PROCESSING" },
    });
  } catch {
    const prior = await deps.prisma.idempotencyRecord.findFirst({ where: { key: input.idempotencyKey, scope } });
    if (prior?.requestHash !== requestHash)
      throw new AppError("IDEMPOTENCY_KEY_REUSED", "Use a new idempotency key for a different request.", 409);
    if (
      prior?.status === "SUCCEEDED" &&
      prior.response &&
      typeof prior.response === "object" &&
      "planId" in prior.response
    )
      return getExecutionPlan(deps.prisma, input.projectId, String((prior.response as { planId: string }).planId));
    if (prior?.status !== "FAILED")
      throw new AppError("EXECUTION_PLAN_IN_PROGRESS", "This plan request is already being processed.", 409);
    const claimed = await deps.prisma.idempotencyRecord.updateMany({
      where: { key: input.idempotencyKey, scope, status: "FAILED", requestHash },
      data: { status: "PROCESSING" },
    });
    if (claimed.count !== 1)
      throw new AppError("EXECUTION_PLAN_IN_PROGRESS", "This plan request is already being processed.", 409);
  }
  try {
    const context = await sourceContext(deps.prisma, input.projectId);
    const blocked = blockers(context);
    if (blocked.length)
      throw new AppError(
        "EXECUTION_PLAN_BLOCKED",
        "Resolve the listed project reviews before generating a handover plan.",
        409,
        { blockers: blocked },
      );
    if (!deps.provider.executionPlan)
      throw new AppError(
        "AI_PLANNING_UNAVAILABLE",
        "Execution planning is unavailable from the configured AI provider.",
        503,
      );
    const refs = serializeBaseline(context);
    const priorRecord = await deps.prisma.executionPlan.findFirst({
      where: { projectId: input.projectId },
      orderBy: { version: "desc" },
      include: priorExecutionPlanInclude,
    });
    const priorPlan: ExecutionPlanGenerated | null = priorRecord ? toGeneratedShape(priorRecord, refs) : null;
    const generated = await deps.provider.executionPlan({
      projectId: input.projectId,
      projectName: context.project.name,
      objective: typeof context.brief?.objective === "string" ? context.brief.objective : null,
      constraints: [...asArray(context.brief?.constraints), ...asArray(context.brief?.budgetConstraints)],
      exclusions: context.exclusions,
      requirements: refs.requirements,
      dependencies: refs.dependencies,
      technicalPlan: context.technical
        ? {
            id: context.technical.id,
            version: context.technical.updatedAt.toISOString(),
            recommendations: context.technical.recommendations,
          }
        : null,
      technicalReferences: refs.technicalRefs,
      priorPlan,
      changedRequirementReferences: priorRecord
        ? refs.requirements
            .filter(
              (r) =>
                !priorRecord.requirements?.some((p) => p.requirementId === r.requirementId && p.version === r.version),
            )
            .map((r) => r.reference)
        : refs.requirements.map((r) => r.reference),
    });
    const parsedOutput = ExecutionPlanGeneratedSchema.safeParse(generated);
    if (!parsedOutput.success)
      throw new AppError(
        "EXECUTION_PLAN_INVALID_OUTPUT",
        "The generated handover could not be validated; no plan was saved.",
        502,
      );
    const output = parsedOutput.data;
    const uncovered = validateExecutionPlanOutput(output, refs, context.exclusions);
    const latest = await sourceContext(deps.prisma, input.projectId);
    if (latest.fingerprint !== context.fingerprint)
      throw new AppError(
        "EXECUTION_PLAN_STALE_INPUT",
        "Project scope changed during generation. Review the new source state and retry.",
        409,
      );
    const version =
      (await deps.prisma.executionPlan.aggregate({ where: { projectId: input.projectId }, _max: { version: true } }))
        ._max.version ?? 0;
    const plan = await deps.prisma.$transaction(
      async (tx) => {
        const transactionContext = await sourceContext(tx, input.projectId);
        if (transactionContext.fingerprint !== context.fingerprint)
          throw new AppError(
            "EXECUTION_PLAN_STALE_INPUT",
            "Project scope changed before the generated plan could be saved.",
            409,
          );
        const created = await tx.executionPlan.create({
          data: {
            projectId: input.projectId,
            version: version + 1,
            status: uncovered.length ? "DRAFT_INCOMPLETE" : "DRAFT",
            summary: output.summary,
            implementationSummary: output.implementationSummary,
            inputFingerprint: context.fingerprint,
            sourceBaseline: json(context.baseline),
            clientDeliverables: json(output.clientDeliverables),
            prerequisites: json(output.prerequisites),
            assumptions: json(output.assumptions),
            risks: json(output.risks),
            handoverChecklist: json(output.handoverChecklist),
            scopeImpact: json({ uncoveredRequirements: uncovered }),
            createdByUserId: input.actorId,
          },
        });
        const milestoneIds = new Map<string, string>();
        for (const milestone of output.milestones) {
          const row = await tx.executionMilestone.create({
            data: {
              planId: created.id,
              stableKey: milestone.key,
              title: milestone.title,
              description: milestone.description,
              objective: milestone.objective,
              displayOrder: milestone.order,
              acceptance: json(milestone.acceptance),
            },
          });
          milestoneIds.set(milestone.key, row.id);
          await tx.executionMilestoneRequirement.createMany({
            data: milestone.requirementReferences.map((reference) => ({
              milestoneId: row.id,
              requirementId: refs.requirements.find((r) => r.reference === reference)!.requirementId,
              version: refs.requirements.find((r) => r.reference === reference)!.version,
            })),
          });
        }
        const taskIds = new Map<string, string>();
        for (const task of output.tasks) {
          const row = await tx.executionTask.create({
            data: {
              planId: created.id,
              milestoneId: milestoneIds.get(task.milestoneKey)!,
              stableKey: task.key,
              title: task.title,
              description: task.description,
              responsibility: task.responsibility,
              priority: task.priority,
              acceptanceCriteria: json(task.acceptanceCriteria),
              technicalReferences: json(task.technicalReferences),
              constraints: json(task.constraints),
              deliverable: task.deliverable,
              rationale: task.rationale,
            },
          });
          taskIds.set(task.key, row.id);
          await tx.executionTaskRequirement.createMany({
            data: task.requirementReferences.map((reference) => {
              const req = refs.requirements.find((r) => r.reference === reference)!;
              return { taskId: row.id, requirementId: req.requirementId, version: req.version };
            }),
          });
        }
        for (const task of output.tasks)
          for (const dependency of task.dependencies)
            await tx.executionTaskDependency.create({
              data: {
                taskId: taskIds.get(task.key)!,
                dependsOnId: taskIds.get(dependency.taskKey)!,
                rationale: dependency.rationale,
              },
            });
        for (const req of refs.requirements)
          await tx.executionPlanRequirement.create({
            data: {
              planId: created.id,
              requirementId: req.requirementId,
              version: req.version,
              descriptionSnapshot: req.description,
              evidenceSnapshot: json(
                context.validRequirements
                  .find((r) => r.id === req.requirementId)!
                  .evidence.filter(
                    (e) => e.version === req.version && e.validationStatus === "VALID" && e.semanticSupport,
                  )
                  .map((e) => ({
                    sourceMessageId: e.sourceMessageId,
                    channel: e.sourceMessage.channel,
                    quotation: e.quotation,
                    createdAt: e.sourceMessage.createdAt.toISOString(),
                  })),
              ),
            },
          });
        await tx.auditEvent.create({
          data: {
            projectId: input.projectId,
            actorId: input.actorId,
            action: "EXECUTION_PLAN_GENERATED",
            metadata: { planId: created.id, version: created.version, uncoveredRequirementCount: uncovered.length },
          },
        });
        await tx.idempotencyRecord.updateMany({
          where: { scope, key: input.idempotencyKey },
          data: { status: "SUCCEEDED", response: json({ planId: created.id }) },
        });
        return includePlan(tx, created.id);
      },
      { isolationLevel: "Serializable" },
    );
    return toView(plan, uncovered);
  } catch (error) {
    await deps.prisma.idempotencyRecord.updateMany({
      where: { scope, key: input.idempotencyKey, status: "PROCESSING" },
      data: { status: "FAILED" },
    });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034")
      throw new AppError(
        "EXECUTION_PLAN_STALE_INPUT",
        "Project data changed concurrently. Reload the project and retry.",
        409,
      );
    if (error instanceof AIProviderError)
      throw new AppError(
        error.code,
        error.message,
        error.code === "AI_NOT_CONFIGURED" ||
          error.code === "AI_TIMEOUT" ||
          error.code === "AI_UNAVAILABLE" ||
          error.code === "AI_QUOTA_EXCEEDED"
          ? 503
          : 502,
      );
    throw error;
  }
}

export async function latestExecutionPlan(prisma: PrismaClient, projectId: string) {
  const row = await prisma.executionPlan.findFirst({ where: { projectId }, orderBy: { version: "desc" } });
  return row ? getExecutionPlan(prisma, projectId, row.id) : null;
}
export async function getExecutionPlan(prisma: PrismaClient, projectId: string, planId: string) {
  let row = await prisma.executionPlan.findFirst({ where: { id: planId, projectId } });
  if (!row) throw new AppError("EXECUTION_PLAN_NOT_FOUND", "The execution plan was not found.", 404);
  const current = await sourceContext(prisma, projectId);
  if (
    ["APPROVED", "DRAFT", "DRAFT_INCOMPLETE", "STALE"].includes(row.status) &&
    row.inputFingerprint !== current.fingerprint
  ) {
    const linked = await prisma.executionPlanRequirement.findMany({
      where: { planId },
      select: { requirementId: true, version: true },
    });
    const oldRequirementBaseline = (row.sourceBaseline as { requirements?: Array<{ id: string }> }).requirements ?? [];
    const currentRequirementBaseline = current.baseline.requirements as Array<{ id: string }>;
    const currentById = new Map(currentRequirementBaseline.map((r) => [r.id, r]));
    const oldById = new Map(oldRequirementBaseline.map((r) => [r.id, r]));
    const changed = oldRequirementBaseline
      .filter((r) => JSON.stringify(r) !== JSON.stringify(currentById.get(r.id)))
      .map((r) => r.id);
    for (const r of linked)
      if (
        !changed.includes(r.requirementId) &&
        current.project.requirements.find((item) => item.id === r.requirementId)?.version !== r.version
      )
        changed.push(r.requirementId);
    const newRequirementIds = currentRequirementBaseline.filter((r) => !oldById.has(r.id)).map((r) => r.id);
    const newReqs = current.validRequirements.filter((r) => !oldById.has(r.id)).map((r) => r.id);
    const saved = await includePlan(prisma, row.id);
    const savedTasks = saved.milestones.flatMap((m) => m.tasks);
    const changedSet = new Set(changed);
    const newRequirementSet = new Set(newReqs);
    const directlyAffected = new Set(
      savedTasks
        .filter((t) =>
          t.requirements.some((r) => changedSet.has(r.requirementId) || newRequirementSet.has(r.requirementId)),
        )
        .map((t) => t.id),
    );
    const taskEdges = savedTasks.flatMap((t) => t.dependencies.map((d) => [d.dependsOnId, t.id] as [string, string]));
    let grew = true;
    while (grew) {
      grew = false;
      for (const [from, to] of taskEdges)
        if (directlyAffected.has(from) && !directlyAffected.has(to)) {
          directlyAffected.add(to);
          grew = true;
        }
    }
    const affectedRequirementSet = new Set([...changed, ...newReqs]);
    const technicalPlanChanged =
      JSON.stringify((row.sourceBaseline as { technicalPlan?: unknown }).technicalPlan) !==
      JSON.stringify(current.baseline.technicalPlan);
    const briefChanged =
      JSON.stringify((row.sourceBaseline as { brief?: unknown }).brief) !== JSON.stringify(current.baseline.brief);
    const acceptedScopeChanges = current.baseline.acceptedScopeChanges as Array<{ id: string }>;
    const oldScopeIds = new Set(
      ((row.sourceBaseline as { acceptedScopeChanges?: Array<{ id: string }> }).acceptedScopeChanges ?? []).map(
        (x) => x.id,
      ),
    );
    const newlyAcceptedScopeChangeIds = acceptedScopeChanges.filter((x) => !oldScopeIds.has(x.id)).map((x) => x.id);
    const technical = (current.technical?.recommendations ?? {}) as Record<string, unknown>;
    const affectedTechnicalAreas: string[] = [];
    const affectedModules: string[] = [];
    const currentModules = Array.isArray(technical.modules)
      ? (technical.modules as Array<Record<string, unknown>>)
      : [];
    const currentIntegrations = Array.isArray(technical.integrations)
      ? (technical.integrations as Array<Record<string, unknown>>)
      : [];
    const previousTechnical = (
      row.sourceBaseline as {
        technicalPlan?: { modules?: Array<{ name: string }>; integrations?: Array<{ name: string }> } | null;
      }
    ).technicalPlan;
    const proposedModules = currentModules
      .filter(
        (item) => typeof item.name === "string" && !previousTechnical?.modules?.some((old) => old.name === item.name),
      )
      .map((item) => ({
        name: String(item.name),
        description: typeof item.description === "string" ? item.description : "",
        status: "PROPOSED",
      }));
    const proposedIntegrations = currentIntegrations
      .filter(
        (item) =>
          typeof item.name === "string" && !previousTechnical?.integrations?.some((old) => old.name === item.name),
      )
      .map((item) => ({
        name: String(item.name),
        description: typeof item.recommendation === "string" ? item.recommendation : "",
        status: "PROPOSED",
      }));
    const refsFor = (value: unknown): Set<string> =>
      new Set(
        Array.isArray(value)
          ? value.flatMap((entry) =>
              entry && typeof entry === "object" && "requirementId" in entry && typeof entry.requirementId === "string"
                ? [entry.requirementId]
                : [],
            )
          : [],
      );
    for (const area of ["frontend", "backend", "database", "architecture"]) {
      const item = technical[area] as Record<string, unknown> | undefined;
      if (item && [...refsFor(item.requirementReferences)].some((id) => affectedRequirementSet.has(id)))
        affectedTechnicalAreas.push(area);
    }
    for (const area of ["integrations", "modules"]) {
      const items = Array.isArray(technical[area]) ? (technical[area] as Array<Record<string, unknown>>) : [];
      for (const item of items)
        if ([...refsFor(item.requirementReferences)].some((id) => affectedRequirementSet.has(id))) {
          const label = typeof item.name === "string" ? item.name : typeof item.title === "string" ? item.title : area;
          affectedTechnicalAreas.push(`${area}:${label}`);
          if (area === "modules") affectedModules.push(label);
        }
    }
    if (technicalPlanChanged && affectedTechnicalAreas.length === 0)
      affectedTechnicalAreas.push("technical-plan-review-required");
    const impact = {
      changedRequirementIds: changed,
      newRequirementIds,
      newApprovedRequirementIds: newReqs,
      newlyAcceptedScopeChangeIds,
      affectedTaskIds: [...directlyAffected],
      affectedTaskKeys: savedTasks.filter((t) => directlyAffected.has(t.id)).map((t) => t.stableKey),
      affectedModules,
      proposedModules,
      proposedIntegrations,
      affectedTechnicalAreas: [...new Set(affectedTechnicalAreas)],
      technicalPlanChanged,
      briefChanged,
      agreementChanged:
        JSON.stringify((row.sourceBaseline as { agreement?: unknown }).agreement) !==
        JSON.stringify(current.baseline.agreement),
      action: "REVIEW_AND_GENERATE_REVISION",
    };
    await prisma.executionPlan.updateMany({
      where: { id: planId, status: row.status },
      data: { status: "STALE", scopeImpact: json(impact) },
    });
    row = { ...row, status: "STALE", scopeImpact: impact as Prisma.JsonValue };
  }
  const included = await includePlan(prisma, row.id);
  if (row.status === "DRAFT" || row.status === "DRAFT_INCOMPLETE") {
    // Coverage JSON is a cached UI projection. The relational task/milestone
    // links are authoritative, so stale metadata must never block a valid
    // draft (or conceal requirements that are actually uncovered).
    const refs = serializeBaseline(current);
    const persisted = await prisma.executionPlan.findFirst({
      where: { id: row.id, projectId },
      include: priorExecutionPlanInclude,
    });
    if (!persisted) throw new AppError("EXECUTION_PLAN_NOT_FOUND", "The execution plan was not found.", 404);
    const uncovered = validateExecutionPlanOutput(toGeneratedShape(persisted, refs), refs, current.exclusions);
    return toView(included, uncovered);
  }
  return toView(included, undefined);
}

export async function reviewExecutionPlan(
  prisma: PrismaClient,
  input: {
    projectId: string;
    planId: string;
    reviewerId: string;
    decision: "APPROVE" | "REJECT";
    comment?: string;
    idempotencyKey: string;
  },
) {
  const idempotencyKey = input.idempotencyKey;
  if (!idempotencyKey) throw new AppError("IDEMPOTENCY_KEY_REQUIRED", "A review Idempotency-Key is required.", 400);
  const scope = `execution-plan-review:${input.projectId}:${input.planId}`;
  const requestHash = hash({ decision: input.decision, comment: input.comment ?? null, reviewerId: input.reviewerId });
  try {
    await prisma.idempotencyRecord.create({ data: { key: idempotencyKey, scope, requestHash, status: "PROCESSING" } });
  } catch {
    const prior = await prisma.idempotencyRecord.findFirst({ where: { key: idempotencyKey, scope } });
    if (prior?.requestHash !== requestHash)
      throw new AppError("IDEMPOTENCY_KEY_REUSED", "Use a new key for a different review.", 409);
    if (prior?.status === "SUCCEEDED") return getExecutionPlan(prisma, input.projectId, input.planId);
    if (prior?.status !== "FAILED")
      throw new AppError("EXECUTION_PLAN_IN_PROGRESS", "This review is already processing.", 409);
    const claimed = await prisma.idempotencyRecord.updateMany({
      where: { key: idempotencyKey, scope, status: "FAILED", requestHash },
      data: { status: "PROCESSING" },
    });
    if (claimed.count !== 1)
      throw new AppError("EXECUTION_PLAN_IN_PROGRESS", "This review is already processing.", 409);
  }
  try {
    const plan = await getExecutionPlan(prisma, input.projectId, input.planId);
    if (plan.status === "STALE")
      throw new AppError(
        "EXECUTION_PLAN_STALE",
        "This plan no longer matches the approved project scope. Generate a reviewed revision first.",
        409,
        { impact: plan.scopeImpact },
      );
    if (!["DRAFT", "DRAFT_INCOMPLETE"].includes(plan.status))
      throw new AppError("EXECUTION_PLAN_NOT_REVIEWABLE", "Only a current draft can be reviewed.", 409, {
        status: plan.status,
        action: "Open the current draft or generate a new revision.",
      });
    const context = await sourceContext(prisma, input.projectId);
    if (context.fingerprint !== plan.inputFingerprint)
      throw new AppError("EXECUTION_PLAN_STALE", "The project changed before review.", 409);
    const refs = serializeBaseline(context);
    const saved = await prisma.executionPlan.findFirst({
      where: { id: input.planId, projectId: input.projectId },
      include: priorExecutionPlanInclude,
    });
    if (!saved) throw new AppError("EXECUTION_PLAN_NOT_FOUND", "The execution plan was not found.", 404);
    const uncovered = validateExecutionPlanOutput(toGeneratedShape(saved, refs), refs, context.exclusions);
    if (uncovered.length)
      throw new AppError(
        "EXECUTION_PLAN_INCOMPLETE",
        "Cover every currently approved requirement in a milestone or task before reviewing this plan.",
        409,
        { uncoveredRequirements: uncovered },
      );
    if (input.decision === "APPROVE" && blockers(context).length)
      throw new AppError("EXECUTION_PLAN_BLOCKED", "Project reviews must be current before handover approval.", 409, {
        blockers: blockers(context),
      });
    const update = await prisma.$transaction(
      async (tx) => {
        const transactionContext = await sourceContext(tx, input.projectId);
        if (transactionContext.fingerprint !== plan.inputFingerprint)
          throw new AppError("EXECUTION_PLAN_STALE", "Project data changed before the review was committed.", 409);
        const transactionPlan = await tx.executionPlan.findFirst({
          where: { id: input.planId, projectId: input.projectId },
          include: priorExecutionPlanInclude,
        });
        if (!transactionPlan) throw new AppError("EXECUTION_PLAN_NOT_FOUND", "The execution plan was not found.", 404);
        if (!["DRAFT", "DRAFT_INCOMPLETE"].includes(transactionPlan.status))
          throw new AppError(
            "EXECUTION_PLAN_REVIEW_CONFLICT",
            "The plan changed while the review was being saved.",
            409,
          );
        const transactionRefs = serializeBaseline(transactionContext);
        const transactionUncovered = validateExecutionPlanOutput(
          toGeneratedShape(transactionPlan, transactionRefs),
          transactionRefs,
          transactionContext.exclusions,
        );
        if (transactionUncovered.length)
          throw new AppError(
            "EXECUTION_PLAN_INCOMPLETE",
            "Cover every currently approved requirement in a milestone or task before reviewing this plan.",
            409,
            { uncoveredRequirements: transactionUncovered },
          );
        let reviewRevision = transactionPlan.revision;
        if (transactionPlan.status === "DRAFT_INCOMPLETE") {
          const reconciled = await tx.executionPlan.updateMany({
            where: {
              id: input.planId,
              projectId: input.projectId,
              status: "DRAFT_INCOMPLETE",
              revision: transactionPlan.revision,
              inputFingerprint: transactionContext.fingerprint,
            },
            data: { status: "DRAFT", scopeImpact: json({ uncoveredRequirements: [] }), revision: { increment: 1 } },
          });
          if (reconciled.count !== 1)
            throw new AppError(
              "EXECUTION_PLAN_REVIEW_CONFLICT",
              "The plan changed while the review was being saved.",
              409,
            );
          reviewRevision += 1;
        }
        const changed = await tx.executionPlan.updateMany({
          where: { id: input.planId, projectId: input.projectId, status: "DRAFT", revision: reviewRevision },
          data: {
            status: input.decision === "APPROVE" ? "APPROVED" : "REJECTED",
            reviewedByUserId: input.reviewerId,
            approvedAt: input.decision === "APPROVE" ? new Date() : null,
            scopeImpact: json({ uncoveredRequirements: [] }),
            revision: { increment: 1 },
          },
        });
        if (changed.count !== 1)
          throw new AppError(
            "EXECUTION_PLAN_REVIEW_CONFLICT",
            "The plan changed while the review was being saved.",
            409,
          );
        await tx.executionPlanReview.create({
          data: {
            planId: input.planId,
            reviewerId: input.reviewerId,
            decision: input.decision,
            comment: input.comment ?? null,
          },
        });
        await tx.auditEvent.create({
          data: {
            projectId: input.projectId,
            actorId: input.reviewerId,
            action: `EXECUTION_PLAN_${input.decision}`,
            metadata: { planId: input.planId },
          },
        });
        await tx.idempotencyRecord.updateMany({
          where: { key: idempotencyKey, scope, status: "PROCESSING" },
          data: { status: "SUCCEEDED", response: json({ planId: input.planId }) },
        });
        return includePlan(tx, input.planId);
      },
      { isolationLevel: "Serializable" },
    );
    return toView(update, undefined);
  } catch (error) {
    await prisma.idempotencyRecord.updateMany({
      where: { key: idempotencyKey, scope, status: "PROCESSING" },
      data: { status: "FAILED" },
    });
    throw error;
  }
}

export async function editExecutionPlan(
  prisma: PrismaClient,
  input: {
    projectId: string;
    planId: string;
    actorId: string;
    expectedRevision: number;
    content: ExecutionPlanGenerated;
  },
) {
  const parsed = ExecutionPlanGeneratedSchema.parse(input.content);
  const row = await prisma.executionPlan.findFirst({ where: { id: input.planId, projectId: input.projectId } });
  if (!row || !["DRAFT", "DRAFT_INCOMPLETE"].includes(row.status))
    throw new AppError("EXECUTION_PLAN_NOT_EDITABLE", "Only a draft execution plan can be edited.", 409);
  if (row.revision !== input.expectedRevision)
    throw new AppError("EXECUTION_PLAN_REVISION_CONFLICT", "The plan changed; reload before editing.", 409);
  const context = await sourceContext(prisma, input.projectId);
  const refs = serializeBaseline(context);
  const uncovered = validateExecutionPlanOutput(parsed, refs, context.exclusions);
  const transaction = prisma.$transaction(
    async (tx) => {
      const transactionContext = await sourceContext(tx, input.projectId);
      if (transactionContext.fingerprint !== context.fingerprint)
        throw new AppError(
          "EXECUTION_PLAN_REVISION_CONFLICT",
          "Project data changed while the draft was being edited.",
          409,
        );
      await tx.executionTaskDependency.deleteMany({ where: { task: { planId: row.id } } });
      await tx.executionTaskRequirement.deleteMany({ where: { task: { planId: row.id } } });
      await tx.executionMilestoneRequirement.deleteMany({ where: { milestone: { planId: row.id } } });
      await tx.executionTask.deleteMany({ where: { planId: row.id } });
      await tx.executionMilestone.deleteMany({ where: { planId: row.id } });
      const result = await tx.executionPlan.updateMany({
        where: {
          id: row.id,
          status: row.status,
          revision: input.expectedRevision,
          inputFingerprint: context.fingerprint,
        },
        data: {
          status: uncovered.length ? "DRAFT_INCOMPLETE" : "DRAFT",
          summary: parsed.summary,
          implementationSummary: parsed.implementationSummary,
          clientDeliverables: json(parsed.clientDeliverables),
          prerequisites: json(parsed.prerequisites),
          assumptions: json(parsed.assumptions),
          risks: json(parsed.risks),
          handoverChecklist: json(parsed.handoverChecklist),
          scopeImpact: json({ uncoveredRequirements: uncovered }),
          revision: { increment: 1 },
        },
      });
      if (result.count !== 1)
        throw new AppError("EXECUTION_PLAN_REVISION_CONFLICT", "The plan or source scope changed while editing.", 409);
      const mids = new Map<string, string>();
      for (const m of parsed.milestones) {
        const created = await tx.executionMilestone.create({
          data: {
            planId: row.id,
            stableKey: m.key,
            title: m.title,
            description: m.description,
            objective: m.objective,
            displayOrder: m.order,
            acceptance: json(m.acceptance),
          },
        });
        mids.set(m.key, created.id);
        await tx.executionMilestoneRequirement.createMany({
          data: m.requirementReferences.map((ref) => {
            const r = refs.requirements.find((x) => x.reference === ref)!;
            return { milestoneId: created.id, requirementId: r.requirementId, version: r.version };
          }),
        });
      }
      const tids = new Map<string, string>();
      for (const t of parsed.tasks) {
        const created = await tx.executionTask.create({
          data: {
            planId: row.id,
            milestoneId: mids.get(t.milestoneKey)!,
            stableKey: t.key,
            title: t.title,
            description: t.description,
            responsibility: t.responsibility,
            priority: t.priority,
            acceptanceCriteria: json(t.acceptanceCriteria),
            technicalReferences: json(t.technicalReferences),
            constraints: json(t.constraints),
            deliverable: t.deliverable,
            rationale: t.rationale,
          },
        });
        tids.set(t.key, created.id);
        await tx.executionTaskRequirement.createMany({
          data: t.requirementReferences.map((ref) => {
            const r = refs.requirements.find((x) => x.reference === ref)!;
            return { taskId: created.id, requirementId: r.requirementId, version: r.version };
          }),
        });
      }
      for (const t of parsed.tasks)
        for (const d of t.dependencies)
          await tx.executionTaskDependency.create({
            data: { taskId: tids.get(t.key)!, dependsOnId: tids.get(d.taskKey)!, rationale: d.rationale },
          });
      return includePlan(tx, row.id);
    },
    { isolationLevel: "Serializable" },
  );
  const updated = await transaction.catch((error: unknown) => {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2034")
      throw new AppError(
        "EXECUTION_PLAN_REVISION_CONFLICT",
        "The plan or project scope changed while editing. Reload the latest draft and retry.",
        409,
      );
    throw error;
  });
  return toView(updated, uncovered);
}

export async function listExecutionPlanVersions(prisma: PrismaClient, projectId: string) {
  const latest = await prisma.executionPlan.findFirst({
    where: { projectId },
    orderBy: { version: "desc" },
    select: { id: true },
  });
  if (latest) await getExecutionPlan(prisma, projectId, latest.id);
  const rows = await prisma.executionPlan.findMany({
    where: { projectId },
    orderBy: { version: "desc" },
    select: {
      id: true,
      version: true,
      revision: true,
      status: true,
      summary: true,
      createdAt: true,
      updatedAt: true,
      approvedAt: true,
      inputFingerprint: true,
    },
  });
  const current = await sourceContext(prisma, projectId);
  return rows.map((row) => ({ ...row, current: row.inputFingerprint === current.fingerprint }));
}
export async function exportExecutionPlan(
  prisma: PrismaClient,
  projectId: string,
  planId: string,
  format: "json" | "markdown",
) {
  const plan = await getExecutionPlan(prisma, projectId, planId);
  if (plan.status !== "APPROVED" || plan.current !== true)
    throw new AppError(
      "EXECUTION_PLAN_NOT_FINAL",
      "Only the current approved handover plan can be exported as final.",
      409,
      { status: plan.status, impact: plan.scopeImpact },
    );
  if (format === "json")
    return {
      contentType: "application/json",
      filename: `clarivo-handover-v${plan.version}.json`,
      body: JSON.stringify(plan, null, 2),
    };
  const lines = [
    `# ${plan.summary}`,
    "",
    plan.implementationSummary,
    "",
    ...plan.milestones.flatMap((m) => [
      `## ${m.title}`,
      m.description,
      ...m.tasks.map(
        (t) =>
          `- **${t.title}** (${t.priority}; ${t.responsibility}) — ${t.description}\n  - Acceptance: ${asArray(t.acceptanceCriteria).join("; ")}`,
      ),
    ]),
  ];
  return {
    contentType: "text/markdown; charset=utf-8",
    filename: `clarivo-handover-v${plan.version}.md`,
    body: lines.join("\n"),
  };
}

function toGeneratedShape(
  row: PriorExecutionPlanRow,
  refs: ReturnType<typeof serializeBaseline>,
): ExecutionPlanGenerated {
  const currentRefById = new Map(refs.requirements.map((r) => [r.requirementId, r.reference]));
  const taskKeyById = new Map(row.tasks.map((t) => [t.id, t.stableKey]));
  return ExecutionPlanGeneratedSchema.parse({
    summary: row.summary,
    implementationSummary: row.implementationSummary,
    milestones: row.milestones.map((m) => ({
      key: m.stableKey,
      title: m.title,
      description: m.description,
      objective: m.objective,
      order: m.displayOrder,
      requirementReferences: m.requirements.flatMap((r) =>
        currentRefById.has(r.requirementId) ? [currentRefById.get(r.requirementId)] : [],
      ),
      acceptance: m.acceptance,
    })),
    tasks: row.tasks.map((t) => ({
      key: t.stableKey,
      milestoneKey: row.milestones.find((m) => m.id === t.milestoneId)?.stableKey,
      title: t.title,
      description: t.description,
      responsibility: t.responsibility,
      priority: t.priority,
      requirementReferences: t.requirements.flatMap((r) =>
        currentRefById.has(r.requirementId) ? [currentRefById.get(r.requirementId)] : [],
      ),
      technicalReferences: t.technicalReferences,
      dependencies: t.dependencies.flatMap((d) =>
        taskKeyById.has(d.dependsOnId) ? [{ taskKey: taskKeyById.get(d.dependsOnId), rationale: d.rationale }] : [],
      ),
      acceptanceCriteria: t.acceptanceCriteria,
      constraints: t.constraints,
      deliverable: t.deliverable,
      rationale: t.rationale,
    })),
    clientDeliverables: row.clientDeliverables,
    prerequisites: row.prerequisites,
    assumptions: row.assumptions,
    risks: row.risks,
    handoverChecklist: row.handoverChecklist,
  });
}
function toView(row: ExecutionPlanRow, uncovered: unknown) {
  const requirementLinks = new Map(
    row.requirements.map((r) => [
      r.requirementId,
      {
        id: r.requirementId,
        version: r.version,
        description: r.descriptionSnapshot,
        evidence: Array.isArray(r.evidenceSnapshot) ? r.evidenceSnapshot : [],
      },
    ]),
  );
  return {
    id: row.id,
    projectId: row.projectId,
    version: row.version,
    revision: row.revision,
    status: row.status,
    summary: row.summary,
    implementationSummary: row.implementationSummary,
    sourceBaseline: row.sourceBaseline,
    inputFingerprint: row.inputFingerprint,
    current: row.status !== "STALE",
    scopeImpact: row.scopeImpact,
    uncoveredRequirements: Array.isArray(uncovered)
      ? uncovered
      : ((row.scopeImpact as { uncoveredRequirements?: unknown[] } | null)?.uncoveredRequirements ?? []),
    clientDeliverables: row.clientDeliverables,
    prerequisites: row.prerequisites,
    assumptions: row.assumptions,
    risks: row.risks,
    handoverChecklist: row.handoverChecklist,
    requirements: [...requirementLinks.values()],
    milestones: row.milestones.map((m) => ({
      id: m.id,
      key: m.stableKey,
      title: m.title,
      description: m.description,
      objective: m.objective,
      order: m.displayOrder,
      acceptance: m.acceptance,
      requirements: m.requirements
        .map((r) => requirementLinks.get(r.requirementId))
        .filter((link) => link !== undefined),
      tasks: m.tasks.map((t) => ({
        id: t.id,
        key: t.stableKey,
        title: t.title,
        description: t.description,
        responsibility: t.responsibility,
        priority: t.priority,
        acceptanceCriteria: t.acceptanceCriteria,
        technicalReferences: t.technicalReferences,
        constraints: t.constraints,
        deliverable: t.deliverable,
        rationale: t.rationale,
        requirements: t.requirements
          .map((r) => requirementLinks.get(r.requirementId))
          .filter((link) => link !== undefined),
        dependencies: t.dependencies.map((d) => ({
          taskKey: d.dependsOn.stableKey,
          title: d.dependsOn.title,
          rationale: d.rationale,
        })),
      })),
    })),
    reviews: row.reviews,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    approvedAt: row.approvedAt,
  };
}
