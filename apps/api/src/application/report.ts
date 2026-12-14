import type { Prisma, PrismaClient } from "@prisma/client";
import { extractStructuredProjectFacts, objectiveGroundedInEvidence } from "./project-facts.js";
import { AppError } from "../http/errors.js";

export async function enqueueReportRefresh(prisma: PrismaClient, projectId: string, sourceVersion: number) {
  const job = await prisma.reportJob.upsert({
    where: { projectId_sourceVersion: { projectId, sourceVersion } },
    create: { projectId, sourceVersion },
    update: { status: "PENDING", nextAttemptAt: new Date(), errorCode: null, lockedAt: null },
  });
  return processReportJob(prisma, job.id);
}

export async function processPendingReportJob(prisma: PrismaClient) {
  await prisma.reportJob.updateMany({
    where: { status: "RUNNING", lockedAt: { lt: new Date(Date.now() - 60_000) } },
    data: {
      status: "RETRYABLE_FAILED",
      nextAttemptAt: new Date(),
      lockedAt: null,
      errorCode: "WORKER_RESTART_RECOVERY",
    },
  });
  const job = await prisma.reportJob.findFirst({
    where: { status: { in: ["PENDING", "RETRYABLE_FAILED"] }, nextAttemptAt: { lte: new Date() } },
    orderBy: { createdAt: "asc" },
  });
  return job ? processReportJob(prisma, job.id) : null;
}

export function startReportWorker(prisma: PrismaClient, intervalMs = 1000) {
  let stopped = false;
  const tick = async () => {
    if (stopped) return;
    try {
      await processPendingReportJob(prisma);
    } catch {
      // The job remains persisted for the next retry or manual retry.
    }
    if (!stopped) setTimeout(() => void tick(), intervalMs);
  };
  void tick();
  return () => {
    stopped = true;
  };
}

export async function retryReportJob(prisma: PrismaClient, projectId: string, jobId: string) {
  const job = await prisma.reportJob.findFirst({ where: { id: jobId, projectId } });
  if (!job) throw new AppError("REPORT_JOB_NOT_FOUND", "The report job was not found.", 404);
  if (job.status === "RUNNING")
    throw new AppError("REPORT_JOB_IN_PROGRESS", "The report is already being processed.", 409);
  return processReportJob(prisma, job.id, true);
}

async function processReportJob(prisma: PrismaClient, jobId: string, manual = false) {
  const claimed = await prisma.reportJob.updateMany({
    where: {
      id: jobId,
      ...(manual
        ? { status: { in: ["FAILED", "RETRYABLE_FAILED", "PENDING"] } }
        : { status: { in: ["PENDING", "RETRYABLE_FAILED"] }, nextAttemptAt: { lte: new Date() } }),
    },
    data: { status: "RUNNING", lockedAt: new Date(), attempts: { increment: 1 }, errorCode: null },
  });
  if (claimed.count !== 1) return prisma.reportJob.findUnique({ where: { id: jobId } });
  const job = await prisma.reportJob.findUniqueOrThrow({ where: { id: jobId } });
  try {
    const report = await refreshDraftReport(prisma, job.projectId);
    const updated = await prisma.reportJob.update({
      where: { id: job.id },
      data: { status: "SUCCEEDED", completedAt: new Date(), lockedAt: null, errorCode: null },
    });
    return { job: updated, report };
  } catch (error) {
    const retryable = job.attempts < job.maxAttempts;
    const updated = await prisma.reportJob.update({
      where: { id: job.id },
      data: {
        status: retryable ? "RETRYABLE_FAILED" : "FAILED",
        errorCode: error instanceof Error ? error.message : "REPORT_REFRESH_FAILED",
        nextAttemptAt: new Date(Date.now() + Math.min(job.attempts * 1000, 30_000)),
        lockedAt: null,
      },
    });
    return { job: updated, report: null };
  }
}

export async function refreshDraftReport(prisma: PrismaClient, projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      briefDraft: true,
      requirements: { include: { evidence: true }, orderBy: { createdAt: "asc" } },
      messages: { orderBy: { createdAt: "asc" }, select: { content: true } },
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
  const structuredFacts = extractStructuredProjectFacts(project.messages);
  const content = {
    ...previous,
    projectTitle: project.name,
    objective: objectiveGroundedInEvidence(previous.objective ?? previous.projectSummary, project.messages),
    projectSummary: objectiveGroundedInEvidence(previous.projectSummary ?? previous.objective, project.messages),
    budget: structuredFacts.budget,
    timeline: structuredFacts.timeline,
    targetUsers: structuredFacts.targetUsers,
    targetAudience: structuredFacts.targetUsers,
    exclusions: structuredFacts.exclusions,
    futureScope: structuredFacts.futureScope,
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
    structuredFacts,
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
