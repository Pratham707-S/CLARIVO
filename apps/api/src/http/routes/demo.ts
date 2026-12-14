import { Router } from "express";
import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { getUserBySession } from "../../application/auth.js";
import {
  createDemoClientSession,
  createDemoDeveloperWorkspace,
  createDemoSandbox,
  enterDemoSandbox,
  extractDemoSandboxTag,
  isDemoEmail,
  issueDemoSandboxPairToken,
  switchDemoDeveloperSession,
} from "../../application/demo.js";
import { optionalAuth, requireAuth, requireCsrf } from "../auth.js";
import {
  clearDemoRoleCookies,
  demoClientSessionCookieName,
  demoDevSessionCookieName,
  readCookie,
  setDemoRoleCookies,
} from "../cookies.js";
import { enterDemoProvisioning } from "../demo-rate-limit.js";
import { DemoDeveloperSessionResponseSchema } from "@clarivo/contracts";
import { AppError } from "../errors.js";

export function demoRouter(dependencies: { prisma: PrismaClient; secureCookies: boolean }): Router {
  const router = Router();

  router.post("/api/v1/demo/developer-session", async (request, response, next) => {
    const leave = enterDemoProvisioning(request.ip ?? "unknown");
    try {
      const result = await createDemoDeveloperWorkspace(dependencies.prisma);
      setDemoRoleCookies(
        response,
        "DEVELOPER",
        result.sessionToken,
        randomBytes(32).toString("base64url"),
        dependencies.secureCookies,
      );
      const publicResult = {
        demo: result.demo,
        user: result.user,
        project: result.project,
        intakeLink: result.intakeLink,
        sessionExpiresAt: result.sessionExpiresAt,
      };
      response.status(201).json(DemoDeveloperSessionResponseSchema.parse(publicResult));
    } catch (error) {
      next(error);
    } finally {
      leave();
    }
  });

  router.post(
    "/api/v1/demo/projects/:projectId/client-session",
    requireAuth(),
    requireCsrf,
    async (request, response, next) => {
      try {
        const projectId = String(request.params.projectId);
        const result = await createDemoClientSession(dependencies.prisma, {
          projectId,
          ownerUserId: request.user!.id,
        });
        setDemoRoleCookies(
          response,
          "CLIENT",
          result.sessionToken,
          randomBytes(32).toString("base64url"),
          dependencies.secureCookies,
          true,
        );
        response.json({
          ok: true,
          user: result.user,
          projectId: result.projectId,
          sessionExpiresAt: result.sessionExpiresAt,
        });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    "/api/v1/demo/projects/:projectId/developer-session",
    requireAuth(),
    requireCsrf,
    async (request, response, next) => {
      try {
        const projectId = String(request.params.projectId);
        const result = await switchDemoDeveloperSession(dependencies.prisma, {
          projectId,
          clientUserId: request.user!.id,
        });
        setDemoRoleCookies(
          response,
          "DEVELOPER",
          result.sessionToken,
          randomBytes(32).toString("base64url"),
          dependencies.secureCookies,
          true,
        );
        response.json({
          ok: true,
          user: result.user,
          projectId: result.projectId,
          sessionExpiresAt: result.sessionExpiresAt,
        });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post("/api/v1/demo/sandbox", async (request, response, next) => {
    const leave = enterDemoProvisioning(request.ip ?? "unknown");
    try {
      const result = await createDemoSandbox(dependencies.prisma);
      response.status(201).json(result);
    } catch (error) {
      next(error);
    } finally {
      leave();
    }
  });

  router.post("/api/v1/demo/sandbox/enter", async (request, response, next) => {
    let leave: (() => void) | null = null;
    try {
      const rawRole = String(request.body?.role ?? "DEVELOPER").toUpperCase();
      const role = rawRole === "CLIENT" ? "CLIENT" : "DEVELOPER";
      const pairToken = typeof request.body?.pairToken === "string" ? request.body.pairToken.trim() : undefined;

      let existingDemoTag: string | undefined;
      if (!pairToken) {
        const cookieHeader = request.header("cookie");
        const devCookie = readCookie(cookieHeader, demoDevSessionCookieName);
        const clientCookie = readCookie(cookieHeader, demoClientSessionCookieName);
        for (const token of [devCookie, clientCookie]) {
          if (!token) continue;
          const user = await getUserBySession(dependencies.prisma, token);
          const tag = extractDemoSandboxTag(user?.email);
          if (tag) {
            existingDemoTag = tag;
            break;
          }
        }
      }

      if (!pairToken && !existingDemoTag) {
        leave = enterDemoProvisioning(request.ip ?? "unknown");
      }

      const result = await enterDemoSandbox(dependencies.prisma, {
        role,
        ...(pairToken ? { pairToken } : {}),
        ...(existingDemoTag ? { existingDemoTag } : {}),
      });
      setDemoRoleCookies(
        response,
        role,
        result.sessionToken,
        randomBytes(32).toString("base64url"),
        dependencies.secureCookies,
        Boolean(pairToken || existingDemoTag),
      );
      response.status(200).json({
        demo: true,
        role: result.role,
        user: result.user,
        project: result.project,
        sessionExpiresAt: result.sessionExpiresAt,
      });
    } catch (error) {
      next(error);
    } finally {
      leave?.();
    }
  });

  router.post("/api/v1/demo/sandbox/pair-link", requireAuth(), requireCsrf, async (request, response, next) => {
    try {
      const pair = await issueDemoSandboxPairToken(dependencies.prisma, request.user!.email, request.user!.id);
      response.status(201).json(pair);
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/demo/active", optionalAuth(), async (request, response, next) => {
    try {
      if (!request.user || !isDemoEmail(request.user.email)) {
        response.json({ active: false });
        return;
      }
      const tag = extractDemoSandboxTag(request.user.email);
      let project: { id: string; name: string } | null = null;
      let pairedPath: string | null = null;
      if (tag) {
        const requestedProjectId = typeof request.query.projectId === "string" ? request.query.projectId.trim() : "";
        if (requestedProjectId) {
          project = await dependencies.prisma.project.findFirst({
            where: { id: requestedProjectId, members: { some: { userId: request.user.id } } },
            select: { id: true, name: true },
          });
          if (!project) {
            throw new AppError("PROJECT_NOT_FOUND", "The selected demo project is not available in this sandbox.", 404);
          }
          const pair = await issueDemoSandboxPairToken(
            dependencies.prisma,
            request.user.email,
            request.user.id,
            project.id,
          );
          pairedPath =
            request.user.role === "DEVELOPER"
              ? `/client/intake?projectId=${encodeURIComponent(pair.projectId)}&demoPair=${encodeURIComponent(pair.pairToken)}&demoRole=client`
              : `/dashboard?projectId=${encodeURIComponent(pair.projectId)}&demoPair=${encodeURIComponent(pair.pairToken)}&demoRole=developer`;
        }
      }
      response.json({
        active: true,
        role: request.user.role,
        user: request.user,
        project,
        pairedPath,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/demo/reset", async (_request, response) => {
    clearDemoRoleCookies(response, dependencies.secureCookies);
    response.status(204).send();
  });

  return router;
}
