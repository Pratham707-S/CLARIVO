import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import {
  CompleteInterviewSchema,
  CreateInterviewSessionSchema,
  PauseInterviewSchema,
  SkipInterviewQuestionSchema,
  SubmitInterviewResponseSchema,
} from "@clarivo/contracts";
import {
  getInterviewSummary,
  getInterviewView,
  completeInterview,
  ensureNextQuestion,
  pauseInterview,
  requestHumanReview,
  resumeInterview,
  skipInterviewQuestion,
  submitInterviewResponse,
} from "../../application/interview.js";
import { executeIdempotent } from "../../application/idempotency.js";
import { projectMembership, requireRole } from "../../application/projects.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { AppError } from "../errors.js";
import { parseBody } from "../validation.js";
import type { AIProvider } from "../../integrations/ai/provider.js";

export function interviewRouter(dependencies: { prisma: PrismaClient; provider: AIProvider; model: string }): Router {
  const router = Router();
  router.use("/api/v1/projects", requireAuth());

  router.post("/api/v1/projects/:projectId/interviews", requireCsrf, async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR", "CLIENT"]);
      const key = requiredIdempotencyKey(request.header("idempotency-key"));
      const body = parseBody(CreateInterviewSessionSchema, request.body);
      const clientUserId = membership.role === "CLIENT" ? request.user!.id : body.clientUserId;
      if (clientUserId) {
        const clientMembership = await projectMembership(dependencies.prisma, projectId, clientUserId);
        if (clientMembership.role !== "CLIENT")
          throw new AppError("INVALID_INTERVIEW_CLIENT", "The assigned interview user must have the client role.", 422);
      }
      const result = await executeIdempotent(
        dependencies.prisma,
        `interview:create:${request.user!.id}:${projectId}`,
        key,
        async (transaction) => {
          const session = await transaction.interviewSession.create({
            data: { projectId, ...(clientUserId ? { clientUserId } : {}) },
          });
          await transaction.auditEvent.create({
            data: {
              projectId,
              actorId: request.user!.id,
              action: "INTERVIEW_SESSION_CREATED",
              metadata: { sessionId: session.id },
            },
          });
          return { sessionId: session.id };
        },
      );
      const sessionId = String(result.sessionId);
      await ensureNextQuestion(dependencies.prisma, sessionId);
      const session = await getInterviewView(dependencies.prisma, sessionId);
      response.status(201).json({ session });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/interviews/active", async (request, response, next) => {
    try {
      const projectId = param(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      const session = await dependencies.prisma.interviewSession.findFirst({
        where: {
          projectId,
          ...(membership.role === "CLIENT" ? { clientUserId: request.user!.id } : {}),
          status: { in: ["ACTIVE", "PAUSED", "NEEDS_HUMAN_REVIEW"] },
        },
        orderBy: { updatedAt: "desc" },
      });
      response.json({ session: session ? await getInterviewView(dependencies.prisma, session.id) : null });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/interviews/:sessionId", async (request, response, next) => {
    try {
      await authorizeSession(
        dependencies.prisma,
        param(request.params.projectId),
        param(request.params.sessionId),
        request.user!.id,
      );
      response.json({ session: await getInterviewView(dependencies.prisma, param(request.params.sessionId)) });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/interviews/:sessionId/history", async (request, response, next) => {
    try {
      await authorizeSession(
        dependencies.prisma,
        param(request.params.projectId),
        param(request.params.sessionId),
        request.user!.id,
      );
      response.json(await getInterviewSummary(dependencies.prisma, param(request.params.sessionId)));
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/interviews/:sessionId/question", async (request, response, next) => {
    try {
      await authorizeSession(
        dependencies.prisma,
        param(request.params.projectId),
        param(request.params.sessionId),
        request.user!.id,
      );
      const session = await getInterviewView(dependencies.prisma, param(request.params.sessionId));
      response.json({ question: session.currentQuestion, status: session.status, stateVersion: session.stateVersion });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    "/api/v1/projects/:projectId/interviews/:sessionId/responses",
    requireCsrf,
    async (request, response, next) => {
      try {
        const session = await authorizeSession(
          dependencies.prisma,
          param(request.params.projectId),
          param(request.params.sessionId),
          request.user!.id,
        );
        const body = parseBody(SubmitInterviewResponseSchema, request.body);
        const key = requiredIdempotencyKey(request.header("idempotency-key"));
        const result = await submitInterviewResponse(dependencies, {
          sessionId: session.id,
          userId: request.user!.id,
          content: body.content,
          expectedStateVersion: body.expectedStateVersion,
          ...(body.questionId ? { questionId: body.questionId } : {}),
          idempotencyKey: key,
        });
        response.status(201).json(result);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    "/api/v1/projects/:projectId/interviews/:sessionId/skip",
    requireCsrf,
    async (request, response, next) => {
      try {
        const session = await authorizeSession(
          dependencies.prisma,
          param(request.params.projectId),
          param(request.params.sessionId),
          request.user!.id,
        );
        const body = parseBody(SkipInterviewQuestionSchema, request.body);
        response.json(
          await skipInterviewQuestion(dependencies.prisma, {
            sessionId: session.id,
            userId: request.user!.id,
            expectedStateVersion: body.expectedStateVersion,
            reason: body.reason,
          }),
        );
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    "/api/v1/projects/:projectId/interviews/:sessionId/complete",
    requireCsrf,
    async (request, response, next) => {
      try {
        const session = await authorizeSession(
          dependencies.prisma,
          param(request.params.projectId),
          param(request.params.sessionId),
          request.user!.id,
        );
        const body = parseBody(CompleteInterviewSchema, request.body);
        response.json(
          await completeInterview(dependencies.prisma, {
            sessionId: session.id,
            userId: request.user!.id,
            expectedStateVersion: body.expectedStateVersion,
          }),
        );
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    "/api/v1/projects/:projectId/interviews/:sessionId/pause",
    requireCsrf,
    async (request, response, next) => {
      try {
        const session = await authorizeSession(
          dependencies.prisma,
          param(request.params.projectId),
          param(request.params.sessionId),
          request.user!.id,
        );
        const membership = await projectMembership(dependencies.prisma, session.projectId, request.user!.id);
        requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
        const body = parseBody(PauseInterviewSchema, request.body);
        response.json(
          await pauseInterview(dependencies.prisma, {
            sessionId: session.id,
            userId: request.user!.id,
            expectedStateVersion: body.expectedStateVersion,
            reason: body.reason,
          }),
        );
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    "/api/v1/projects/:projectId/interviews/:sessionId/resume",
    requireCsrf,
    async (request, response, next) => {
      try {
        const session = await authorizeSession(
          dependencies.prisma,
          param(request.params.projectId),
          param(request.params.sessionId),
          request.user!.id,
        );
        const membership = await projectMembership(dependencies.prisma, session.projectId, request.user!.id);
        requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
        const body = parseBody(PauseInterviewSchema.pick({ expectedStateVersion: true }), request.body);
        response.json(
          await resumeInterview(dependencies.prisma, {
            sessionId: session.id,
            userId: request.user!.id,
            expectedStateVersion: body.expectedStateVersion,
          }),
        );
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    "/api/v1/projects/:projectId/interviews/:sessionId/human-review",
    requireCsrf,
    async (request, response, next) => {
      try {
        const session = await authorizeSession(
          dependencies.prisma,
          param(request.params.projectId),
          param(request.params.sessionId),
          request.user!.id,
        );
        const membership = await projectMembership(dependencies.prisma, session.projectId, request.user!.id);
        requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
        const body = parseBody(PauseInterviewSchema, request.body);
        response.json(
          await requestHumanReview(dependencies.prisma, {
            sessionId: session.id,
            userId: request.user!.id,
            expectedStateVersion: body.expectedStateVersion,
            reason: body.reason,
          }),
        );
      } catch (error) {
        next(error);
      }
    },
  );

  router.get("/api/v1/projects/:projectId/interviews/:sessionId/summary", async (request, response, next) => {
    try {
      await authorizeSession(
        dependencies.prisma,
        param(request.params.projectId),
        param(request.params.sessionId),
        request.user!.id,
      );
      response.json(await getInterviewSummary(dependencies.prisma, param(request.params.sessionId)));
    } catch (error) {
      next(error);
    }
  });

  return router;
}

async function authorizeSession(prisma: PrismaClient, projectId: string, sessionId: string, userId: string) {
  const membership = await projectMembership(prisma, projectId, userId);
  const session = await prisma.interviewSession.findFirst({ where: { id: sessionId, projectId } });
  if (!session) throw new AppError("INTERVIEW_NOT_FOUND", "The requested interview could not be found.", 404);
  if (membership.role === "CLIENT" && session.clientUserId !== userId)
    throw new AppError("INTERVIEW_NOT_FOUND", "The requested interview could not be found.", 404);
  return session;
}

function param(value: string | string[] | undefined): string {
  if (!value || Array.isArray(value))
    throw new AppError("INVALID_PARAMETER", "The requested identifier is invalid.", 400);
  return value;
}

function requiredIdempotencyKey(value: string | undefined): string {
  if (!value) throw new AppError("IDEMPOTENCY_KEY_REQUIRED", "An Idempotency-Key header is required.", 400);
  return value;
}
