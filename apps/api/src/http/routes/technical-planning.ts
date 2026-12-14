import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import { TechnicalPlanReviewSchema } from "@clarivo/contracts";
import {
  generateTechnicalPlan,
  latestTechnicalPlan,
  reviewTechnicalPlan,
} from "../../application/technical-planning.js";
import { projectMembership, requireRole } from "../../application/projects.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { AppError } from "../errors.js";
import { parseBody } from "../validation.js";

export function technicalPlanningRouter(dependencies: {
  prisma: PrismaClient;
  provider: import("../../integrations/ai/provider.js").AIProvider;
  model: string;
}): Router {
  const router = Router();
  router.use("/api/v1/projects", requireAuth());

  router.get("/api/v1/projects/:projectId/technical-plan", async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      response.json({ plan: await latestTechnicalPlan(dependencies.prisma, projectId) });
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/projects/:projectId/technical-plan", requireCsrf, async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      response
        .status(201)
        .json({ plan: await generateTechnicalPlan(dependencies, { projectId, actorId: request.user!.id }) });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    "/api/v1/projects/:projectId/technical-plan/:planId/review",
    requireCsrf,
    async (request, response, next) => {
      try {
        const projectId = param(request.params.projectId);
        const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
        requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
        const body = parseBody(TechnicalPlanReviewSchema, request.body);
        const key = request.header("idempotency-key");
        if (!key) throw new AppError("IDEMPOTENCY_KEY_REQUIRED", "An Idempotency-Key header is required.", 400);
        response.json({
          plan: await reviewTechnicalPlan(dependencies.prisma, {
            projectId,
            planId: param(request.params.planId),
            actorId: request.user!.id,
            decision: body.decision,
            ...(body.reason ? { reason: body.reason } : {}),
          }),
        });
      } catch (error) {
        next(error);
      }
    },
  );
  return router;
}

function param(value: string | string[] | undefined): string {
  if (!value || Array.isArray(value))
    throw new AppError("INVALID_PARAMETER", "The requested identifier is invalid.", 400);
  return value;
}
