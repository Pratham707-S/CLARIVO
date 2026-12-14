import { randomBytes } from "node:crypto";
import { Router, type Response } from "express";
import { serialize } from "cookie";
import { AcceptProjectInvitationSchema, CreateProjectInvitationSchema } from "@clarivo/contracts";
import type { PrismaClient } from "@prisma/client";
import {
  acceptProjectInvitation,
  createProjectInvitation,
  getProjectInvitation,
} from "../../application/invitations.js";
import { projectMembership, requireRole } from "../../application/projects.js";
import { optionalAuth, requireAuth, requireCsrf } from "../auth.js";
import { AppError } from "../errors.js";
import { parseBody } from "../validation.js";
import { readCookie, setAuthCookies } from "../cookies.js";
import { z } from "zod";

const invitationCookiePrefix = "clarivo_invitation_exchange_";
const invitationCookiePath = "/api/v1/invitations";
const invitationExchangeLifetimeSeconds = 15 * 60;
const invitationExchangeIdSchema = z.string().uuid();

function requireInvitationExchangeId(value: string | undefined): string {
  if (!value) {
    throw new AppError("INVITATION_EXCHANGE_REQUIRED", "Open your invitation link to continue.", 401);
  }
  const parsed = invitationExchangeIdSchema.safeParse(value);
  if (!parsed.success) {
    throw new AppError("VALIDATION_ERROR", "The invitation session is invalid. Reopen the invitation link.", 400);
  }
  return parsed.data;
}

function invitationCookieName(exchangeId: string): string {
  return `${invitationCookiePrefix}${exchangeId}`;
}

function setInvitationCookie(response: Response, exchangeId: string, token: string, expiresAt: Date, secure: boolean) {
  const maxAge = Math.max(
    0,
    Math.min(invitationExchangeLifetimeSeconds, Math.floor((expiresAt.getTime() - Date.now()) / 1000)),
  );
  if (maxAge === 0) throw new AppError("INVITATION_INVALID", "This client invitation is invalid or expired.", 410);
  response.appendHeader(
    "Set-Cookie",
    serialize(invitationCookieName(exchangeId), token, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: invitationCookiePath,
      maxAge,
    }),
  );
}

function clearInvitationCookie(response: Response, exchangeId: string, secure: boolean) {
  response.appendHeader(
    "Set-Cookie",
    serialize(invitationCookieName(exchangeId), "", {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: invitationCookiePath,
      maxAge: 0,
    }),
  );
}

export function invitationsRouter(dependencies: { prisma: PrismaClient; secureCookies: boolean }): Router {
  const router = Router();
  router.use((_request, response, next) => {
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("Cache-Control", "no-store, max-age=0");
    next();
  });
  router.post(
    "/api/v1/projects/:projectId/invitations",
    requireAuth(),
    requireCsrf,
    async (request, response, next) => {
      try {
        const projectId = String(request.params.projectId);
        if (request.user!.role !== "DEVELOPER")
          throw new AppError("DEVELOPER_ROLE_REQUIRED", "Only Developer accounts can invite clients.", 403);
        const membership = await projectMembership(dependencies.prisma, projectId, request.user!.id);
        requireRole(membership.role, ["OWNER"]);
        const body = parseBody(CreateProjectInvitationSchema, request.body);
        const existing = await dependencies.prisma.user.findUnique({
          where: { email: body.email.trim().toLowerCase() },
        });
        if (existing) {
          if (existing.role !== "CLIENT")
            throw new AppError("MEMBER_ROLE_PROTECTED", "This email belongs to a non-Client account.", 409);
          const currentMembership = await dependencies.prisma.projectMember.findUnique({
            where: { projectId_userId: { projectId, userId: existing.id } },
          });
          if (currentMembership && currentMembership.role !== "CLIENT") {
            throw new AppError(
              "MEMBER_ROLE_PROTECTED",
              "This account already has a protected project role and cannot be converted to a client.",
              409,
            );
          }
          if (currentMembership)
            throw new AppError("ALREADY_PROJECT_MEMBER", "This Client already has access to the project.", 409);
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
  router.post("/api/v1/invitations/exchange", async (request, response, next) => {
    try {
      const body = parseBody(
        z.object({ token: z.string().min(1).max(512), exchangeId: invitationExchangeIdSchema }),
        request.body,
      );
      const invitation = await getProjectInvitation(dependencies.prisma, body.token);
      setInvitationCookie(response, body.exchangeId, body.token, invitation.expiresAt, dependencies.secureCookies);
      response.json({
        exchangeId: body.exchangeId,
        invitation: {
          email: invitation.email,
          projectName: invitation.projectName,
          expiresAt: invitation.expiresAt,
        },
      });
    } catch (error) {
      next(error);
    }
  });
  router.get("/api/v1/invitations/current", async (request, response, next) => {
    const exchangeId = request.header("x-clarivo-invitation-exchange");
    try {
      const validExchangeId = requireInvitationExchangeId(exchangeId);
      const token = readCookie(request.header("cookie"), invitationCookieName(validExchangeId));
      if (!token) throw new AppError("INVITATION_EXCHANGE_REQUIRED", "Open your invitation link to continue.", 401);
      const invitation = await getProjectInvitation(dependencies.prisma, token);
      response.json({ invitation });
    } catch (error) {
      if (
        error instanceof AppError &&
        error.code === "INVITATION_INVALID" &&
        exchangeId &&
        invitationExchangeIdSchema.safeParse(exchangeId).success
      ) {
        clearInvitationCookie(response, exchangeId, dependencies.secureCookies);
      }
      next(error);
    }
  });
  router.post(
    "/api/v1/invitations/accept",
    optionalAuth(),
    (request, response, next) => (request.user ? requireCsrf(request, response, next) : next()),
    async (request, response, next) => {
      const exchangeId = request.header("x-clarivo-invitation-exchange");
      try {
        const body = parseBody(AcceptProjectInvitationSchema, request.body);
        const validExchangeId = requireInvitationExchangeId(exchangeId);
        const token = readCookie(request.header("cookie"), invitationCookieName(validExchangeId));
        if (!token) throw new AppError("INVITATION_EXCHANGE_REQUIRED", "Open your invitation link to continue.", 401);
        const result = await acceptProjectInvitation(dependencies.prisma, token, {
          ...(body.password ? { password: body.password } : {}),
          ...(request.user ? { authenticatedUserId: request.user.id } : {}),
        });
        if (result.sessionToken)
          setAuthCookies(
            response,
            result.user.role,
            result.sessionToken,
            randomBytes(32).toString("base64url"),
            dependencies.secureCookies,
          );
        clearInvitationCookie(response, validExchangeId, dependencies.secureCookies);
        response.status(201).json({ user: result.user, project: result.project });
      } catch (error) {
        if (
          error instanceof AppError &&
          error.code === "INVITATION_INVALID" &&
          exchangeId &&
          invitationExchangeIdSchema.safeParse(exchangeId).success
        ) {
          clearInvitationCookie(response, exchangeId, dependencies.secureCookies);
        }
        next(error);
      }
    },
  );
  return router;
}
