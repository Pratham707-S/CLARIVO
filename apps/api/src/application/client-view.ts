import type { PrismaClient } from "@prisma/client";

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
    briefDraft.content && typeof briefDraft.content === "object"
      ? (briefDraft.content as Record<string, unknown>)
      : {};
  return {
    id: briefDraft.id,
    projectId: briefDraft.projectId,
    version: briefDraft.version,
    updatedAt: briefDraft.updatedAt.toISOString(),
    objective: typeof content.objective === "string" ? content.objective : null,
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
      include: { evidence: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.clarification.findMany({
      where: { projectId: input.projectId, status: "OPEN" },
      orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
    }),
    prisma.briefDraft.findUnique({ where: { projectId: input.projectId } }),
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
  ]);

  return {
    project,
    session,
    requirements: requirements.map((requirement) => ({
      ...requirement,
      evidence: requirement.evidence.filter((item) => item.version === requirement.version),
    })),
    clarifications,
    brief: normalizeBriefDraft(briefDraft),
    latestSharedSnapshot: snapshot,
    agreement,
    report,
    approvedTechnicalPlan,
    dependencies,
    requirementChanges: requirementVersions.filter((version) => version.version > 1),
    activity,
  };
}
