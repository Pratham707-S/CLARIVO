import argon2 from "argon2";
import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { authRouter } from "../src/http/routes/auth.js";
import { errorHandler } from "../src/http/errors.js";

describe("role-specific password login", () => {
  it("rejects the wrong portal before creating a session or setting cookies", async () => {
    const password = "correct horse battery staple";
    const user = {
      id: "user-developer",
      email: "developer@example.test",
      name: "Developer",
      role: "DEVELOPER",
      passwordHash: await argon2.hash(password),
    };
    const sessionCreate = vi.fn(async () => ({}));
    const prisma = {
      user: { findFirst: vi.fn(async () => user) },
      session: { create: sessionCreate },
    } as unknown as PrismaClient;
    const app = express();
    app.use(express.json());
    app.use(authRouter({ prisma, secureCookies: false }));
    app.use(errorHandler);

    const response = await request(app)
      .post("/api/v1/auth/login")
      .set("x-clarivo-portal", "client")
      .send({ email: user.email, password });

    expect(response.status).toBe(403);
    expect(response.body.error).toMatchObject({
      code: "LOGIN_ROLE_MISMATCH",
      details: { expectedRole: "CLIENT", actualRole: "DEVELOPER" },
    });
    expect(response.body.error.message).toMatch(/Developer sign-in/i);
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(sessionCreate).not.toHaveBeenCalled();
  });

  it("sets the server-verified role cookie on a correctly selected portal", async () => {
    const password = "correct horse battery staple";
    const user = {
      id: "user-client",
      email: "client@example.test",
      name: "Client",
      role: "CLIENT",
      passwordHash: await argon2.hash(password),
    };
    const prisma = {
      user: { findFirst: vi.fn(async () => user) },
      session: { create: vi.fn(async () => ({})) },
    } as unknown as PrismaClient;
    const app = express();
    app.use(express.json());
    app.use(authRouter({ prisma, secureCookies: false }));
    app.use(errorHandler);

    const response = await request(app)
      .post("/api/v1/auth/login")
      .set("x-clarivo-portal", "client")
      .send({ email: user.email, password });

    expect(response.status).toBe(200);
    expect(response.body.user.role).toBe("CLIENT");
    expect(response.headers["set-cookie"]).toEqual(
      expect.arrayContaining([expect.stringContaining("clarivo_client_session=")]),
    );
  });
});
