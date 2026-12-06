import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import { AnalystMessageRequestSchema } from "@clarivo/contracts";
import { askAnalyst, getAnalystConversation } from "../../application/analyst.js";
import type { AIProvider } from "../../integrations/ai/provider.js";
import { projectMembership, requireRole } from "../../application/projects.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { AppError } from "../errors.js";
import { parseBody } from "../validation.js";

export function analystRouter(dependencies: { prisma: PrismaClient; provider: AIProvider; model: string }): Router {
  const router = Router();
  router.use("/api/v1/projects", requireAuth());
  router.get("/api/v1/projects/:projectId/analyst", async (request, response, next) => {
    try {
      const projectId = readParam(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      response.json({
        conversation: await getAnalystConversation(
          dependencies.prisma,
          projectId,
          request.user!.id,
          typeof request.query.conversationId === "string" ? request.query.conversationId : undefined,
        ),
      });
    } catch (error) {
      next(error);
    }
  });
  router.post("/api/v1/projects/:projectId/analyst/messages", requireCsrf, async (request, response, next) => {
    try {
      const projectId = readParam(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      const key = request.header("idempotency-key");
      if (!key) throw new AppError("IDEMPOTENCY_KEY_REQUIRED", "An Idempotency-Key header is required.", 400);
      const body = parseBody(AnalystMessageRequestSchema, request.body);
      response
        .status(201)
        .json(
          await askAnalyst(dependencies, {
            projectId,
            userId: request.user!.id,
            message: body.message,
            idempotencyKey: key,
            ...(body.conversationId ? { conversationId: body.conversationId } : {}),
          }),
        );
    } catch (error) {
      next(error);
    }
  });
  return router;
}

function readParam(value: string | string[] | undefined): string {
  if (!value || Array.isArray(value))
    throw new AppError("INVALID_PARAMETER", "The requested identifier is invalid.", 400);
  return value;
}
