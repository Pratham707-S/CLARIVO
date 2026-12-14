import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import type { Env } from "../src/config/env.js";
import { authRouter } from "../src/http/routes/auth.js";
import { errorHandler } from "../src/http/errors.js";

type User = { id: string; email: string; passwordHash: string; firebaseUid: string | null };
type Session = { id: string; userId: string; expiresAt: Date };

function harness(secureCookies = false) {
  const users: User[] = [];
  const sessions: Session[] = [];
  const prisma = {
    user: {
      findUnique: vi.fn(
        async ({ where }: { where: { id?: string; email?: string } }) =>
          users.find((row) => (where.id ? row.id === where.id : row.email === where.email)) ?? null,
      ),
      create: vi.fn(async ({ data }: { data: Omit<User, "id"> }) => {
        if (
          users.some((row) => row.email === data.email || (data.firebaseUid && row.firebaseUid === data.firebaseUid))
        ) {
          throw { code: "P2002" };
        }
        const row = { id: `user-${users.length + 1}`, ...data, firebaseUid: data.firebaseUid ?? null };
        users.push(row);
        return row;
      }),
      updateMany: vi.fn(
        async ({ where, data }: { where: { id: string; firebaseUid: null }; data: { firebaseUid: string } }) => {
          const row = users.find((entry) => entry.id === where.id && entry.firebaseUid === null);
          if (!row || users.some((entry) => entry.firebaseUid === data.firebaseUid)) return { count: 0 };
          row.firebaseUid = data.firebaseUid;
          return { count: 1 };
        },
      ),
    },
    session: {
      create: vi.fn(async ({ data }: { data: Session }) => {
        sessions.push(data);
        return data;
      }),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const row = sessions.find((entry) => entry.id === where.id);
        const user = row && users.find((entry) => entry.id === row.userId);
        return row && user ? { ...row, user } : null;
      }),
      delete: vi.fn(async ({ where }: { where: { id: string } }) => {
        const index = sessions.findIndex((entry) => entry.id === where.id);
        if (index >= 0) sessions.splice(index, 1);
      }),
      deleteMany: vi.fn(async ({ where }: { where: { id: string } }) => {
        const count = sessions.filter((entry) => entry.id === where.id).length;
        for (let index = sessions.length - 1; index >= 0; index--)
          if (sessions[index]?.id === where.id) sessions.splice(index, 1);
        return { count };
      }),
    },
  };
  const verifyFirebase = vi.fn(async (_env: Env, token: string) => {
    if (token.startsWith("invalid-") || token.startsWith("expired-") || token.startsWith("revoked-")) {
      const { AppError } = await import("../src/http/errors.js");
      throw new AppError("INVALID_FIREBASE_TOKEN", "The Firebase ID token is invalid or expired.", 401);
    }
    if (token.startsWith("unverified-")) {
      const { AppError } = await import("../src/http/errors.js");
      throw new AppError(
        "FIREBASE_EMAIL_UNVERIFIED",
        "Verify your email address with Firebase before signing in.",
        403,
      );
    }
    return {
      uid: token.startsWith("google-") || token.startsWith("other-") ? "shared-firebase-uid" : token,
      email: token.startsWith("google-")
        ? "google@example.test"
        : token.startsWith("other-")
          ? "other@example.test"
          : "member@example.test",
    };
  });
  const env = { FIREBASE_API_KEY: "test-public-api-key", FIREBASE_SERVICE_ACCOUNT: undefined } as Env;
  const app = express();
  app.use(express.json());
  app.locals.prisma = prisma;
  app.use(authRouter({ prisma: prisma as unknown as PrismaClient, secureCookies, env, verifyFirebase }));
  app.use(errorHandler);
  return { app, prisma, users, sessions, verifyFirebase };
}

describe("Firebase and application authentication", () => {
  it("registers normalized email/password accounts and sets an HTTP-only app session", async () => {
    const { app, users, sessions } = harness();
    const response = await request(app)
      .post("/api/v1/auth/register")
      .send({ email: " Member@Example.test ", password: "correct horse battery" });
    expect(response.status).toBe(201);
    expect(users[0]?.email).toBe("member@example.test");
    expect(users[0]?.passwordHash).not.toBe("correct horse battery");
    expect(sessions).toHaveLength(1);
    expect(response.headers["set-cookie"]).toEqual(
      expect.arrayContaining([expect.stringContaining("clarivo_session=")]),
    );
    expect(response.headers["set-cookie"].join(";")).toContain("HttpOnly");
    expect(response.headers["set-cookie"].join(";")).toContain("SameSite=Lax");
    expect(response.body.user).not.toHaveProperty("firebaseUid");
  });

  it("marks the session cookie Secure when production cookie mode is enabled", async () => {
    const { app } = harness(true);
    const response = await request(app)
      .post("/api/v1/auth/register")
      .send({ email: "member@example.test", password: "correct horse battery" });
    expect(response.headers["set-cookie"].find((cookie: string) => cookie.startsWith("clarivo_session="))).toContain(
      "Secure",
    );
  });

  it("rejects malformed or weak credentials and duplicate email registration", async () => {
    const { app } = harness();
    expect((await request(app).post("/api/v1/auth/register").send({ email: "bad", password: "tiny" })).status).toBe(
      400,
    );
    await request(app)
      .post("/api/v1/auth/register")
      .send({ email: "member@example.test", password: "correct horse battery" });
    const duplicate = await request(app)
      .post("/api/v1/auth/register")
      .send({ email: "MEMBER@example.test", password: "correct horse battery" });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("EMAIL_ALREADY_REGISTERED");
  });

  it("logs in with valid credentials and rejects incorrect passwords", async () => {
    const { app } = harness();
    await request(app)
      .post("/api/v1/auth/register")
      .send({ email: "member@example.test", password: "correct horse battery" });
    expect(
      (
        await request(app)
          .post("/api/v1/auth/login")
          .send({ email: "MEMBER@example.test", password: "correct horse battery" })
      ).status,
    ).toBe(200);
    const wrong = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "member@example.test", password: "incorrect horse battery" });
    expect(wrong.status).toBe(401);
    expect(wrong.body.error.code).toBe("INVALID_CREDENTIALS");
  });

  it("creates Firebase-only users but refuses email-only account linking", async () => {
    const { app, users } = harness();
    const passwordAccount = await request(app)
      .post("/api/v1/auth/register")
      .send({ email: "member@example.test", password: "correct horse battery" });
    const blocked = await request(app).post("/api/v1/auth/firebase").send({ idToken: "member-firebase-id-token" });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe("ACCOUNT_LINKING_REQUIRED");
    expect(users[0]?.firebaseUid).toBeNull();
    const created = await request(app).post("/api/v1/auth/firebase").send({ idToken: "google-firebase-id-token" });
    expect(created.status).toBe(200);
    expect(users[1]?.firebaseUid).toBe("shared-firebase-uid");
    expect(passwordAccount.status).toBe(201);
  });

  it("rejects attempts to register a duplicate Firebase UID under another email", async () => {
    const { app, users } = harness();
    expect(
      (await request(app).post("/api/v1/auth/firebase").send({ idToken: "google-firebase-id-token" })).status,
    ).toBe(200);
    const duplicateUid = await request(app).post("/api/v1/auth/firebase").send({ idToken: "other-firebase-id-token" });
    expect(duplicateUid.status).toBe(409);
    expect(duplicateUid.body.error.code).toBe("FIREBASE_IDENTITY_CONFLICT");
    expect(users).toHaveLength(1);
  });

  it("rejects invalid, expired, revoked, missing and unverified Firebase tokens", async () => {
    const { app } = harness();
    for (const idToken of ["invalid-firebase-id-token", "expired-firebase-id-token", "revoked-firebase-id-token"]) {
      const response = await request(app).post("/api/v1/auth/firebase").send({ idToken });
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("INVALID_FIREBASE_TOKEN");
    }
    expect((await request(app).post("/api/v1/auth/firebase").send({})).status).toBe(400);
    expect(
      (await request(app).post("/api/v1/auth/firebase").send({ idToken: "unverified-firebase-id-token" })).status,
    ).toBe(403);
  });

  it("links only from a valid authenticated session, with matching verified email and unique UID", async () => {
    const { app, users } = harness();
    const register = await request(app)
      .post("/api/v1/auth/register")
      .send({ email: "member@example.test", password: "correct horse battery" });
    const sessionToken = register.headers["set-cookie"]
      .find((cookie: string) => cookie.startsWith("clarivo_session="))!
      .split(";")[0];
    const csrf = register.headers["set-cookie"]
      .find((cookie: string) => cookie.startsWith("clarivo_csrf="))!
      .split(";")[0]
      .split("=")[1];
    const noCsrf = await request(app)
      .post("/api/v1/auth/firebase/link")
      .set("Cookie", sessionToken)
      .send({ idToken: "member-firebase-id-token" });
    expect(noCsrf.status).toBe(403);
    const noSession = await request(app)
      .post("/api/v1/auth/firebase/link")
      .set("x-csrf-token", csrf)
      .send({ idToken: "member-firebase-id-token" });
    expect(noSession.status).toBe(401);
    const linked = await request(app)
      .post("/api/v1/auth/firebase/link")
      .set("Cookie", `${sessionToken}; clarivo_csrf=${csrf}`)
      .set("x-csrf-token", csrf)
      .send({ idToken: "member-firebase-id-token" });
    expect(linked.status).toBe(204);
    expect(users[0]?.firebaseUid).toBe("member-firebase-id-token");
    const mismatch = await request(app)
      .post("/api/v1/auth/firebase/link")
      .set("Cookie", `${sessionToken}; clarivo_csrf=${csrf}`)
      .set("x-csrf-token", csrf)
      .send({ idToken: "google-firebase-id-token" });
    expect(mismatch.status).toBe(409);
    expect(users[0]?.firebaseUid).toBe("member-firebase-id-token");
  });

  it("protects /me, restores sessions from the cookie, and revokes them on logout", async () => {
    const { app, sessions } = harness();
    expect((await request(app).get("/api/v1/auth/me")).status).toBe(401);
    const register = await request(app)
      .post("/api/v1/auth/register")
      .send({ email: "member@example.test", password: "correct horse battery" });
    const cookies = register.headers["set-cookie"] as string[];
    const sessionCookie = cookies.find((cookie) => cookie.startsWith("clarivo_session="))!.split(";")[0];
    const csrfCookie = cookies.find((cookie) => cookie.startsWith("clarivo_csrf="))!.split(";")[0];
    expect((await request(app).get("/api/v1/auth/me").set("Cookie", sessionCookie)).body.user.email).toBe(
      "member@example.test",
    );
    const csrf = csrfCookie.split("=")[1];
    const logout = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", `${sessionCookie}; ${csrfCookie}`)
      .set("x-csrf-token", csrf);
    expect(logout.status).toBe(204);
    expect(sessions).toHaveLength(0);
    expect((await request(app).get("/api/v1/auth/me").set("Cookie", sessionCookie)).status).toBe(401);
  });

  it("serves public client config without exposing the service account", async () => {
    const { app } = harness();
    const config = await request(app).get("/api/v1/auth/firebase/config");
    expect(config.status).toBe(503);
    expect(JSON.stringify(config.body)).not.toContain("private_key");
  });
});
