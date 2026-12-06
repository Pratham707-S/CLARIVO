import type { PrismaClient, ProjectRole } from "@prisma/client";

export async function getReportForProject(prisma: PrismaClient, projectId: string, role: ProjectRole) {
  const [brief, job, project] = await Promise.all([
    prisma.briefDraft.findUnique({ where: { projectId } }),
    prisma.reportJob.findFirst({ where: { projectId }, orderBy: { createdAt: "desc" } }),
    prisma.project.findUnique({ where: { id: projectId }, select: { id: true, name: true } }),
  ]);
  return {
    project,
    role,
    status: job?.status ?? (brief ? "SUCCEEDED" : "NOT_STARTED"),
    job: job
      ? { id: job.id, status: job.status, attempts: job.attempts, errorCode: job.errorCode, updatedAt: job.updatedAt }
      : null,
    brief,
  };
}
