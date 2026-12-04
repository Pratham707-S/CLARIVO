import express, { type Express } from "express";
import { errorHandler } from "./http/errors.js";
import { requestId } from "./http/request-id.js";
import { healthRouter } from "./http/routes/health.js";
import { authRouter } from "./http/routes/auth.js";
import { projectsRouter } from "./http/routes/projects.js";
import { createPrismaClient } from "./infrastructure/prisma.js";

export function createApp(options: { prisma?: ReturnType<typeof createPrismaClient> } = {}): Express {
  const prisma = options.prisma ?? createPrismaClient();
  const app = express();
  app.locals.prisma = prisma;
  app.disable("x-powered-by");
  app.use(requestId);
  app.use(express.json({ limit: "256kb" }));
  app.use(healthRouter({ prisma }));
  app.use(authRouter({ prisma, secureCookies: process.env.NODE_ENV === "production" }));
  app.use(projectsRouter({ prisma }));
  app.use((_request, response) =>
    response.status(404).json({
      error: { code: "NOT_FOUND", message: "Route not found.", requestId: response.getHeader("x-request-id") },
    }),
  );
  app.use(errorHandler);
  return app;
}
