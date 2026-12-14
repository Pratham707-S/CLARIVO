import { Router } from "express";
import { z } from "zod";
import type { PrismaClient } from "@prisma/client";
import {
  AcceptDeveloperConnectionSchema,
  CreateDeveloperProjectRequestSchema,
  DeveloperClientLookupSchema,
  CreateProjectConnectionRequestSchema,
  DeveloperSearchSchema,
  ProjectConnectionDecisionSchema,
  WorkspaceDiscoverabilitySchema,
} from "@clarivo/contracts";
import {
  acceptDeveloperOnboardingLink,
  createDeveloperOnboardingLink,
  inspectDeveloperOnboardingLink,
  revokeDeveloperOnboardingLinks,
} from "../../application/connections.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { parseBody } from "../validation.js";
import { setAuthCookies } from "../cookies.js";
import { randomBytes } from "node:crypto";
import {
  createProjectConnectionRequest,
  createDeveloperProjectRequest,
  cancelProjectConnectionRequest,
  cancelDeveloperProjectRequest,
  decideProjectConnectionRequest,
  listClientConnectionRequests,
  listClientDeveloperConnections,
  listDeveloperClientConnections,
  listDeveloperConnectionRequests,
  listDeveloperOutgoingProjectRequests,
  lookupRegisteredClientForDeveloper,
  searchDevelopers,
} from "../../application/client-collaboration.js";
import { AppError } from "../errors.js";
import {
  clearTokenExchangeCookie,
  readTokenExchangeCookie,
  requireTokenExchangeId,
  setTokenExchangeCookie,
} from "../token-exchange.js";

const CONNECTION_EXCHANGE_PREFIX = "clarivo_connection_exchange_";
const CONNECTION_EXCHANGE_PATH = "/api/v1/developer/connections";

export function connectionsRouter(dependencies: {
  prisma: PrismaClient;
  secureCookies: boolean;
  excludedDirectoryUserIds?: string[];
}): Router {
  const router = Router();
  router.use((_request, response, next) => {
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("Cache-Control", "no-store, max-age=0");
    next();
  });

  router.get("/api/v1/developer/workspace/discoverability", requireAuth(), async (request, response, next) => {
    try {
      if (request.user!.role !== "DEVELOPER")
        throw new AppError("DEVELOPER_ROLE_REQUIRED", "Only Developers can manage workspace discoverability.", 403);
      const user = await dependencies.prisma.user.findUniqueOrThrow({
        where: { id: request.user!.id },
        select: { workspaceName: true, workspaceHandle: true, workspaceDiscoverable: true },
      });
      response.json({ workspace: user });
    } catch (error) {
      next(error);
    }
  });

  router.patch(
    "/api/v1/developer/workspace/discoverability",
    requireAuth(),
    requireCsrf,
    async (request, response, next) => {
      try {
        if (request.user!.role !== "DEVELOPER")
          throw new AppError("DEVELOPER_ROLE_REQUIRED", "Only Developers can manage workspace discoverability.", 403);
        const body = parseBody(WorkspaceDiscoverabilitySchema, request.body);
        if (body.workspaceHandle !== undefined) {
          const existing = await dependencies.prisma.user.findFirst({
            where: { workspaceHandle: body.workspaceHandle, NOT: { id: request.user!.id } },
            select: { id: true },
          });
          if (existing) {
            throw new AppError(
              "WORKSPACE_HANDLE_TAKEN",
              "That workspace handle is already in use. Choose another handle.",
              409,
            );
          }
        }
        const workspace = await dependencies.prisma.user.update({
          where: { id: request.user!.id },
          data: {
            ...(body.discoverable !== undefined ? { workspaceDiscoverable: body.discoverable } : {}),
            ...(body.workspaceName !== undefined ? { workspaceName: body.workspaceName } : {}),
            ...(body.workspaceHandle !== undefined ? { workspaceHandle: body.workspaceHandle } : {}),
          },
          select: { workspaceName: true, workspaceHandle: true, workspaceDiscoverable: true },
        });
        response.json({ workspace });
      } catch (error) {
        next(error);
      }
    },
  );

  router.get("/api/v1/client/developers/search", requireAuth(), async (request, response, next) => {
    try {
      const user = request.user!;
      if (user.role !== "CLIENT")
        throw new AppError("CLIENT_ROLE_REQUIRED", "Only Client accounts can search for developers.", 403);
      const query = parseBody(DeveloperSearchSchema, {
        query: request.query.query == null ? "" : String(request.query.query),
        page: request.query.page,
        pageSize: request.query.pageSize,
      });
      response.json(
        await searchDevelopers(
          dependencies.prisma,
          query.query,
          query.page,
          query.pageSize,
          user.email,
          dependencies.excludedDirectoryUserIds ?? [],
        ),
      );
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/client/developer-connections", requireAuth(), async (request, response, next) => {
    try {
      if (request.user!.role !== "CLIENT")
        throw new AppError("CLIENT_ROLE_REQUIRED", "Only Client accounts can view connected developers.", 403);
      response.json({ connections: await listClientDeveloperConnections(dependencies.prisma, request.user!.id) });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/developer/client-connections", requireAuth(), async (request, response, next) => {
    try {
      if (request.user!.role !== "DEVELOPER")
        throw new AppError("DEVELOPER_ROLE_REQUIRED", "Only Developer accounts can view connected clients.", 403);
      response.json({ connections: await listDeveloperClientConnections(dependencies.prisma, request.user!.id) });
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/developer/clients/lookup", requireAuth(), requireCsrf, async (request, response, next) => {
    try {
      if (request.user!.role !== "DEVELOPER")
        throw new AppError("DEVELOPER_ROLE_REQUIRED", "Only Developers can look up a registered Client.", 403);
      const body = parseBody(DeveloperClientLookupSchema, request.body);
      response.json(await lookupRegisteredClientForDeveloper(dependencies.prisma, request.user!.id, body.email));
    } catch (error) {
      next(error);
    }
  });

  router.post(
    "/api/v1/client/projects/:projectId/connection-requests",
    requireAuth(),
    requireCsrf,
    async (request, response, next) => {
      try {
        if (request.user!.role !== "CLIENT")
          throw new AppError("CLIENT_ROLE_REQUIRED", "Only Client accounts can request project sharing.", 403);
        const body = parseBody(CreateProjectConnectionRequestSchema, request.body);
        const result = await createProjectConnectionRequest(dependencies.prisma, {
          projectId: String(request.params.projectId),
          clientId: request.user!.id,
          developerId: body.developerId,
          consent: body.consent,
        });
        response.status(201).json({ request: result });
      } catch (error) {
        next(error);
      }
    },
  );

  router.get("/api/v1/client/connection-requests", requireAuth(), async (request, response, next) => {
    try {
      if (request.user!.role !== "CLIENT")
        throw new AppError("CLIENT_ROLE_REQUIRED", "Only Client accounts can view their requests.", 403);
      response.json({ requests: await listClientConnectionRequests(dependencies.prisma, request.user!.id) });
    } catch (error) {
      next(error);
    }
  });

  router.delete(
    "/api/v1/client/connection-requests/:requestId",
    requireAuth(),
    requireCsrf,
    async (request, response, next) => {
      try {
        if (request.user!.role !== "CLIENT")
          throw new AppError("CLIENT_ROLE_REQUIRED", "Only Client accounts can cancel their requests.", 403);
        response.json({
          request: await cancelProjectConnectionRequest(
            dependencies.prisma,
            String(request.params.requestId),
            request.user!.id,
          ),
        });
      } catch (error) {
        next(error);
      }
    },
  );

  router.get("/api/v1/developer/connection-requests", requireAuth(), async (request, response, next) => {
    try {
      if (request.user!.role !== "DEVELOPER")
        throw new AppError("DEVELOPER_ROLE_REQUIRED", "Only Developers can review project requests.", 403);
      response.json({ requests: await listDeveloperConnectionRequests(dependencies.prisma, request.user!.id) });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/developer/outgoing-project-requests", requireAuth(), async (request, response, next) => {
    try {
      if (request.user!.role !== "DEVELOPER")
        throw new AppError("DEVELOPER_ROLE_REQUIRED", "Only Developers can view outgoing project requests.", 403);
      response.json({ requests: await listDeveloperOutgoingProjectRequests(dependencies.prisma, request.user!.id) });
    } catch (error) {
      next(error);
    }
  });

  router.delete(
    "/api/v1/developer/outgoing-project-requests/:requestId",
    requireAuth(),
    requireCsrf,
    async (request, response, next) => {
      try {
        if (request.user!.role !== "DEVELOPER")
          throw new AppError("DEVELOPER_ROLE_REQUIRED", "Only Developers can cancel outgoing project requests.", 403);
        response.json({
          request: await cancelDeveloperProjectRequest(
            dependencies.prisma,
            String(request.params.requestId),
            request.user!.id,
          ),
        });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    "/api/v1/developer/projects/:projectId/client-connection-requests",
    requireAuth(),
    requireCsrf,
    async (request, response, next) => {
      try {
        if (request.user!.role !== "DEVELOPER")
          throw new AppError("DEVELOPER_ROLE_REQUIRED", "Only Developers can share a project with a Client.", 403);
        const body = parseBody(CreateDeveloperProjectRequestSchema, request.body);
        const result = await createDeveloperProjectRequest(dependencies.prisma, {
          projectId: String(request.params.projectId),
          developerId: request.user!.id,
          clientId: body.clientId,
        });
        response.status(201).json({ request: result });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    "/api/v1/developer/connection-requests/:requestId/decision",
    requireAuth(),
    requireCsrf,
    async (request, response, next) => {
      try {
        const body = parseBody(ProjectConnectionDecisionSchema, request.body);
        if (request.user!.role !== "DEVELOPER")
          throw new AppError("DEVELOPER_ROLE_REQUIRED", "Only Developers can review project requests.", 403);
        const result = await decideProjectConnectionRequest(
          dependencies.prisma,
          String(request.params.requestId),
          request.user!.id,
          "DEVELOPER",
          body.decision,
        );
        response.json({ request: result });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    "/api/v1/client/connection-requests/:requestId/decision",
    requireAuth(),
    requireCsrf,
    async (request, response, next) => {
      try {
        if (request.user!.role !== "CLIENT")
          throw new AppError("CLIENT_ROLE_REQUIRED", "Only Clients can review project access requests.", 403);
        const body = parseBody(ProjectConnectionDecisionSchema, request.body);
        const result = await decideProjectConnectionRequest(
          dependencies.prisma,
          String(request.params.requestId),
          request.user!.id,
          "CLIENT",
          body.decision,
        );
        response.json({ request: result });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post("/api/v1/developer/connections/link", requireAuth(), requireCsrf, async (request, response, next) => {
    try {
      const result = await createDeveloperOnboardingLink(dependencies.prisma, request.user!.id);
      response.status(201).json({ url: `/connect-developer#token=${encodeURIComponent(result.token)}` });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    "/api/v1/developer/connections/link/revoke",
    requireAuth(),
    requireCsrf,
    async (request, response, next) => {
      try {
        await revokeDeveloperOnboardingLinks(dependencies.prisma, request.user!.id);
        response.status(204).send();
      } catch (error) {
        next(error);
      }
    },
  );

  router.post("/api/v1/developer/connections/exchange", async (request, response, next) => {
    try {
      const body = parseBody(
        z.object({ token: z.string().min(1).max(512), exchangeId: z.string().uuid() }),
        request.body,
      );
      const connection = await inspectDeveloperOnboardingLink(dependencies.prisma, body.token);
      setTokenExchangeCookie(response, {
        prefix: CONNECTION_EXCHANGE_PREFIX,
        exchangeId: body.exchangeId,
        token: body.token,
        path: CONNECTION_EXCHANGE_PATH,
        secure: dependencies.secureCookies,
      });
      response.json({ exchangeId: body.exchangeId, connection });
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/developer/connections/current", async (request, response, next) => {
    try {
      const exchangeId = requireTokenExchangeId(request.header("x-clarivo-connection-exchange"));
      const token = readTokenExchangeCookie(request, { prefix: CONNECTION_EXCHANGE_PREFIX, exchangeId });
      response.json({ exchangeId, connection: await inspectDeveloperOnboardingLink(dependencies.prisma, token) });
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/developer/connections/accept", async (request, response, next) => {
    try {
      const body = parseBody(AcceptDeveloperConnectionSchema.extend({ exchangeId: z.string().uuid() }), request.body);
      const exchangeId = requireTokenExchangeId(request.header("x-clarivo-connection-exchange") ?? body.exchangeId);
      const token = readTokenExchangeCookie(request, { prefix: CONNECTION_EXCHANGE_PREFIX, exchangeId });
      const result = await acceptDeveloperOnboardingLink(
        dependencies.prisma,
        token,
        body.email,
        body.password,
        body.projectId,
        body.consentToShareProject,
      );
      setAuthCookies(
        response,
        "CLIENT",
        result.sessionToken,
        randomBytes(32).toString("base64url"),
        dependencies.secureCookies,
      );
      clearTokenExchangeCookie(response, {
        prefix: CONNECTION_EXCHANGE_PREFIX,
        exchangeId,
        path: CONNECTION_EXCHANGE_PATH,
        secure: dependencies.secureCookies,
      });
      response.status(201).json({ user: result.user, developer: result.developer });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
