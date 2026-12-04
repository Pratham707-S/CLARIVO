import { Router } from "express";
import type { PrismaClient, ProjectRole } from "@prisma/client";
import { AddProjectMemberSchema, CreateProjectSchema, CreateSourceMessageSchema } from "@clarivo/contracts";
import { executeIdempotent } from "../../application/idempotency.js";
import { projectMembership, requireRole } from "../../application/projects.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { AppError } from "../errors.js";
import { parseBody } from "../validation.js";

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
          const project = await transaction.project.create({
            data: { name: body.name, members: { create: { userId: user.id, role: "OWNER" } } },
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

function readParam(value: string | string[] | undefined): string {
  if (!value || Array.isArray(value))
    throw new AppError("INVALID_PROJECT_ID", "The project identifier is invalid.", 400);
  return value;
}

function isUniqueConstraint(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
