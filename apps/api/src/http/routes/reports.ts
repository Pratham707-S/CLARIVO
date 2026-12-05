import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import { getReportForProject } from "../../application/reports-read.js";
import { retryReportJob } from "../../application/report.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { projectMembership, requireRole } from "../../application/projects.js";
import { AppError } from "../errors.js";

export function reportsRouter(dependencies: { prisma: PrismaClient }): Router {
  const router = Router();
  router.use("/api/v1/projects", requireAuth());

  router.get("/api/v1/projects/:projectId/report", async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      response.json(await getReportForProject(dependencies.prisma, projectId, membership.role));
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/projects/:projectId/report/jobs/:jobId/retry", requireCsrf, async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      if (!request.header("idempotency-key"))
        throw new AppError("IDEMPOTENCY_KEY_REQUIRED", "An Idempotency-Key header is required.", 400);
      const jobId = param(request.params.jobId);
      const report = await retryReportJob(dependencies.prisma, projectId, jobId);
      response.json({ report });
    } catch (error) {
      next(error);
    }
  });
  return router;
}

function param(value: string | string[] | undefined): string {
  if (!value || Array.isArray(value))
    throw new AppError("INVALID_PARAMETER", "The requested identifier is invalid.", 400);
  return value;
}
