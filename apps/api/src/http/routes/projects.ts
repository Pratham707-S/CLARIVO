import { Router } from "express";
import type { PrismaClient, ProjectRole } from "@prisma/client";
import {
  AddProjectMemberSchema,
  CreateClientProjectSchema,
  CreateProjectSchema,
  CreateSourceMessageSchema,
} from "@clarivo/contracts";
import { executeIdempotent } from "../../application/idempotency.js";
import { extractDemoSandboxTag, isDemoEmail } from "../../application/demo.js";
import { projectMembership, requireRole } from "../../application/projects.js";
import { getProjectClientView } from "../../application/client-view.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { AppError } from "../errors.js";
import { parseBody } from "../validation.js";
import { DirectProjectMessageSchema } from "@clarivo/contracts";
import { listDirectMessages, sendDirectMessage } from "../../application/client-collaboration.js";
import { titleFromClientEvidence } from "../../application/project-title.js";
import type { AIProvider } from "../../integrations/ai/provider.js";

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
  const skippedQuestions = sessions.flatMap((session) => session.questions.map((question) => ({ question, session })));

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

export function projectsRouter(dependencies: { prisma: PrismaClient; provider?: AIProvider }): Router {
  const router = Router();
  router.use("/api/v1/projects", requireAuth());

  router.post("/api/v1/client/projects", requireAuth(), requireCsrf, async (request, response, next) => {
    try {
      const user = request.user!;
      if (user.role !== "CLIENT")
        throw new AppError("CLIENT_ROLE_REQUIRED", "Only a Client account can create a private project.", 403);
      const key = request.header("idempotency-key");
      if (!key) throw new AppError("IDEMPOTENCY_KEY_REQUIRED", "An Idempotency-Key header is required.", 400);
      const body = parseBody(CreateClientProjectSchema, request.body);
      const existingRequest = await dependencies.prisma.idempotencyRecord.findUnique({
        where: { scope_key: { scope: `client-project:create:${user.id}`, key } },
        select: { key: true },
      });
      const projectName =
        body.titleMode === "AUTO" && body.initialIdea && !existingRequest && dependencies.provider
          ? await titleFromClientEvidence(dependencies.provider, body.initialIdea)
          : body.name;
      const result = await executeIdempotent(
        dependencies.prisma,
        `client-project:create:${user.id}`,
        key,
        async (transaction) => {
          const sandboxTag = isDemoEmail(user.email) ? extractDemoSandboxTag(user.email) : null;
          const pairedDeveloper = sandboxTag
            ? await transaction.user.findUnique({
                where: { email: `judge-dev-${sandboxTag}@demo.clarivo.invalid` },
                select: { id: true },
              })
            : null;
          const project = await transaction.project.create({
            data: {
              name: projectName,
              origin: "CLIENT",
              clientOwnerId: user.id,
              members: {
                create: [
                  { userId: user.id, role: "CLIENT" },
                  ...(pairedDeveloper ? [{ userId: pairedDeveloper.id, role: "COLLABORATOR" as const }] : []),
                ],
              },
            },
          });
          await transaction.auditEvent.create({
            data: {
              projectId: project.id,
              actorId: user.id,
              action: "CLIENT_PROJECT_CREATED",
              metadata: { origin: "CLIENT" },
            },
          });
          return { project: { id: project.id, name: project.name, role: "CLIENT" as const } };
        },
      );
      response.status(201).json(result);
    } catch (error) {
      next(error);
    }
  });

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
          if (user.role === "CLIENT") {
            throw new AppError(
              "DEVELOPER_PORTAL_ROLE_REQUIRED",
              "Client accounts cannot create developer-owned projects. Use an authorized client project or invitation.",
              403,
            );
          }
          const memberCreates: Array<{ userId: string; role: ProjectRole }> = [{ userId: user.id, role: "OWNER" }];
          if (isDemoEmail(user.email)) {
            const tag = extractDemoSandboxTag(user.email);
            if (tag) {
              const pairedClient = await transaction.user.findUnique({
                where: { email: `judge-client-${tag}@demo.clarivo.invalid` },
                select: { id: true },
              });
              if (pairedClient) {
                memberCreates.push({ userId: pairedClient.id, role: "CLIENT" });
              }
            }
          }
          const project = await transaction.project.create({
            data: {
              name: body.name,
              members: {
                create: memberCreates,
              },
            },
          });
          await transaction.auditEvent.create({
            data: {
              projectId: project.id,
              actorId: user.id,
              action: "PROJECT_CREATED",
              metadata: { name: project.name },
            },
          });
          return { project: { id: project.id, name: project.name, role: "OWNER" } };
        },
      );
      response.status(201).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/projects", async (request, response, next) => {
    try {
      const portal = readPortal(request.query.portal);
      const allowedRoles: ProjectRole[] = portal === "client" ? ["CLIENT"] : ["OWNER", "COLLABORATOR"];
      const [memberships, activeClientConnection] = await Promise.all([
        dependencies.prisma.projectMember.findMany({
          where: { userId: request.user!.id },
          select: { role: true },
        }),
        portal === "developer"
          ? dependencies.prisma.developerClientConnection.findFirst({
              where: { clientId: request.user!.id, status: "ACTIVE" },
              select: { id: true },
            })
          : Promise.resolve(null),
      ]);
      const isClientAccount = request.user!.role === "CLIENT";
      const hasAllowedMembership = memberships.some((membership) => allowedRoles.includes(membership.role));
      if (
        (portal === "client" && !isClientAccount && !hasAllowedMembership) ||
        (portal === "developer" && isClientAccount && !hasAllowedMembership) ||
        (memberships.length > 0 && !hasAllowedMembership) ||
        (portal === "developer" && activeClientConnection && !hasAllowedMembership)
      ) {
        throw new AppError(
          portal === "client" ? "CLIENT_PORTAL_ROLE_REQUIRED" : "DEVELOPER_PORTAL_ROLE_REQUIRED",
          portal === "client"
            ? "This account has no authorized client project."
            : "This account has no authorized developer project.",
          403,
        );
      }
      const projects = await dependencies.prisma.project.findMany({
        where: { members: { some: { userId: request.user!.id, role: { in: allowedRoles } } } },
        orderBy: { createdAt: "desc" },
        include: {
          members: { where: { userId: request.user!.id, role: { in: allowedRoles } }, select: { role: true } },
        },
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
      const membership = await projectMembership(dependencies.prisma, request.params.projectId, request.user!.id);
      const project = await dependencies.prisma.project.findUnique({
        where: { id: request.params.projectId },
        include: {
          members: { include: { user: { select: { id: true, email: true } } } },
          messages: { orderBy: { createdAt: "asc" } },
        },
      });
      if (!project) throw new AppError("PROJECT_NOT_FOUND", "The requested project could not be found.", 404);
      requireRole(membership.role, ["OWNER", "COLLABORATOR", "CLIENT"]);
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
      response.json(await getProjectClientView(dependencies.prisma, { projectId, clientUserId: request.user!.id }));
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

  router.get("/api/v1/projects/:projectId/discussion", async (request, response, next) => {
    try {
      response.json({
        messages: await listDirectMessages(dependencies.prisma, readParam(request.params.projectId), request.user!.id),
      });
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/projects/:projectId/discussion", requireCsrf, async (request, response, next) => {
    try {
      const key = request.header("idempotency-key");
      if (!key) throw new AppError("IDEMPOTENCY_KEY_REQUIRED", "An Idempotency-Key header is required.", 400);
      const body = parseBody(DirectProjectMessageSchema, request.body);
      const message = await sendDirectMessage(dependencies.prisma, {
        projectId: readParam(request.params.projectId),
        senderId: request.user!.id,
        content: body.content,
        idempotencyKey: key,
      });
      response.status(201).json({ message });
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

function readPortal(value: unknown): "developer" | "client" {
  if (value === undefined) return "developer";
  if (value === "developer" || value === "client") return value;
  throw new AppError("INVALID_PORTAL", "The requested portal is invalid.", 400);
}

function isUniqueConstraint(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
