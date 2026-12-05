import type { Prisma, PrismaClient } from "@prisma/client";

export async function refreshDraftReport(prisma: PrismaClient, projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      briefDraft: true,
      requirements: { include: { evidence: true }, orderBy: { createdAt: "asc" } },
      clarifications: { orderBy: [{ priority: "asc" }, { createdAt: "asc" }] },
      conflicts: { orderBy: { createdAt: "asc" } },
      dependencies: { orderBy: { createdAt: "asc" } },
      blockers: { where: { status: "OPEN" }, orderBy: { createdAt: "asc" } },
      interviewSessions: { orderBy: { updatedAt: "desc" }, take: 1, select: { id: true, status: true } },
    },
  });
  if (!project) throw new Error("PROJECT_NOT_FOUND");
  if (project.briefDraft?.manuallyEdited) return { status: "PRESERVED", brief: project.briefDraft } as const;

  const previous = asRecord(project.briefDraft?.content);
  const requirements = project.requirements.map((requirement) => ({
    requirementId: requirement.id,
    description: requirement.description,
    category: requirement.category,
    classification: requirement.classification,
    approvalStatus: requirement.approvalStatus,
    validationStatus: requirement.validationStatus,
    version: requirement.version,
    evidence: requirement.evidence
      .filter((item) => item.version === requirement.version)
      .map((item) => ({ id: item.id, sourceMessageId: item.sourceMessageId, quotation: item.quotation })),
    unresolvedDecisions: arrayValue(requirement.unresolvedDecisions),
  }));
  const content = {
    ...previous,
    projectTitle: project.name,
    projectSummary: previous.projectSummary ?? null,
    requirements,
    confirmedRequirements: requirements.filter((item) => item.classification === "CONFIRMED"),
    unclearRequirements: requirements.filter((item) => item.classification === "UNCLEAR"),
    missingDecisions: requirements.flatMap((item) => item.unresolvedDecisions),
    suggestedRequirements: requirements.filter((item) => item.classification === "SUGGESTED"),
    clarifications: project.clarifications.map((item) => ({
      id: item.id,
      question: item.question,
      priority: item.priority,
      status: item.status,
    })),
    conflicts: project.conflicts.map((item) => ({
      id: item.id,
      requirementId: item.requirementId,
      description: item.description,
      status: item.status,
    })),
    dependencies: project.dependencies.map((item) => ({
      id: item.id,
      fromRequirementId: item.fromRequirementId,
      toRequirementId: item.toRequirementId,
      description: item.description,
      status: item.status,
    })),
    blockers: project.blockers.map((item) => ({
      id: item.id,
      requirementId: item.requirementId,
      kind: item.kind,
      description: item.description,
    })),
    interviewSessionId: project.interviewSessions[0]?.id ?? null,
    interviewStatus: project.interviewSessions[0]?.status ?? null,
    generatedBy: "CLARIVO_BACKEND",
  } satisfies Prisma.InputJsonValue;

  const brief = project.briefDraft
    ? await prisma.briefDraft.update({ where: { projectId }, data: { content, version: { increment: 1 } } })
    : await prisma.briefDraft.create({ data: { projectId, content } });
  return { status: "UPDATED", brief } as const;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function arrayValue(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}
