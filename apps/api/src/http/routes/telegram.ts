import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import { TelegramLinkTokenSchema } from "@clarivo/contracts";
import type { Env } from "../../config/env.js";
import {
  createTelegramClient,
  createTelegramLinkToken,
  getTelegramBotStatus,
  listTelegramConnections,
  processTelegramUpdate,
  revokeTelegramConnection,
} from "../../integrations/telegram.js";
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
      const result = await processTelegramUpdate(dependencies.prisma, bot, dependencies.provider, request.body);
      response.json({ ok: true, duplicate: result.duplicate });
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
