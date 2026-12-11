import type { RequestHandler } from "express";
import type { AuthUser } from "../application/auth.js";
import { getUserBySession } from "../application/auth.js";
import { csrfCookieName, readCookie, sessionCookieName } from "./cookies.js";
import { AppError } from "./errors.js";

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function requireAuth(): RequestHandler {
  return async (request, _response, next) => {
    try {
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
  const cookieToken = readCookie(request.header("cookie"), csrfCookieName);
  const headerToken = request.header("x-csrf-token");
  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    next(new AppError("CSRF_TOKEN_INVALID", "A valid CSRF token is required.", 403));
    return;
  }
  next();
};
