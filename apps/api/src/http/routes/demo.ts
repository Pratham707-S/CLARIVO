import { Router } from "express";
import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { createDemoDeveloperWorkspace } from "../../application/demo.js";
import { setAuthCookies } from "../cookies.js";
import { enterDemoProvisioning } from "../demo-rate-limit.js";
import { DemoDeveloperSessionResponseSchema } from "@clarivo/contracts";

export function demoRouter(dependencies: { prisma: PrismaClient; secureCookies: boolean }): Router {
  const router = Router();

  router.post("/api/v1/demo/developer-session", async (request, response, next) => {
    const leave = enterDemoProvisioning(request.ip ?? "unknown");
    try {
      const result = await createDemoDeveloperWorkspace(dependencies.prisma);
      setAuthCookies(response, result.sessionToken, randomBytes(32).toString("base64url"), dependencies.secureCookies);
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

  return router;
}
