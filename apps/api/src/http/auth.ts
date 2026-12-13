import type { Request, RequestHandler } from "express";
import type { AuthUser } from "../application/auth.js";
import { getUserBySession } from "../application/auth.js";
import { isDemoEmail } from "../application/demo.js";
import {
  csrfCookieName,
  demoClientCsrfCookieName,
  demoClientSessionCookieName,
  demoDevCsrfCookieName,
  demoDevSessionCookieName,
  readCookie,
  sessionCookieName,
} from "./cookies.js";
import { AppError } from "./errors.js";

export const PORTAL_HEADER = "x-clarivo-portal";

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      authCsrfCookieName?: string;
      authSessionCookieName?: string;
    }
  }
}

async function resolveAuthenticatedUser(
  request: Request,
): Promise<{ user: AuthUser; csrfName: string; sessionName: string } | null> {
  const cookieHeader = request.header("cookie");
  const prisma = request.app.locals.prisma;
  const portal = request.header(PORTAL_HEADER)?.trim().toLowerCase();

  // A valid registered session is authoritative even when a demo portal hint is present.
  // If the real-session cookie is expired/revoked, fall through to valid demo cookies.
  const realToken = readCookie(cookieHeader, sessionCookieName);
  if (realToken) {
    const realUser = await getUserBySession(prisma, realToken);
    if (realUser) {
      return { user: realUser, csrfName: csrfCookieName, sessionName: sessionCookieName };
    }
  }

  if (portal === "developer") {
    const devDemoToken = readCookie(cookieHeader, demoDevSessionCookieName);
    if (devDemoToken) {
      const devUser = await getUserBySession(prisma, devDemoToken);
      if (devUser && isDemoEmail(devUser.email) && devUser.role === "DEVELOPER") {
        return { user: devUser, csrfName: demoDevCsrfCookieName, sessionName: demoDevSessionCookieName };
      }
    }
  } else if (portal === "client") {
    const clientDemoToken = readCookie(cookieHeader, demoClientSessionCookieName);
    if (clientDemoToken) {
      const clientUser = await getUserBySession(prisma, clientDemoToken);
      if (clientUser && isDemoEmail(clientUser.email) && clientUser.role === "CLIENT") {
        return { user: clientUser, csrfName: demoClientCsrfCookieName, sessionName: demoClientSessionCookieName };
      }
    }
  }

  if (!portal) {
    const devDemoToken = readCookie(cookieHeader, demoDevSessionCookieName);
    if (devDemoToken) {
      const devUser = await getUserBySession(prisma, devDemoToken);
      if (devUser && isDemoEmail(devUser.email))
        return { user: devUser, csrfName: demoDevCsrfCookieName, sessionName: demoDevSessionCookieName };
    }
    const clientDemoToken = readCookie(cookieHeader, demoClientSessionCookieName);
    if (clientDemoToken) {
      const clientUser = await getUserBySession(prisma, clientDemoToken);
      if (clientUser && isDemoEmail(clientUser.email))
        return { user: clientUser, csrfName: demoClientCsrfCookieName, sessionName: demoClientSessionCookieName };
    }
  }

  return null;
}

export function requireAuth(): RequestHandler {
  return async (request, _response, next) => {
    try {
      const resolved = await resolveAuthenticatedUser(request);
      if (!resolved) throw new AppError("UNAUTHENTICATED", "Authentication is required.", 401);
      request.user = resolved.user;
      request.authCsrfCookieName = resolved.csrfName;
      request.authSessionCookieName = resolved.sessionName;
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function optionalAuth(): RequestHandler {
  return async (request, _response, next) => {
    try {
      const resolved = await resolveAuthenticatedUser(request);
      if (resolved) {
        request.user = resolved.user;
        request.authCsrfCookieName = resolved.csrfName;
        request.authSessionCookieName = resolved.sessionName;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

export const requireCsrf: RequestHandler = (request, _response, next) => {
  const cookieName = request.authCsrfCookieName ?? csrfCookieName;
  const cookieToken = readCookie(request.header("cookie"), cookieName);
  const headerToken = request.header("x-csrf-token");
  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    next(new AppError("CSRF_TOKEN_INVALID", "A valid CSRF token is required.", 403));
    return;
  }
  next();
};
