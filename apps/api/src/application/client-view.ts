import type { PrismaClient } from "@prisma/client";
import { reconcileProjectClarifications } from "./clarification-reconciliation.js";
import { evaluateReadiness } from "./readiness.js";
import { ensureCanonicalBriefDraft } from "./brief.js";

const CLIENT_SAFE_AUDIT_ACTIONS = [
  "INTERVIEW_SESSION_CREATED",
  "SOURCE_MESSAGE_CREATED",
  "REQUIREMENT_REVISED",
  "REQUIREMENT_APPROVED",
  "REQUIREMENT_REJECTED",
  "BRIEF_SNAPSHOT_CREATED",
  "TECHNICAL_PLAN_REVIEWED",
  "AGREEMENT_CLIENT_APPROVED",
  "AGREEMENT_CLIENT_REJECTED",
  "AGREEMENT_DEVELOPER_APPROVED",
  "AGREEMENT_DEVELOPER_REJECTED",
  "INTERVIEW_COMPLETED",
];

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function normalizeBriefDraft(
  briefDraft: {
    id: string;
    projectId: string;
    version: number;
    content: unknown;
    updatedAt: Date;
  } | null,
) {
  if (!briefDraft) return null;
  const content =
    briefDraft.content && typeof briefDraft.content === "object" ? (briefDraft.content as Record<string, unknown>) : {};
  return {
    id: briefDraft.id,
    projectId: briefDraft.projectId,
    version: briefDraft.version,
    updatedAt: briefDraft.updatedAt.toISOString(),
    objective: typeof content.objective === "string" ? content.objective : null,
    budget: typeof content.budget === "string" ? content.budget : null,
    timeline: typeof content.timeline === "string" ? content.timeline : null,
    exclusions: asStringArray(content.exclusions),
    futureScope: asStringArray(content.futureScope),
    targetUsers: asStringArray(content.targetUsers ?? content.targetAudience),
    structuredFacts:
      content.structuredFacts && typeof content.structuredFacts === "object" && !Array.isArray(content.structuredFacts)
        ? content.structuredFacts
        : null,
    scope: asStringArray(content.scope),
    deliverables: asStringArray(content.deliverables),
    nonFunctionalRequirements: asStringArray(content.nonFunctionalRequirements),
    clientResponsibilities: asStringArray(content.clientResponsibilities),
    unresolvedDecisions: asStringArray(content.unresolvedDecisions),
    scopeAmbiguities: asStringArray(content.scopeAmbiguities),
  };
}

/**
 * Builds the canonical client-safe project view shared by registered client accounts
 * and token-authorized public intake sessions.
 */
export async function getProjectClientView(
  prisma: PrismaClient,
  input: { projectId: string; interviewSessionId?: string; clientUserId?: string },
) {
  await reconcileProjectClarifications(prisma, { projectId: input.projectId });
  const [
    project,
    session,
    requirements,
    clarifications,
    briefDraft,
    snapshot,
    agreement,
    report,
    approvedTechnicalPlan,
    dependencies,
    requirementVersions,
    activity,
    readiness,
    clarificationHistory,
    clarificationResolutionEvents,
  ] = await Promise.all([
    prisma.project.findUnique({
      where: { id: input.projectId },
      select: { id: true, name: true, createdAt: true, updatedAt: true },
    }),
    prisma.interviewSession.findFirst({
      where: input.interviewSessionId
        ? { id: input.interviewSessionId, projectId: input.projectId }
        : input.clientUserId
          ? { projectId: input.projectId, clientUserId: input.clientUserId }
          : { projectId: input.projectId },
      orderBy: { updatedAt: "desc" },
      select: { id: true, status: true, stateVersion: true, updatedAt: true },
    }),
    prisma.requirement.findMany({
      where: { projectId: input.projectId },
      include: { evidence: { include: { sourceMessage: { select: { channel: true, createdAt: true } } } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.clarification.findMany({
      where: { projectId: input.projectId, status: "OPEN" },
      orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
    }),
    ensureCanonicalBriefDraft(prisma, input.projectId),
    prisma.briefSnapshot.findFirst({ where: { projectId: input.projectId }, orderBy: { version: "desc" } }),
    prisma.projectAgreement.findFirst({
      where: { projectId: input.projectId },
      orderBy: { createdAt: "desc" },
      include: { decisions: true },
    }),
    prisma.reportJob.findFirst({
      where: { projectId: input.projectId },
      orderBy: { createdAt: "desc" },
      select: { id: true, status: true, attempts: true, errorCode: true, updatedAt: true },
    }),
    prisma.technicalPlan.findFirst({
      where: { projectId: input.projectId, status: "APPROVED" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        projectId: true,
        status: true,
        model: true,
        recommendations: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.requirementDependency.findMany({
      where: { projectId: input.projectId },
      orderBy: { createdAt: "asc" },
    }),
    prisma.requirementVersion.findMany({
      where: { requirement: { projectId: input.projectId } },
      orderBy: [{ createdAt: "desc" }, { version: "desc" }],
      take: 30,
      include: {
        requirement: {
          select: {
            id: true,
            description: true,
            category: true,
            classification: true,
            approvalStatus: true,
            version: true,
          },
        },
      },
    }),
    prisma.auditEvent.findMany({
      where: {
        projectId: input.projectId,
        action: { in: CLIENT_SAFE_AUDIT_ACTIONS },
      },
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
    evaluateReadiness(prisma, { projectId: input.projectId, actorId: input.clientUserId ?? input.projectId }).catch(
      () => null,
    ),
    prisma.clarification.findMany({
      where: { projectId: input.projectId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 50,
      select: {
        id: true,
        projectId: true,
        requirementId: true,
        question: true,
        priority: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.auditEvent.findMany({
      where: { projectId: input.projectId, action: "CLARIFICATION_RESOLVED" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
      select: { metadata: true, createdAt: true },
    }),
  ]);

  const resolutionByClarificationId = new Map<
    string,
    { sourceMessageId: string | null; answer: string | null; resolvedAt: Date }
  >();
  for (const event of clarificationResolutionEvents) {
    const metadata =
      event.metadata && typeof event.metadata === "object" && !Array.isArray(event.metadata)
        ? (event.metadata as Record<string, unknown>)
        : {};
    if (typeof metadata.clarificationId !== "string" || resolutionByClarificationId.has(metadata.clarificationId))
      continue;
    resolutionByClarificationId.set(metadata.clarificationId, {
      sourceMessageId: typeof metadata.sourceMessageId === "string" ? metadata.sourceMessageId : null,
      answer: typeof metadata.answer === "string" ? metadata.answer : null,
      resolvedAt: event.createdAt,
    });
  }
  const clarificationSourceIds = [
    ...new Set(
      [...resolutionByClarificationId.values()].flatMap((item) => (item.sourceMessageId ? [item.sourceMessageId] : [])),
    ),
  ];
  const clarificationSources = clarificationSourceIds.length
    ? await prisma.sourceMessage.findMany({
        where: { projectId: input.projectId, id: { in: clarificationSourceIds } },
        select: { id: true, content: true, channel: true, createdAt: true },
      })
    : [];
  const clarificationSourceById = new Map(clarificationSources.map((source) => [source.id, source]));

  const previousByReqVersion = new Map<string, string>();
  for (const v of requirementVersions) {
    previousByReqVersion.set(`${v.requirementId}:${v.version}`, v.description);
  }
  const enrichedChanges = requirementVersions
    .filter((version) => version.version > 1)
    .map((version) => ({
      ...version,
      previousDescription: previousByReqVersion.get(`${version.requirementId}:${version.version - 1}`) ?? null,
    }));

  return {
    project,
    session,
    requirements: requirements.map((requirement) => ({
      ...requirement,
      evidence: requirement.evidence
        .filter((item) => item.version === requirement.version)
        .map(({ sourceMessage, ...item }) => ({
          ...item,
          sourceChannel: sourceMessage.channel,
          sourceCreatedAt: sourceMessage.createdAt.toISOString(),
        })),
    })),
    clarifications,
    clarificationHistory: clarificationHistory.map((item) => {
      const resolution = resolutionByClarificationId.get(item.id);
      const source = resolution?.sourceMessageId ? clarificationSourceById.get(resolution.sourceMessageId) : undefined;
      return {
        ...item,
        createdAt: item.createdAt.toISOString(),
        answer: source?.content ?? resolution?.answer ?? null,
        resolvedAt: resolution?.resolvedAt.toISOString() ?? null,
        evidence: source
          ? { sourceMessageId: source.id, channel: source.channel, createdAt: source.createdAt.toISOString() }
          : null,
      };
    }),
    brief: normalizeBriefDraft(briefDraft),
    latestSharedSnapshot: snapshot,
    agreement,
    report,
    approvedTechnicalPlan,
    dependencies,
    requirementChanges: enrichedChanges,
    readinessSummary: readiness
      ? {
          status: readiness.status,
          blockingCount: readiness.checks.filter((c) => !c.passed && c.blocking).length,
          pendingApprovalCount: requirements.filter(
            (r) =>
              r.classification !== "SUGGESTED" && r.approvalStatus !== "APPROVED" && r.approvalStatus !== "REJECTED",
          ).length,
          blockingChecks: readiness.checks
            .filter((c) => !c.passed && c.blocking)
            .slice(0, 12)
            .map((c) => ({ code: c.code, label: c.label, details: c.details })),
        }
      : null,
    activity,
  };
}
