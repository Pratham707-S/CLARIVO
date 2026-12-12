import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import {
  CreateScopeChangeRequestSchema,
  ReviewScopeChangeRequestSchema,
  ScopeChangeRequestViewSchema,
} from "@clarivo/contracts";
import {
  createScopeChangeRequest,
  listScopeChangeRequests,
  reviewScopeChangeRequest,
} from "../../application/scope-changes.js";
import { executeIdempotent } from "../../application/idempotency.js";
import { projectMembership, requireRole } from "../../application/projects.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { AppError } from "../errors.js";
import { parseBody } from "../validation.js";
import type { AIProvider } from "../../integrations/ai/provider.js";
import { analyzeScopeChangeImpact } from "../../application/scope-impact.js";

export function scopeChangesRouter(dependencies: { prisma: PrismaClient; provider: AIProvider }): Router {
  const router = Router();
  router.use("/api/v1/projects", requireAuth());

  router.get("/api/v1/projects/:projectId/scope-changes", async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      await projectMembership(dependencies.prisma, projectId, request.user!.id);
      response.json({
        requests: (await listScopeChangeRequests(dependencies.prisma, projectId)).map((item) =>
          ScopeChangeRequestViewSchema.parse(item),
        ),
      });
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/projects/:projectId/scope-changes", requireCsrf, async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      if (membership.role !== "CLIENT")
        throw new AppError("FORBIDDEN", "Only the project client can request a scope change.", 403);
      const key = request.header("idempotency-key");
      if (!key) throw new AppError("IDEMPOTENCY_KEY_REQUIRED", "An Idempotency-Key header is required.", 400);
      const body = parseBody(CreateScopeChangeRequestSchema, request.body);
      const created = await executeIdempotent(dependencies.prisma, `scope-change:${projectId}`, key, async () =>
        createScopeChangeRequest(dependencies.prisma, {
          projectId,
          clientId: request.user!.id,
          requestedChange: body.requestedChange,
          ...(body.explanation ? { explanation: body.explanation } : {}),
          ...(body.affectedRequirementId ? { affectedRequirementId: body.affectedRequirementId } : {}),
        }),
      );
      const impact = await analyzeScopeChangeImpact(dependencies.prisma, {
        projectId,
        requestId: created.id,
        provider: dependencies.provider,
      });
      const result = await dependencies.prisma.scopeChangeRequest.findFirstOrThrow({
        where: { id: created.id, projectId },
        include: {
          affectedRequirement: { select: { id: true, description: true, version: true } },
          sourceMessage: { select: { id: true, content: true, createdAt: true, channel: true } },
        },
      });
      response.status(201).json({ request: ScopeChangeRequestViewSchema.parse({ ...result, impact }) });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    "/api/v1/projects/:projectId/scope-changes/:requestId/review",
    requireCsrf,
    async (request, response, next) => {
      try {
        const projectId = param(request.params.projectId);
        requireRole((await projectMembership(dependencies.prisma, projectId, request.user!.id)).role, [
          "OWNER",
          "COLLABORATOR",
        ]);
        const body = parseBody(ReviewScopeChangeRequestSchema, request.body);
        const result = await reviewScopeChangeRequest(dependencies.prisma, {
          projectId,
          requestId: param(request.params.requestId),
          developerId: request.user!.id,
          decision: body.decision,
        });
        response.json(result);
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
