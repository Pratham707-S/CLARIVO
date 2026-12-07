import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import {
  ClarificationUpdateSchema,
  DependencyCreateSchema,
  RequirementRevisionSchema,
  RequirementReviewSchema,
} from "@clarivo/contracts";
import {
  detectConflicts,
  createDependency,
  recomputeBlockers,
  reviewDependency,
  reviseRequirement,
  reviewRequirement,
  updateClarification,
} from "../../application/egrr.js";
import { projectMembership, requireRole } from "../../application/projects.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { AppError } from "../errors.js";
import type { AIProvider } from "../../integrations/ai/provider.js";
import { parseBody } from "../validation.js";

export function egrrRouter(dependencies: { prisma: PrismaClient; provider?: AIProvider; model?: string }): Router {
  const router = Router();
  router.use("/api/v1/projects", requireAuth());

  router.get("/api/v1/projects/:projectId/requirements/:requirementId/history", async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      const requirement = await dependencies.prisma.requirement.findFirst({
        where: { id: param(request.params.requirementId), projectId },
        include: { versions: { orderBy: { version: "asc" } } },
      });
      if (!requirement)
        throw new AppError("REQUIREMENT_NOT_FOUND", "The requested requirement could not be found.", 404);
      response.json({
        requirementId: requirement.id,
        currentVersion: requirement.version,
        versions: requirement.versions,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    "/api/v1/projects/:projectId/requirements/:requirementId/revisions",
    requireCsrf,
    async (request, response, next) => {
      try {
        const projectId = param(request.params.projectId);
        const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
        requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
        const revision = parseBody(RequirementRevisionSchema, request.body);
        const result = await reviseRequirement(dependencies.prisma, {
          projectId,
          requirementId: param(request.params.requirementId),
          userId: request.user!.id,
          revision,
        });
        response.status(201).json(result);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    "/api/v1/projects/:projectId/requirements/:requirementId/approve",
    requireCsrf,
    async (request, response, next) => {
      try {
        const projectId = param(request.params.projectId);
        const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
        requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
        requireIdempotencyKey(request.header("idempotency-key"));
        const body = parseBody(RequirementReviewSchema, request.body);
        const result = await reviewRequirement(dependencies.prisma, {
          projectId,
          requirementId: param(request.params.requirementId),
          userId: request.user!.id,
          expectedVersion: body.expectedVersion,
          decision: "APPROVED",
          ...(body.reason ? { reason: body.reason } : {}),
        });
        response.json(result);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    "/api/v1/projects/:projectId/requirements/:requirementId/reject",
    requireCsrf,
    async (request, response, next) => {
      try {
        const projectId = param(request.params.projectId);
        const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
        requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
        requireIdempotencyKey(request.header("idempotency-key"));
        const body = parseBody(RequirementReviewSchema, request.body);
        const result = await reviewRequirement(dependencies.prisma, {
          projectId,
          requirementId: param(request.params.requirementId),
          userId: request.user!.id,
          expectedVersion: body.expectedVersion,
          decision: "REJECTED",
          ...(body.reason ? { reason: body.reason } : {}),
        });
        response.json(result);
      } catch (error) {
        next(error);
      }
    },
  );

  router.patch(
    "/api/v1/projects/:projectId/clarifications/:clarificationId",
    requireCsrf,
    async (request, response, next) => {
      try {
        const projectId = param(request.params.projectId);
        await projectMembership(dependencies.prisma, projectId, request.user!.id);
        const body = parseBody(ClarificationUpdateSchema, request.body);
        const clarification = await updateClarification(dependencies.prisma, {
          projectId,
          clarificationId: param(request.params.clarificationId),
          userId: request.user!.id,
          status: body.status,
          ...(body.answer ? { answer: body.answer } : {}),
          ...(body.sourceMessageId ? { sourceMessageId: body.sourceMessageId } : {}),
          ...(dependencies.provider ? { provider: dependencies.provider } : {}),
          ...(dependencies.model ? { model: dependencies.model } : {}),
        });
        response.json({ clarification });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post("/api/v1/projects/:projectId/conflicts/detect", requireCsrf, async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      response
        .status(201)
        .json({ conflicts: await detectConflicts(dependencies.prisma, { projectId, userId: request.user!.id }) });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/conflicts", async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      response.json({
        conflicts: await dependencies.prisma.requirementConflict.findMany({
          where: { projectId },
          orderBy: { createdAt: "asc" },
        }),
      });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    "/api/v1/projects/:projectId/requirements/:requirementId/dependencies",
    requireCsrf,
    async (request, response, next) => {
      try {
        const projectId = param(request.params.projectId);
        const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
        requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
        const body = parseBody(DependencyCreateSchema, request.body);
        response.status(201).json({
          dependency: await createDependency(dependencies.prisma, {
            projectId,
            fromRequirementId: param(request.params.requirementId),
            ...(body.toRequirementId ? { toRequirementId: body.toRequirementId } : {}),
            description: body.description,
            status: body.status,
            userId: request.user!.id,
          }),
        });
      } catch (error) {
        next(error);
      }
    },
  );

  router.get("/api/v1/projects/:projectId/dependencies", async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      response.json({
        dependencies: await dependencies.prisma.requirementDependency.findMany({
          where: { projectId },
          orderBy: { createdAt: "asc" },
        }),
      });
    } catch (error) {
      next(error);
    }
  });

  router.patch(
    "/api/v1/projects/:projectId/dependencies/:dependencyId",
    requireCsrf,
    async (request, response, next) => {
      try {
        const projectId = param(request.params.projectId);
        const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
        requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
        const body = parseBody(z.object({ status: z.enum(["VALIDATED", "REJECTED"]) }), request.body);
        response.json({
          dependency: await reviewDependency(dependencies.prisma, {
            projectId,
            dependencyId: param(request.params.dependencyId),
            status: body.status,
            userId: request.user!.id,
          }),
        });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post("/api/v1/projects/:projectId/blockers/recompute", requireCsrf, async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      response.json({
        blockers: await recomputeBlockers(dependencies.prisma, { projectId, userId: request.user!.id }),
      });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/blockers", async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      response.json({
        blockers: await dependencies.prisma.projectBlocker.findMany({
          where: { projectId, status: "OPEN" },
          orderBy: { createdAt: "asc" },
        }),
      });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/activity", async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      response.json({
        activity: await dependencies.prisma.auditEvent.findMany({
          where: { projectId },
          orderBy: { createdAt: "asc" },
        }),
      });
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
function requireIdempotencyKey(value: string | undefined): void {
  if (!value) throw new AppError("IDEMPOTENCY_KEY_REQUIRED", "An Idempotency-Key header is required.", 400);
}
