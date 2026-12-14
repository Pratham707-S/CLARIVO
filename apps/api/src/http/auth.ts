import type { Request, RequestHandler } from "express";
import type { AuthUser } from "../application/auth.js";
import { getUserBySession } from "../application/auth.js";
import { isDemoEmail } from "../application/demo.js";
import {
  csrfCookieName,
  authCookieNames,
  clientCsrfCookieName,
  clientSessionCookieName,
  demoClientCsrfCookieName,
  demoClientSessionCookieName,
  demoDevCsrfCookieName,
  demoDevSessionCookieName,
  readCookie,
  sessionCookieName,
  developerCsrfCookieName,
  developerSessionCookieName,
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

  if (portal === "developer" || portal === "client") {
    const role = portal === "developer" ? "DEVELOPER" : "CLIENT";
    const names = authCookieNames(role);
    const realToken = readCookie(cookieHeader, names.session) ?? readCookie(cookieHeader, sessionCookieName);
    if (realToken) {
      const realUser = await getUserBySession(prisma, realToken);
      if (realUser?.role === role) {
        return {
          user: realUser,
          csrfName: readCookie(cookieHeader, names.session) ? names.csrf : csrfCookieName,
          sessionName: readCookie(cookieHeader, names.session) ? names.session : sessionCookieName,
        };
      }
    }
  }

  if (portal === "developer") {
    const otherReal = await getUserBySession(prisma, readCookie(cookieHeader, clientSessionCookieName));
    if (otherReal?.role === "CLIENT") return null;
    const legacy = await getUserBySession(prisma, readCookie(cookieHeader, sessionCookieName));
    if (legacy) return null;
    const devDemoToken = readCookie(cookieHeader, demoDevSessionCookieName);
    if (devDemoToken) {
      const devUser = await getUserBySession(prisma, devDemoToken);
      if (devUser && isDemoEmail(devUser.email) && devUser.role === "DEVELOPER") {
        return { user: devUser, csrfName: demoDevCsrfCookieName, sessionName: demoDevSessionCookieName };
      }
    }
  } else if (portal === "client") {
    const otherReal = await getUserBySession(prisma, readCookie(cookieHeader, developerSessionCookieName));
    if (otherReal?.role === "DEVELOPER") return null;
    const legacy = await getUserBySession(prisma, readCookie(cookieHeader, sessionCookieName));
    if (legacy) return null;
    const clientDemoToken = readCookie(cookieHeader, demoClientSessionCookieName);
    if (clientDemoToken) {
      const clientUser = await getUserBySession(prisma, clientDemoToken);
      if (clientUser && isDemoEmail(clientUser.email) && clientUser.role === "CLIENT") {
        return { user: clientUser, csrfName: demoClientCsrfCookieName, sessionName: demoClientSessionCookieName };
      }
    }
  }

  if (!portal) {
    const realCandidates = await Promise.all([
      [developerSessionCookieName, developerCsrfCookieName, "DEVELOPER"],
      [clientSessionCookieName, clientCsrfCookieName, "CLIENT"],
    ] as const);
    const valid = [] as Array<{ user: AuthUser; csrfName: string; sessionName: string }>;
    for (const [sessionName, csrfName, role] of realCandidates) {
      const user = await getUserBySession(prisma, readCookie(cookieHeader, sessionName));
      if (user?.role === role) valid.push({ user, csrfName, sessionName });
    }
    if (valid.length === 1) return valid[0]!;
    if (valid.length > 1) return null;
    const legacy = await getUserBySession(prisma, readCookie(cookieHeader, sessionCookieName));
    if (legacy) return { user: legacy, csrfName: csrfCookieName, sessionName: sessionCookieName };
    const demoTokens = [
      [demoDevSessionCookieName, demoDevCsrfCookieName, "DEVELOPER"],
      [demoClientSessionCookieName, demoClientCsrfCookieName, "CLIENT"],
    ] as const;
    const demos: Array<{ user: AuthUser; csrfName: string; sessionName: string }> = [];
    for (const [sessionName, csrfName, role] of demoTokens) {
      const user = await getUserBySession(prisma, readCookie(cookieHeader, sessionName));
      if (user && isDemoEmail(user.email) && user.role === role) demos.push({ user, csrfName, sessionName });
    }
    if (demos.length === 1) return demos[0]!;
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
