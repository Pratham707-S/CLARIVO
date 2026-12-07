import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import { TelegramLinkTokenSchema } from "@clarivo/contracts";
import type { Env } from "../../config/env.js";
import {
  claimTelegramUpdate,
  createTelegramClient,
  createTelegramLinkToken,
  executeClaimedTelegramUpdate,
  getTelegramBotStatus,
  listTelegramConnections,
  revokeTelegramConnection,
} from "../../integrations/telegram.js";
import { createInterviewSession, getInterviewView } from "../../application/interview.js";
import { executeIdempotent } from "../../application/idempotency.js";
import type { AIProvider } from "../../integrations/ai/provider.js";
import { projectMembership, requireRole } from "../../application/projects.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { AppError } from "../errors.js";
import { parseBody } from "../validation.js";

export function telegramRouter(dependencies: { prisma: PrismaClient; env: Env; provider: AIProvider }): Router {
  const router = Router();
  const bot = createTelegramClient(dependencies.env);

  router.get("/api/v1/telegram/status", requireAuth(), async (_request, response, next) => {
    try {
      response.json(await getTelegramBotStatus(dependencies.env));
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/telegram/webhook", async (request, response, next) => {
    try {
      if (!bot || !dependencies.env.TELEGRAM_WEBHOOK_SECRET)
        throw new AppError("TELEGRAM_NOT_CONFIGURED", "Telegram integration is not configured.", 503);
      if (dependencies.env.TELEGRAM_MODE === "polling")
        throw new AppError("TELEGRAM_MODE_CONFLICT", "Telegram webhook mode is disabled while polling is active.", 409);
      if (request.header("x-telegram-bot-api-secret-token") !== dependencies.env.TELEGRAM_WEBHOOK_SECRET)
        throw new AppError("TELEGRAM_WEBHOOK_UNAUTHORIZED", "The Telegram webhook secret is invalid.", 401);
      const claimed = await claimTelegramUpdate(dependencies.prisma, request.body);
      if (claimed.duplicate) {
        response.json({ ok: true, duplicate: true });
        return;
      }
      response.json({ ok: true, duplicate: false, accepted: true });
      void executeClaimedTelegramUpdate(
        dependencies.prisma,
        bot,
        dependencies.provider,
        claimed.update,
        dependencies.env.GEMINI_MODEL,
      ).catch((error) => {
        console.error("[telegram-webhook] Async update processing failed:", error);
      });
    } catch (error) {
      next(error);
    }
  });

  router.use("/api/v1/projects", requireAuth());
  router.post("/api/v1/projects/:projectId/telegram/link-tokens", requireCsrf, async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      const body = parseBody(TelegramLinkTokenSchema, request.body);
      const result = await createTelegramLinkToken(dependencies.prisma, {
        projectId,
        actorId: request.user!.id,
        clientUserId: body.clientUserId,
      });
      response.status(201).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/projects/:projectId/telegram/client-link", requireCsrf, async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      const clientUserId = request.user!.id;
      const membership = await projectMembership(dependencies.prisma, projectId, clientUserId);
      requireRole(membership.role, ["CLIENT"]);
      const key = requiredIdempotencyKey(request.header("idempotency-key"));
      let session = await dependencies.prisma.interviewSession.findFirst({
        where: { projectId, clientUserId, status: { in: ["ACTIVE", "PAUSED", "NEEDS_HUMAN_REVIEW"] } },
        orderBy: { updatedAt: "desc" },
      });
      if (!session) {
        const created = await createInterviewSession(dependencies.prisma, {
          projectId,
          userId: clientUserId,
          role: "CLIENT",
        });
        session = created;
      }
      const result = await executeIdempotent(
        dependencies.prisma,
        `telegram:client-link:${clientUserId}:${projectId}`,
        key,
        async () => {
          const telegram = await createTelegramLinkToken(dependencies.prisma, {
            projectId,
            actorId: clientUserId,
            clientUserId,
          });
          return { telegram };
        },
      );
      response.status(201).json({
        project: { id: projectId },
        session: await getInterviewView(dependencies.prisma, session.id),
        telegram: result.telegram,
      });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/telegram/connections", async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      response.json({ connections: await listTelegramConnections(dependencies.prisma, projectId) });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    "/api/v1/projects/:projectId/telegram/connections/:connectionId/revoke",
    requireCsrf,
    async (request, response, next) => {
      try {
        const projectId = param(request.params.projectId);
        const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
        requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
        const connection = await revokeTelegramConnection(dependencies.prisma, {
          projectId,
          connectionId: param(request.params.connectionId),
          actorId: request.user!.id,
        });
        response.json({ connection });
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

function requiredIdempotencyKey(value: string | undefined): string {
  if (!value || value.length > 200)
    throw new AppError("IDEMPOTENCY_KEY_REQUIRED", "A valid Idempotency-Key is required.", 400);
  return value;
}
