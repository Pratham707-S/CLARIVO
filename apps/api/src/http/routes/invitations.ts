import { randomBytes } from "node:crypto";
import { Router } from "express";
import { AcceptProjectInvitationSchema, CreateProjectInvitationSchema } from "@clarivo/contracts";
import type { PrismaClient } from "@prisma/client";
import {
  acceptProjectInvitation,
  createProjectInvitation,
  getProjectInvitation,
} from "../../application/invitations.js";
import { projectMembership, requireRole } from "../../application/projects.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { parseBody } from "../validation.js";
import { setAuthCookies } from "../cookies.js";

export function invitationsRouter(dependencies: { prisma: PrismaClient; secureCookies: boolean }): Router {
  const router = Router();
  router.post(
    "/api/v1/projects/:projectId/invitations",
    requireAuth(),
    requireCsrf,
    async (request, response, next) => {
      try {
        const projectId = String(request.params.projectId);
        const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
        requireRole(membership.role, ["OWNER"]);
        const body = parseBody(CreateProjectInvitationSchema, request.body);
        const existing = await dependencies.prisma.user.findUnique({
          where: { email: body.email.trim().toLowerCase() },
        });
        if (existing) {
          const added = await dependencies.prisma.projectMember.upsert({
            where: { projectId_userId: { projectId, userId: existing.id } },
            update: { role: "CLIENT" },
            create: { projectId, userId: existing.id, role: "CLIENT" },
          });
          response
            .status(201)
            .json({ member: { user: { id: existing.id, email: existing.email }, role: added.role }, invitation: null });
          return;
        }
        const invitation = await createProjectInvitation(dependencies.prisma, {
          projectId,
          invitedById: request.user!.id,
          email: body.email,
          expiresInHours: body.expiresInHours,
        });
        response.status(201).json({
          member: null,
          invitation: { ...invitation, url: `/accept-invite?token=${encodeURIComponent(invitation.token)}` },
        });
      } catch (error) {
        next(error);
      }
    },
  );
  router.get("/api/v1/invitations/:token", async (request, response, next) => {
    try {
      response.json({ invitation: await getProjectInvitation(dependencies.prisma, String(request.params.token)) });
    } catch (error) {
      next(error);
    }
  });
  router.post("/api/v1/invitations/:token/accept", async (request, response, next) => {
    try {
      const body = parseBody(AcceptProjectInvitationSchema, request.body);
      const result = await acceptProjectInvitation(dependencies.prisma, String(request.params.token), body.password);
      setAuthCookies(response, result.sessionToken, randomBytes(32).toString("base64url"), dependencies.secureCookies);
      response.status(201).json({ user: result.user });
    } catch (error) {
      next(error);
    }
  });
  return router;
}
