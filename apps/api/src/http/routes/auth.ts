import { randomBytes } from "node:crypto";
import { Router } from "express";
import { CredentialsSchema } from "@clarivo/contracts";
import {
  linkFirebaseIdentity,
  loginUser,
  loginWithFirebaseIdentity,
  registerUser,
  revokeSession,
} from "../../application/auth.js";
import { readCookie, sessionCookieName, clearAuthCookies, setAuthCookies } from "../cookies.js";
import { requireAuth, requireCsrf } from "../auth.js";
import { AppError } from "../errors.js";
import { parseBody } from "../validation.js";
import type { PrismaClient } from "@prisma/client";
import { assertLoginAllowed, clearLoginFailures, recordLoginFailure } from "../login-rate-limit.js";
import type { Env } from "../../config/env.js";
import { getFirebaseClientConfig, verifyFirebaseIdToken } from "../../integrations/firebase.js";

export function authRouter(dependencies: {
  prisma: PrismaClient;
  secureCookies: boolean;
  env: Env;
  verifyFirebase?: typeof verifyFirebaseIdToken;
}): Router {
  const router = Router();
  const verifyIdentity = dependencies.verifyFirebase ?? verifyFirebaseIdToken;

  router.get("/api/v1/auth/firebase/config", (_request, response, next) => {
    try {
      response.setHeader("Cache-Control", "public, max-age=300");
      response.json(getFirebaseClientConfig(dependencies.env));
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/auth/register", async (request, response, next) => {
    try {
      const body = parseBody(CredentialsSchema, request.body);
      const user = await registerUser(dependencies.prisma, body.email, body.password);
      setAuthCookies(response, user.token, randomBytes(32).toString("base64url"), dependencies.secureCookies);
      response.status(201).json({ user: { id: user.id, email: user.email } });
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
      const user = await loginUser(dependencies.prisma, body.email, body.password);
      clearLoginFailures(key);
      setAuthCookies(response, user.token, randomBytes(32).toString("base64url"), dependencies.secureCookies);
      response.json({ user: { id: user.id, email: user.email } });
    } catch (error) {
      if (error instanceof AppError && error.code === "INVALID_CREDENTIALS") recordLoginFailure(key);
      next(error);
    }
  });

  router.post("/api/v1/auth/firebase", async (request, response, next) => {
    try {
      const token = request.body?.idToken;
      if (typeof token !== "string" || token.length < 20 || token.length > 10000) {
        throw new AppError("INVALID_FIREBASE_TOKEN", "A valid Firebase ID token is required.", 400);
      }
      const identity = await verifyIdentity(dependencies.env, token);
      const user = await loginWithFirebaseIdentity(dependencies.prisma, identity);
      setAuthCookies(response, user.token, randomBytes(32).toString("base64url"), dependencies.secureCookies);
      response.json({ user: { id: user.id, email: user.email } });
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/auth/firebase/link", requireAuth(), requireCsrf, async (request, response, next) => {
    try {
      if (!request.user) throw new AppError("UNAUTHENTICATED", "Authentication is required.", 401);
      const token = request.body?.idToken;
      if (typeof token !== "string" || token.length < 20 || token.length > 10000) {
        throw new AppError("INVALID_FIREBASE_TOKEN", "A valid Firebase ID token is required.", 400);
      }
      const identity = await verifyIdentity(dependencies.env, token);
      await linkFirebaseIdentity(dependencies.prisma, request.user.id, identity);
      response.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  router.post("/api/v1/auth/logout", requireAuth(), requireCsrf, async (request, response, next) => {
    try {
      await revokeSession(dependencies.prisma, readCookie(request.header("cookie"), sessionCookieName));
      clearAuthCookies(response, dependencies.secureCookies);
      response.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  router.get("/api/v1/auth/me", requireAuth(), (request, response) => {
    if (!request.user) throw new AppError("UNAUTHENTICATED", "Authentication is required.", 401);
    response.json({ user: request.user });
  });

  return router;
}
