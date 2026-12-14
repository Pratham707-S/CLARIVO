import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import {
  CompleteInterviewSchema,
  CreateIntakeLinkSchema,
  PublicIntakeMessageSchema,
  PublicIntakeStartSchema,
  SkipInterviewQuestionSchema,
} from "@clarivo/contracts";
import {
  answerPublicIntakeClarification,
  claimPublicIntakeSession,
  createIntakeLink,
  createPublicIntakeTelegramLinkFromSession,
  createPublicIntakeTelegramLinkFromToken,
  completePublicIntake,
  findSession,
  getPublicIntakeClientView,
  getPublicIntakeSession,
  inspectIntakeLink,
  revokeIntakeLink,
  startPublicIntake,
  skipPublicIntakeQuestion,
  submitPublicIntakeMessage,
} from "../../application/intake.js";
import { getSnapshot, pdfExport } from "../../application/agreement.js";
import type { Env } from "../../config/env.js";
import { getTelegramBotStatus } from "../../integrations/telegram.js";
import { projectMembership, requireRole } from "../../application/projects.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { AppError } from "../errors.js";
import { parseBody } from "../validation.js";
import type { AIProvider } from "../../integrations/ai/provider.js";
import {
  clearTokenExchangeCookie,
  readTokenExchangeCookie,
  requireTokenExchangeId,
  setTokenExchangeCookie,
} from "../token-exchange.js";

const INTAKE_EXCHANGE_PREFIX = "clarivo_intake_exchange_";
const INTAKE_EXCHANGE_PATH = "/api/v1/public/intake";

export function intakeRouter(dependencies: {
  prisma: PrismaClient;
  provider: AIProvider;
  model: string;
  secureCookies: boolean;
  env?: Pick<Env, "TELEGRAM_BOT_TOKEN" | "TELEGRAM_MODE" | "TELEGRAM_WEBHOOK_URL" | "TELEGRAM_API_TIMEOUT_MS">;
}): Router {
  const router = Router();
  router.use((_request, response, next) => {
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("Cache-Control", "no-store, max-age=0");
    next();
  });

  router.post(
    "/api/v1/projects/:projectId/intake-links",
    requireAuth(),
    requireCsrf,
    async (request, response, next) => {
      try {
        const projectId = param(request.params.projectId);
        const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
        requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
        const body = parseBody(CreateIntakeLinkSchema, request.body);
        const link = await createIntakeLink(dependencies.prisma, {
          ownerUserId: request.user!.id,
          projectId,
          expiresInHours: body.expiresInHours,
        });
        response.status(201).json(link);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post("/api/v1/intake-links", requireAuth(), requireCsrf, async (request, response, next) => {
    try {
      const body = parseBody(CreateIntakeLinkSchema, request.body);
      if (body.projectId) {
        const membership = await projectMembership(dependencies.prisma, body.projectId, request.user!.id);
        requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      }
      response.status(201).json(
        await createIntakeLink(dependencies.prisma, {
          ownerUserId: request.user!.id,
          ...(body.projectId ? { projectId: body.projectId } : {}),
          expiresInHours: body.expiresInHours,
        }),
      );
    } catch (error) {
      next(error);
    }
  });

  router.post(
    "/api/v1/projects/:projectId/intake-links/:linkId/revoke",
    requireAuth(),
    requireCsrf,
    async (request, response, next) => {
      try {
        const projectId = param(request.params.projectId);
        const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
        requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
        const link = await revokeIntakeLink(dependencies.prisma, {
          ownerUserId: request.user!.id,
          linkId: param(request.params.linkId),
        });
        if (link.projectId !== projectId)
          throw new AppError("INTAKE_LINK_NOT_FOUND", "The intake link was not found.", 404);
        response.json({ revoked: true });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post("/api/v1/public/intake/exchange", async (request, response, next) => {
    try {
      const exchange = parseBody(
        z.object({ token: z.string().min(1).max(512), exchangeId: z.string().uuid() }),
        request.body,
      );
      const link = await inspectIntakeLink(dependencies.prisma, exchange.token);
      setTokenExchangeCookie(response, {
        prefix: INTAKE_EXCHANGE_PREFIX,
        exchangeId: exchange.exchangeId,
        token: exchange.token,
        ...(link.expiresAt ? { expiresAt: link.expiresAt } : {}),
        path: INTAKE_EXCHANGE_PATH,
        secure: dependencies.secureCookies,
      });
      response.json({ exchangeId: exchange.exchangeId, expiresAt: link.expiresAt });
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/public/intake/start", async (request, response, next) => {
    try {
      const body = parseBody(PublicIntakeStartSchema.extend({ exchangeId: z.string().uuid() }), request.body);
      const exchangeId = requireTokenExchangeId(request.header("x-clarivo-intake-link-exchange") ?? body.exchangeId);
      const token = readTokenExchangeCookie(request, { prefix: INTAKE_EXCHANGE_PREFIX, exchangeId });
      const key = requiredKey(request.header("idempotency-key"));
      const result = await startPublicIntake(dependencies.prisma, {
        token,
        projectName: body.projectName,
        titleMode: body.titleMode,
        content: body.content,
        idempotencyKey: key,
        provider: dependencies.provider,
        model: dependencies.model,
      });
      clearTokenExchangeCookie(response, {
        prefix: INTAKE_EXCHANGE_PREFIX,
        exchangeId,
        path: INTAKE_EXCHANGE_PATH,
        secure: dependencies.secureCookies,
      });
      response.status(201).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/public/intake/sessions/:sessionId", async (request, response, next) => {
    try {
      response.json(
        await getPublicIntakeSession(dependencies.prisma, {
          sessionId: param(request.params.sessionId),
          sessionToken: sessionToken(request),
        }),
      );
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/public/intake/sessions/:sessionId/client-view", async (request, response, next) => {
    try {
      response.json(
        await getPublicIntakeClientView(dependencies.prisma, {
          sessionId: param(request.params.sessionId),
          sessionToken: sessionToken(request),
        }),
      );
    } catch (error) {
      next(error);
    }
  });

  router.post(
    "/api/v1/public/intake/sessions/:sessionId/clarifications/:clarificationId",
    async (request, response, next) => {
      try {
        const body = parseBody(z.object({ answer: z.string().min(1).max(2000) }), request.body);
        response.json(
          await answerPublicIntakeClarification(dependencies.prisma, {
            sessionId: param(request.params.sessionId),
            sessionToken: sessionToken(request),
            clarificationId: param(request.params.clarificationId),
            answer: body.answer,
            provider: dependencies.provider,
            model: dependencies.model,
          }),
        );
      } catch (error) {
        next(error);
      }
    },
  );

  router.post("/api/v1/public/intake/sessions/:sessionId/messages", async (request, response, next) => {
    try {
      const body = parseBody(PublicIntakeMessageSchema, request.body);
      response.status(201).json(
        await submitPublicIntakeMessage(dependencies.prisma, {
          sessionId: param(request.params.sessionId),
          sessionToken: sessionToken(request),
          content: body.content,
          expectedStateVersion: body.expectedStateVersion,
          ...(body.questionId ? { questionId: body.questionId } : {}),
          idempotencyKey: requiredKey(request.header("idempotency-key")),
          provider: dependencies.provider,
          model: dependencies.model,
        }),
      );
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/public/intake/sessions/:sessionId/skip", async (request, response, next) => {
    try {
      const body = parseBody(SkipInterviewQuestionSchema, request.body);
      response.json(
        await skipPublicIntakeQuestion(dependencies.prisma, {
          sessionId: param(request.params.sessionId),
          sessionToken: sessionToken(request),
          expectedStateVersion: body.expectedStateVersion,
          reason: body.reason,
        }),
      );
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/public/intake/sessions/:sessionId/complete", async (request, response, next) => {
    try {
      const body = parseBody(CompleteInterviewSchema, request.body);
      response.json(
        await completePublicIntake(dependencies.prisma, {
          sessionId: param(request.params.sessionId),
          sessionToken: sessionToken(request),
          expectedStateVersion: body.expectedStateVersion,
        }),
      );
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/public/intake/telegram-link", async (request, response, next) => {
    try {
      const exchangeId = requireTokenExchangeId(request.header("x-clarivo-intake-link-exchange"));
      const token = readTokenExchangeCookie(request, { prefix: INTAKE_EXCHANGE_PREFIX, exchangeId });
      const key = requiredKey(request.header("idempotency-key"));
      const body = parseBody(
        z.object({ projectName: z.string().min(1).max(120).optional() }).default({}),
        request.body ?? {},
      );
      const result = await createPublicIntakeTelegramLinkFromToken(dependencies.prisma, {
        token,
        ...(body.projectName ? { projectName: body.projectName } : {}),
        idempotencyKey: key,
      });
      const botUsername = await resolveTelegramUsername(dependencies.env);
      response.status(201).json({
        ...result,
        telegram: {
          ...result.telegram,
          botUsername,
          deepLink: `https://t.me/${encodeURIComponent(botUsername)}?start=${encodeURIComponent(result.telegram.token)}`,
        },
      });
      clearTokenExchangeCookie(response, {
        prefix: INTAKE_EXCHANGE_PREFIX,
        exchangeId,
        path: INTAKE_EXCHANGE_PATH,
        secure: dependencies.secureCookies,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/public/intake/sessions/:sessionId/telegram-link", async (request, response, next) => {
    try {
      const result = await createPublicIntakeTelegramLinkFromSession(dependencies.prisma, {
        sessionId: param(request.params.sessionId),
        sessionToken: sessionToken(request),
      });
      const botUsername = await resolveTelegramUsername(dependencies.env);
      response.status(201).json({
        ...result,
        telegram: {
          ...result.telegram,
          botUsername,
          deepLink: `https://t.me/${encodeURIComponent(botUsername)}?start=${encodeURIComponent(result.telegram.token)}`,
        },
      });
    } catch (error) {
      next(error);
    }
  });

  router.get(
    "/api/v1/public/intake/sessions/:sessionId/brief-snapshots/:snapshotId/export",
    async (request, response, next) => {
      try {
        const access = await findSession(dependencies.prisma, param(request.params.sessionId), sessionToken(request));
        const snapshot = await getSnapshot(dependencies.prisma, access.projectId, param(request.params.snapshotId));
        const project = await dependencies.prisma.project.findUnique({
          where: { id: access.projectId },
          select: { name: true },
        });
        const pdfBytes = pdfExport(snapshot, project?.name ?? "CLARIVO Project");
        const slug = (project?.name ?? "clarivo-project").toLowerCase().replace(/[^a-z0-9]+/g, "-");
        response.setHeader("Content-Type", "application/pdf");
        response.setHeader("Content-Disposition", `attachment; filename="${slug}-brief-v${snapshot.version}.pdf"`);
        response.send(Buffer.from(pdfBytes));
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    "/api/v1/public/intake/sessions/:sessionId/claim",
    requireAuth(),
    requireCsrf,
    async (request, response, next) => {
      try {
        const body = parseBody(
          z.object({ redirectTo: z.string().max(500).optional() }).default({}),
          request.body ?? {},
        );
        response.json(
          await claimPublicIntakeSession(dependencies.prisma, {
            sessionId: param(request.params.sessionId),
            sessionToken: sessionToken(request),
            userId: request.user!.id,
            ...(body.redirectTo ? { redirectTo: body.redirectTo } : {}),
          }),
        );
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

function requiredKey(value: string | undefined): string {
  if (!value || value.length > 200)
    throw new AppError("IDEMPOTENCY_KEY_REQUIRED", "A valid Idempotency-Key is required.", 400);
  return value;
}

function sessionToken(request: { header(name: string): string | undefined }): string {
  const token = request.header("x-clarivo-intake-session");
  if (!token) throw new AppError("INTAKE_SESSION_TOKEN_REQUIRED", "An intake session token is required.", 401);
  return token;
}

async function resolveTelegramUsername(
  env?: Pick<Env, "TELEGRAM_BOT_TOKEN" | "TELEGRAM_MODE" | "TELEGRAM_WEBHOOK_URL" | "TELEGRAM_API_TIMEOUT_MS">,
): Promise<string> {
  if (!env?.TELEGRAM_BOT_TOKEN) return "GetClarivoBot";
  try {
    const status = await getTelegramBotStatus(env);
    return status.bot?.username ?? "GetClarivoBot";
  } catch {
    return "GetClarivoBot";
  }
}
