import { randomBytes } from "node:crypto";
import { Router } from "express";
import { serialize } from "cookie";
import { CredentialsSchema, RegisterCredentialsSchema } from "@clarivo/contracts";
import { loginUser, registerUser, revokeSession } from "../../application/auth.js";
import { readCookie, clearSelectedSessionCookies, setAuthCookies, sessionCookieName } from "../cookies.js";
import { PORTAL_HEADER, requireAuth, requireCsrf } from "../auth.js";
import { AppError } from "../errors.js";
import { parseBody } from "../validation.js";
import type { PrismaClient } from "@prisma/client";
import { assertLoginAllowed, clearLoginFailures, recordLoginFailure } from "../login-rate-limit.js";

export function authRouter(dependencies: {
  prisma: PrismaClient;
  secureCookies: boolean;
}): Router {
  const router = Router();
  router.use((_request, response, next) => {
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("Cache-Control", "no-store, max-age=0");
    next();
  });

  router.post("/api/v1/auth/register", async (request, response, next) => {
    try {
      const body = parseBody(RegisterCredentialsSchema, request.body);
      const user = await registerUser(dependencies.prisma, body.email, body.password, {
        role: body.role,
        ...(body.name ? { name: body.name } : {}),
      });
      setAuthCookies(
        response,
        user.role,
        user.token,
        randomBytes(32).toString("base64url"),
        dependencies.secureCookies,
      );
      response.status(201).json({ user: { id: user.id, email: user.email, name: user.name, role: user.role } });
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/auth/login", async (request, response, next) => {
    const key = `${request.ip}:${String(request.body?.email ?? "")
      .trim()
      .toLowerCase()}`;
    try {
      try {
        assertLoginAllowed(key);
      } catch {
        throw new AppError("LOGIN_RATE_LIMITED", "Too many login attempts. Try again later.", 429);
      }
      const body = parseBody(CredentialsSchema, request.body);
      const portal = request.header(PORTAL_HEADER)?.trim().toLowerCase();
      const requiredRole = portal === "client" ? "CLIENT" : portal === "developer" ? "DEVELOPER" : undefined;
      const user = await loginUser(dependencies.prisma, body.email, body.password, requiredRole);
      clearLoginFailures(key);
      setAuthCookies(
        response,
        user.role,
        user.token,
        randomBytes(32).toString("base64url"),
        dependencies.secureCookies,
      );
      response.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role } });
    } catch (error) {
      if (error instanceof AppError && error.code === "INVALID_CREDENTIALS") recordLoginFailure(key);
      next(error);
    }
  });

  router.post("/api/v1/auth/logout", requireAuth(), requireCsrf, async (request, response, next) => {
    try {
      await revokeSession(
        dependencies.prisma,
        readCookie(request.header("cookie"), request.authSessionCookieName ?? sessionCookieName),
      );
      clearSelectedSessionCookies(
        response,
        request.authSessionCookieName ?? sessionCookieName,
        request.authCsrfCookieName ?? "clarivo_csrf",
        dependencies.secureCookies,
      );
      response.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/auth/me", requireAuth(), (request, response) => {
    if (!request.user) throw new AppError("UNAUTHENTICATED", "Authentication is required.", 401);
    response.json({ user: request.user });
  });

  router.get("/api/v1/auth/csrf", requireAuth(), (request, response) => {
    const csrfToken = randomBytes(32).toString("base64url");
    const cookieName = request.authCsrfCookieName ?? "clarivo_csrf";
    response.appendHeader(
      "Set-Cookie",
      serialize(cookieName, csrfToken, {
        secure: dependencies.secureCookies,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      }),
    );
    response.json({ csrfToken });
  });

  return router;
}
