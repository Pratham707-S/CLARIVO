import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import { ExecutionPlanEditSchema, ExecutionPlanReviewSchema } from "@clarivo/contracts";
import {
  editExecutionPlan,
  exportExecutionPlan,
  generateExecutionPlan,
  getExecutionPlan,
  getExecutionReadiness,
  latestExecutionPlan,
  listExecutionPlanVersions,
  reviewExecutionPlan,
} from "../../application/execution-planning.js";
import { projectMembership, requireRole } from "../../application/projects.js";
import type { AIProvider } from "../../integrations/ai/provider.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { AppError } from "../errors.js";
import { parseBody } from "../validation.js";

export function executionPlanningRouter(deps: { prisma: PrismaClient; provider: AIProvider; model: string }): Router {
  const router = Router();
  router.use("/api/v1/projects", requireAuth());
  const authorize = async (projectId: string, userId: string) => {
    const membership = await projectMembership(deps.prisma, projectId, userId);
    requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
  };
  router.get("/api/v1/projects/:projectId/execution-plan/readiness", async (req, res, next) => {
    try {
      const projectId = param(req.params.projectId);
      await authorize(projectId, req.user!.id);
      res.json({ readiness: await getExecutionReadiness(deps.prisma, projectId) });
    } catch (e) {
      next(e);
    }
  });
  router.get("/api/v1/projects/:projectId/execution-plan/versions", async (req, res, next) => {
    try {
      const projectId = param(req.params.projectId);
      await authorize(projectId, req.user!.id);
      res.json({ versions: await listExecutionPlanVersions(deps.prisma, projectId) });
    } catch (e) {
      next(e);
    }
  });
  router.get("/api/v1/projects/:projectId/execution-plan", async (req, res, next) => {
    try {
      const projectId = param(req.params.projectId);
      await authorize(projectId, req.user!.id);
      res.json({ plan: await latestExecutionPlan(deps.prisma, projectId) });
    } catch (e) {
      next(e);
    }
  });
  router.post("/api/v1/projects/:projectId/execution-plan/generate", requireCsrf, async (req, res, next) => {
    try {
      const projectId = param(req.params.projectId);
      await authorize(projectId, req.user!.id);
      const idempotencyKey = req.header("idempotency-key");
      if (!idempotencyKey || idempotencyKey.length > 200)
        throw new AppError("IDEMPOTENCY_KEY_REQUIRED", "A valid Idempotency-Key header is required.", 400);
      res
        .status(201)
        .json({ plan: await generateExecutionPlan(deps, { projectId, actorId: req.user!.id, idempotencyKey }) });
    } catch (e) {
      next(e);
    }
  });
  router.post("/api/v1/projects/:projectId/execution-plan/:planId/revise", requireCsrf, async (req, res, next) => {
    try {
      const projectId = param(req.params.projectId);
      await authorize(projectId, req.user!.id);
      const prior = await getExecutionPlan(deps.prisma, projectId, param(req.params.planId));
      if (prior.status !== "STALE")
        throw new AppError(
          "EXECUTION_PLAN_REVISION_NOT_REQUIRED",
          "A new plan revision is available after its approved source scope changes.",
          409,
        );
      const key = req.header("idempotency-key");
      if (!key || key.length > 200)
        throw new AppError("IDEMPOTENCY_KEY_REQUIRED", "A valid Idempotency-Key header is required.", 400);
      res
        .status(201)
        .json({ plan: await generateExecutionPlan(deps, { projectId, actorId: req.user!.id, idempotencyKey: key }) });
    } catch (e) {
      next(e);
    }
  });
  router.put("/api/v1/projects/:projectId/execution-plan/:planId", requireCsrf, async (req, res, next) => {
    try {
      const projectId = param(req.params.projectId);
      await authorize(projectId, req.user!.id);
      const body = parseBody(ExecutionPlanEditSchema, req.body);
      const { expectedRevision, ...content } = body;
      res.json({
        plan: await editExecutionPlan(deps.prisma, {
          projectId,
          planId: param(req.params.planId),
          actorId: req.user!.id,
          expectedRevision,
          content,
        }),
      });
    } catch (e) {
      next(e);
    }
  });
  router.post("/api/v1/projects/:projectId/execution-plan/:planId/review", requireCsrf, async (req, res, next) => {
    try {
      const projectId = param(req.params.projectId);
      await authorize(projectId, req.user!.id);
      const body = parseBody(ExecutionPlanReviewSchema, req.body);
      const key = req.header("idempotency-key");
      if (!key || key.length > 200)
        throw new AppError("IDEMPOTENCY_KEY_REQUIRED", "A valid Idempotency-Key header is required.", 400);
      res.json({
        plan: await reviewExecutionPlan(deps.prisma, {
          projectId,
          planId: param(req.params.planId),
          reviewerId: req.user!.id,
          idempotencyKey: key,
          decision: body.decision,
          ...(body.comment === undefined ? {} : { comment: body.comment }),
        }),
      });
    } catch (e) {
      next(e);
    }
  });
  router.get("/api/v1/projects/:projectId/execution-plan/:planId/export", async (req, res, next) => {
    try {
      const projectId = param(req.params.projectId);
      await authorize(projectId, req.user!.id);
      const format = req.query.format === "markdown" ? "markdown" : req.query.format === "json" ? "json" : null;
      if (!format) throw new AppError("INVALID_EXPORT_FORMAT", "Choose json or markdown export.", 400);
      const file = await exportExecutionPlan(deps.prisma, projectId, param(req.params.planId), format);
      res.type(file.contentType).attachment(file.filename).send(file.body);
    } catch (e) {
      next(e);
    }
  });
  router.get("/api/v1/projects/:projectId/execution-plan/:planId", async (req, res, next) => {
    try {
      const projectId = param(req.params.projectId);
      await authorize(projectId, req.user!.id);
      res.json({ plan: await getExecutionPlan(deps.prisma, projectId, param(req.params.planId)) });
    } catch (e) {
      next(e);
    }
  });
  return router;
}
function param(value: string | string[] | undefined): string {
  if (!value || Array.isArray(value))
    throw new AppError("INVALID_PARAMETER", "The requested identifier is invalid.", 400);
  return value;
}
