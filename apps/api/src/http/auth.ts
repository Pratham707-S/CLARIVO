import type { Request, RequestHandler } from "express";
import type { AuthUser } from "../application/auth.js";
import { getUserBySession } from "../application/auth.js";
import { isDemoEmail } from "../application/demo.js";
import { csrfCookieName, readCookie, sessionCookieName } from "./cookies.js";
import { AppError } from "./errors.js";

export const DEMO_SESSION_HEADER = "x-clarivo-demo-session";

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      isDemoHeaderAuth?: boolean;
    }
  }
}

async function resolveDemoHeaderUser(request: Request): Promise<AuthUser | null> {
  const demoToken = request.header(DEMO_SESSION_HEADER)?.trim();
  if (!demoToken) return null;
  const user = await getUserBySession(request.app.locals.prisma, demoToken);
  if (!user || !isDemoEmail(user.email)) return null;
  return user;
}

export function requireAuth(): RequestHandler {
  return async (request, _response, next) => {
    try {
      const demoUser = await resolveDemoHeaderUser(request);
      if (demoUser) {
        request.user = demoUser;
        request.isDemoHeaderAuth = true;
        next();
        return;
      }
      const user = await getUserBySession(
        request.app.locals.prisma,
        readCookie(request.header("cookie"), sessionCookieName),
      );
      if (!user) throw new AppError("UNAUTHENTICATED", "Authentication is required.", 401);
      request.user = user;
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function optionalAuth(): RequestHandler {
  return async (request, _response, next) => {
    try {
      const demoUser = await resolveDemoHeaderUser(request);
      if (demoUser) {
        request.user = demoUser;
        request.isDemoHeaderAuth = true;
        next();
        return;
      }
      const user = await getUserBySession(
        request.app.locals.prisma,
        readCookie(request.header("cookie"), sessionCookieName),
      );
      if (user) request.user = user;
      next();
    } catch (error) {
      next(error);
    }
  };
}

export const requireCsrf: RequestHandler = (request, _response, next) => {
  if (request.isDemoHeaderAuth) {
    next();
    return;
  }
  const cookieToken = readCookie(request.header("cookie"), csrfCookieName);
  const headerToken = request.header("x-csrf-token");
  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    next(new AppError("CSRF_TOKEN_INVALID", "A valid CSRF token is required.", 403));
    return;
  }
  next();
};
