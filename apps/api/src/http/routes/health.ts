import { Router } from "express";
import type { PrismaClient } from "@prisma/client";

export function healthRouter(dependencies: { prisma: PrismaClient }): Router {
  const router = Router();
  router.get("/health/live", (_request, response) => response.json({ status: "ok", service: "clarivo-api" }));
  router.get("/health/ready", async (_request, response) => {
    try {
      await dependencies.prisma.$queryRaw`SELECT 1`;
      response.json({ status: "ok", service: "clarivo-api" });
    } catch {
      response.status(503).json({ status: "not_ready", service: "clarivo-api" });
    }
  });
  router.get("/api/v1/version", (_request, response) => response.json({ service: "clarivo-api", version: "0.1.0" }));
  return router;
}
