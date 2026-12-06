import { Router } from "express";
import type { PrismaClient } from "@prisma/client";
import { AcceptDeveloperConnectionSchema } from "@clarivo/contracts";
import { acceptDeveloperOnboardingLink, createDeveloperOnboardingLink, inspectDeveloperOnboardingLink, revokeDeveloperOnboardingLinks } from "../../application/connections.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { parseBody } from "../validation.js";
import { setAuthCookies } from "../cookies.js";
import { randomBytes } from "node:crypto";

export function connectionsRouter(dependencies: { prisma: PrismaClient; secureCookies: boolean }): Router {
  const router = Router();

  router.post("/api/v1/developer/connections/link", requireAuth(), requireCsrf, async (request, response, next) => {
    try {
      const result = await createDeveloperOnboardingLink(dependencies.prisma, request.user!.id);
      response.status(201).json({ url: `/connect-developer?token=${encodeURIComponent(result.token)}` });
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/developer/connections/link/revoke", requireAuth(), requireCsrf, async (request, response, next) => {
    try {
      await revokeDeveloperOnboardingLinks(dependencies.prisma, request.user!.id);
      response.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/developer/connections/:token", async (request, response, next) => {
    try {
      const token = String(request.params.token);
      response.json({ connection: await inspectDeveloperOnboardingLink(dependencies.prisma, token) });
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/developer/connections/:token/accept", async (request, response, next) => {
    try {
      const body = parseBody(AcceptDeveloperConnectionSchema, request.body);
      const result = await acceptDeveloperOnboardingLink(dependencies.prisma, String(request.params.token), body.email, body.password, body.projectId);
      setAuthCookies(response, result.sessionToken, randomBytes(32).toString("base64url"), dependencies.secureCookies);
      response.status(201).json({ user: result.user, developer: result.developer });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
