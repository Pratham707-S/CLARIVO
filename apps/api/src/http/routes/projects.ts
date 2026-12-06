import { Router } from "express";
import type { PrismaClient, ProjectRole } from "@prisma/client";
import { AddProjectMemberSchema, CreateProjectSchema, CreateSourceMessageSchema } from "@clarivo/contracts";
import { executeIdempotent } from "../../application/idempotency.js";
import { projectMembership, requireRole } from "../../application/projects.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { AppError } from "../errors.js";
import { parseBody } from "../validation.js";

type ClientActionSession = {
  id: string;
  status: string;
  stateVersion: number;
  questions: Array<{ id: string; question: string }>;
};

type ClientActionClarification = { id: string; question: string };

export function buildClientActions(
  clarifications: ClientActionClarification[],
  sessions: ClientActionSession[],
  agreement: { id: string; status: string; snapshotId: string } | null,
) {
  const latestSession = sessions[0] ?? null;
  const skippedQuestions = sessions.flatMap((session) =>
    session.questions.map((question) => ({ question, session })),
  );

  return [
    ...clarifications.map((item) => ({
      id: `clarification:${item.id}`,
      type: "ANSWER_CLARIFICATION",
      status: "OPEN",
      description: item.question,
      sourceId: item.id,
    })),
    ...(latestSession
      ? [
          ...(latestSession.status === "COMPLETED"
            ? []
            : [
                {
                  id: `interview:${latestSession.id}`,
                  type: "CONTINUE_INTERVIEW",
                  status: "OPEN",
                  description: "Continue the project discovery conversation.",
                  sourceId: latestSession.id,
                },
              ]),
          ...skippedQuestions.map(({ question, session }) => ({
            id: `skipped-question:${question.id}`,
            type: "REVISIT_SKIPPED_QUESTION",
            status: "OPEN",
            description: `You left this question open: ${question.question}`,
            sourceId: question.id,
            questionId: question.id,
            sessionId: session.id,
            expectedStateVersion: session.stateVersion,
          })),
        ]
      : []),
    ...(agreement && ["PENDING", "PARTIALLY_APPROVED"].includes(agreement.status)
      ? [
          {
            id: `agreement:${agreement.id}`,
            type: "REVIEW_BRIEF",
            status: "OPEN",
            description: "Review the shared project brief.",
            sourceId: agreement.snapshotId,
          },
        ]
      : []),
  ];
}

export function projectsRouter(dependencies: { prisma: PrismaClient }): Router {
  const router = Router();
  router.use("/api/v1/projects", requireAuth());

  router.post("/api/v1/projects", requireCsrf, async (request, response, next) => {
    try {
      const user = request.user!;
      const key = request.header("idempotency-key");
      if (!key) throw new AppError("IDEMPOTENCY_KEY_REQUIRED", "An Idempotency-Key header is required.", 400);
      const body = parseBody(CreateProjectSchema, request.body);
      const result = await executeIdempotent(
        dependencies.prisma,
        `project:create:${user.id}`,
        key,
        async (transaction) => {
          const hasDeveloperRole = await transaction.projectMember.findFirst({
            where: { userId: user.id, role: { in: ["OWNER", "COLLABORATOR"] } },
            select: { userId: true },
          });
          const connection = !hasDeveloperRole
            ? await transaction.developerClientConnection.findFirst({
                where: { clientId: user.id, status: "ACTIVE" },
                select: { developerId: true },
              })
            : null;
          const project = await transaction.project.create({
            data: {
              name: body.name,
              members: {
                create: connection
                  ? [
                      { userId: connection.developerId, role: "OWNER" },
                      { userId: user.id, role: "CLIENT" },
                    ]
                  : [{ userId: user.id, role: "OWNER" }],
              },
            },
          });
          await transaction.auditEvent.create({
            data: {
              projectId: project.id,
              actorId: user.id,
              action: "PROJECT_CREATED",
              metadata: { name: project.name, connectedDeveloperId: connection?.developerId ?? null },
            },
          });
          return { project: { id: project.id, name: project.name, role: connection ? "CLIENT" : "OWNER" } };
        },
      );
      response.status(201).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects", async (request, response, next) => {
    try {
      const projects = await dependencies.prisma.project.findMany({
        where: { members: { some: { userId: request.user!.id } } },
        orderBy: { createdAt: "desc" },
        include: { members: { where: { userId: request.user!.id }, select: { role: true } } },
      });
      response.json({
        projects: projects.map((project) => ({
          id: project.id,
          name: project.name,
          createdAt: project.createdAt,
          role: project.members[0]?.role,
        })),
      });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId", async (request, response, next) => {
    try {
      await projectMembership(dependencies.prisma, request.params.projectId, request.user!.id);
      const project = await dependencies.prisma.project.findUnique({
        where: { id: request.params.projectId },
        include: {
          members: { include: { user: { select: { id: true, email: true } } } },
          messages: { orderBy: { createdAt: "asc" } },
        },
      });
      if (!project) throw new AppError("PROJECT_NOT_FOUND", "The requested project could not be found.", 404);
      response.json({
        project: {
          id: project.id,
          name: project.name,
          createdAt: project.createdAt,
          members: project.members.map((member) => ({ user: member.user, role: member.role })),
          messages: project.messages,
        },
      });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/overview", async (request, response, next) => {
    try {
      const projectId = readParam(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR"]);
      const [project, requirements, interviews, blockers, brief, reportJob, activity] = await Promise.all([
        dependencies.prisma.project.findUnique({
          where: { id: projectId },
          select: { id: true, name: true, createdAt: true, updatedAt: true },
        }),
        dependencies.prisma.requirement.findMany({
          where: { projectId },
          select: { classification: true, approvalStatus: true },
        }),
        dependencies.prisma.interviewSession.findMany({
          where: { projectId },
          orderBy: { updatedAt: "desc" },
          take: 5,
          select: {
            id: true,
            status: true,
            stateVersion: true,
            updatedAt: true,
            turns: {
              orderBy: { createdAt: "desc" },
              take: 1,
              select: { sourceMessage: { select: { channel: true } } },
            },
          },
        }),
        dependencies.prisma.projectBlocker.findMany({
          where: { projectId, status: "OPEN" },
          select: { id: true, requirementId: true, kind: true, description: true },
        }),
        dependencies.prisma.briefDraft.findUnique({ where: { projectId } }),
        dependencies.prisma.reportJob.findFirst({
          where: { projectId },
          orderBy: { createdAt: "desc" },
          select: { id: true, status: true, attempts: true, errorCode: true, updatedAt: true },
        }),
        dependencies.prisma.auditEvent.findMany({ where: { projectId }, orderBy: { createdAt: "desc" }, take: 20 }),
      ]);
      response.json({
        project,
        requirementCounts: countClassifications(requirements),
        interviews: interviews.map(({ turns, ...interview }) => ({
          ...interview,
          channel: turns[0]?.sourceMessage?.channel ?? "website",
        })),
        blockers,
        brief,
        reportJob,
        activity,
      });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/client-view", async (request, response, next) => {
    try {
      const projectId = readParam(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      if (membership.role !== "CLIENT")
        throw new AppError("FORBIDDEN", "This view is available to the assigned client only.", 403);
      const [project, session, requirements, clarifications, brief, snapshot, agreement, activity] = await Promise.all([
        dependencies.prisma.project.findUnique({
          where: { id: projectId },
          select: { id: true, name: true, createdAt: true, updatedAt: true },
        }),
        dependencies.prisma.interviewSession.findFirst({
          where: { projectId, clientUserId: request.user!.id },
          orderBy: { updatedAt: "desc" },
          select: { id: true, status: true, stateVersion: true, updatedAt: true },
        }),
        dependencies.prisma.requirement.findMany({
          where: { projectId },
          include: { evidence: true },
          orderBy: { createdAt: "asc" },
        }),
        dependencies.prisma.clarification.findMany({
          where: { projectId, status: "OPEN" },
          orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
        }),
        dependencies.prisma.briefDraft.findUnique({ where: { projectId } }),
        dependencies.prisma.briefSnapshot.findFirst({ where: { projectId }, orderBy: { version: "desc" } }),
        dependencies.prisma.projectAgreement.findFirst({
          where: { projectId },
          orderBy: { createdAt: "desc" },
          include: { decisions: true },
        }),
        dependencies.prisma.auditEvent.findMany({
          where: {
            projectId,
            action: {
              in: [
                "INTERVIEW_SESSION_CREATED",
                "SOURCE_MESSAGE_CREATED",
                "REQUIREMENT_REVISED",
                "BRIEF_SNAPSHOT_CREATED",
                "AGREEMENT_CLIENT_APPROVED",
                "AGREEMENT_CLIENT_REJECTED",
                "INTERVIEW_COMPLETED",
              ],
            },
          },
          orderBy: { createdAt: "desc" },
          take: 20,
        }),
      ]);
      response.json({
        project,
        session,
        requirements,
        clarifications,
        brief,
        latestSharedSnapshot: snapshot,
        agreement,
        activity,
      });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects/:projectId/actions", async (request, response, next) => {
    try {
      const projectId = readParam(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
      if (membership.role !== "CLIENT")
        throw new AppError("FORBIDDEN", "This view is available to the assigned client only.", 403);
      const clientMemberCount = await dependencies.prisma.projectMember.count({
        where: { projectId, role: "CLIENT" },
      });
      const sessionClientFilter =
        clientMemberCount === 1
          ? { OR: [{ clientUserId: request.user!.id }, { clientUserId: null }] }
          : { clientUserId: request.user!.id };
      const [clarifications, sessions, agreement] = await Promise.all([
        dependencies.prisma.clarification.findMany({
          where: { projectId, status: "OPEN" },
          orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
        }),
        dependencies.prisma.interviewSession.findMany({
          where: {
            projectId,
            ...sessionClientFilter,
            status: { in: ["ACTIVE", "PAUSED", "NEEDS_HUMAN_REVIEW", "COMPLETED"] },
          },
          orderBy: { updatedAt: "desc" },
          include: {
            questions: {
              where: { status: "SKIPPED" },
              orderBy: { sequence: "desc" },
              take: 10,
              select: { id: true, question: true },
            },
          },
        }),
        dependencies.prisma.projectAgreement.findFirst({
          where: { projectId },
          orderBy: { createdAt: "desc" },
          select: { id: true, status: true, snapshotId: true },
        }),
      ]);
      response.json({ actions: buildClientActions(clarifications, sessions, agreement) });
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/projects/:projectId/messages", requireCsrf, async (request, response, next) => {
    try {
      const user = request.user!;
      const projectId = readParam(request.params.projectId);
      const key = request.header("idempotency-key");
      if (!key) throw new AppError("IDEMPOTENCY_KEY_REQUIRED", "An Idempotency-Key header is required.", 400);
      const membership = await projectMembership(dependencies.prisma, projectId, user.id);
      requireRole(membership.role, ["OWNER", "COLLABORATOR", "CLIENT"]);
      const body = parseBody(CreateSourceMessageSchema, request.body);
      const result = await executeIdempotent(
        dependencies.prisma,
        `message:create:${user.id}:${projectId}`,
        key,
        async (transaction) => {
          const message = await transaction.sourceMessage.create({
            data: { projectId, content: body.content, channel: body.channel },
          });
          await transaction.auditEvent.create({
            data: {
              projectId,
              actorId: user.id,
              action: "SOURCE_MESSAGE_CREATED",
              metadata: { messageId: message.id, channel: message.channel },
            },
          });
          return { message };
        },
      );
      response.status(201).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/projects/:projectId/members", requireCsrf, async (request, response, next) => {
    try {
      const user = request.user!;
      const projectId = readParam(request.params.projectId);
      const membership = await projectMembership(dependencies.prisma, projectId, user.id);
      requireRole(membership.role, ["OWNER"]);
      const key = request.header("idempotency-key");
      if (!key) throw new AppError("IDEMPOTENCY_KEY_REQUIRED", "An Idempotency-Key header is required.", 400);
      const body = parseBody(AddProjectMemberSchema, request.body);
      const result = await executeIdempotent(
        dependencies.prisma,
        `member:add:${projectId}`,
        key,
        async (transaction) => {
          const invited = await transaction.user.findUnique({ where: { email: body.email.trim().toLowerCase() } });
          if (!invited) throw new AppError("USER_NOT_FOUND", "The invited user does not exist.", 404);
          try {
            const added = await transaction.projectMember.create({
              data: { projectId, userId: invited.id, role: body.role as ProjectRole },
            });
            await transaction.auditEvent.create({
              data: {
                projectId,
                actorId: user.id,
                action: "PROJECT_MEMBER_ADDED",
                metadata: { userId: invited.id, role: added.role },
              },
            });
            return { member: { user: { id: invited.id, email: invited.email }, role: added.role } };
          } catch (error) {
            if (isUniqueConstraint(error))
              throw new AppError("MEMBER_ALREADY_EXISTS", "That user is already a project member.", 409);
            throw error;
          }
        },
      );
      response.status(201).json(result);
    } catch (error) {
      next(error);
    }
  });

  return router;
}

function countClassifications(requirements: Array<{ classification: string }>) {
  return requirements.reduce<Record<string, number>>((counts, requirement) => {
    counts[requirement.classification] = (counts[requirement.classification] ?? 0) + 1;
    return counts;
  }, {});
}

function readParam(value: string | string[] | undefined): string {
  if (!value || Array.isArray(value))
    throw new AppError("INVALID_PROJECT_ID", "The project identifier is invalid.", 400);
  return value;
}

function isUniqueConstraint(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
