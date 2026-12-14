import express from "express";
import { createHash } from "node:crypto";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { linkGoogleIdentity, loginOrRegisterGoogleUser, type VerifiedGoogleIdentity } from "../src/application/auth.js";
import { AppError, errorHandler } from "../src/http/errors.js";
import { authRouter } from "../src/http/routes/auth.js";
import type { FirebaseIdentityProvider } from "../src/integrations/firebase-identity.js";
import { googleIdentityFromClaims } from "../src/integrations/firebase-identity.js";

type UserRow = {
  id: string;
  email: string;
  passwordHash: string;
  firebaseUid: string | null;
  role: "CLIENT" | "DEVELOPER";
  name: string | null;
  workspaceName?: string | null;
  workspaceHandle?: string | null;
  workspaceDiscoverable?: boolean;
};

function makePrisma(seed: UserRow[] = []) {
  const users = new Map(seed.map((user) => [user.id, { ...user }]));
  const sessions = new Map<string, { id: string; userId: string; expiresAt: Date }>();
  let nextId = 0;
  const find = async (where: Record<string, string>) =>
    [...users.values()].find((user) =>
      Object.entries(where).every(([key, value]) => user[key as keyof UserRow] === value),
    ) ?? null;
  const prisma = {
    user: {
      findUnique: vi.fn(async ({ where }: { where: Record<string, string> }) => find(where)),
      findFirst: vi.fn(
        async ({ where }: { where: { email: { equals: string; mode: "insensitive" } } }) =>
          [...users.values()].find((user) => user.email.toLowerCase() === where.email.equals.toLowerCase()) ?? null,
      ),
      findUniqueOrThrow: vi.fn(async ({ where }: { where: Record<string, string> }) => {
        const user = await find(where);
        if (!user) throw new Error("Record not found");
        return user;
      }),
      create: vi.fn(async ({ data }: { data: Omit<UserRow, "id"> }) => {
        await new Promise((resolve) => setTimeout(resolve, 2));
        if (
          [...users.values()].some(
            (u) => u.email === data.email || (data.firebaseUid && u.firebaseUid === data.firebaseUid),
          )
        ) {
          throw Object.assign(new Error("Unique constraint"), { code: "P2002" });
        }
        const user = { ...data, id: `user-${++nextId}` };
        users.set(user.id, user);
        return user;
      }),
      updateMany: vi.fn(async ({ where, data }: { where: Record<string, string | null>; data: Partial<UserRow> }) => {
        const user = await find(where as Record<string, string>);
        if (!user) return { count: 0 };
        if (
          data.firebaseUid &&
          [...users.values()].some((u) => u.id !== user.id && u.firebaseUid === data.firebaseUid)
        ) {
          throw Object.assign(new Error("Unique constraint"), { code: "P2002" });
        }
        Object.assign(user, data);
        return { count: 1 };
      }),
    },
    session: {
      create: vi.fn(async ({ data }: { data: { id: string; userId: string; expiresAt: Date } }) => {
        sessions.set(data.id, data);
        return data;
      }),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        const session = sessions.get(where.id);
        if (!session) return null;
        const user = users.get(session.userId);
        return user ? { ...session, user } : null;
      }),
      deleteMany: vi.fn(async () => ({ count: 0 })),
      delete: vi.fn(async () => undefined),
    },
  };
  return { prisma: prisma as unknown as PrismaClient, users, sessions };
}

const identity = (uid: string, email: string, provider: "google.com" = "google.com"): VerifiedGoogleIdentity => ({
  uid,
  email,
  provider,
});

describe("Firebase identity exchange and secure account linking", () => {
  afterEach(() => vi.restoreAllMocks());

  it("creates Client and Developer accounts, then treats the stored account role as authoritative", async () => {
    const { prisma, users, sessions } = makePrisma();
    const client = await loginOrRegisterGoogleUser(prisma, identity("google-client", "client@example.test"), "CLIENT");
    expect(client.role).toBe("CLIENT");
    const developer = await loginOrRegisterGoogleUser(prisma, identity("google-dev", "dev@example.test"), "DEVELOPER");
    expect(developer.role).toBe("DEVELOPER");
    await expect(
      loginOrRegisterGoogleUser(prisma, identity("google-client", "client@example.test"), "DEVELOPER"),
    ).rejects.toMatchObject({ code: "LOGIN_ROLE_MISMATCH", statusCode: 403 });
    expect(sessions.size).toBe(2);
    expect(users.size).toBe(2);
  });

  it("requires a verified Google provider and verified email in server-validated claims", () => {
    expect(() =>
      googleIdentityFromClaims({
        uid: "unverified-provider",
        email: "user@example.test",
        email_verified: true,
        firebase: { sign_in_provider: "password" },
      }),
    ).toThrowError(expect.objectContaining({ code: "FIREBASE_PROVIDER_NOT_ALLOWED" }));
    expect(() =>
      googleIdentityFromClaims({
        uid: "unverified-email",
        email: "user@example.test",
        email_verified: false,
        firebase: { sign_in_provider: "google.com" },
      }),
    ).toThrowError(expect.objectContaining({ code: "FIREBASE_EMAIL_NOT_VERIFIED" }));
    expect(
      googleIdentityFromClaims({
        uid: "verified",
        email: "user@example.test",
        email_verified: true,
        name: "User",
        firebase: { sign_in_provider: "google.com" },
      }),
    ).toMatchObject({ uid: "verified", email: "user@example.test", provider: "google.com" });
  });

  it("requires authenticated linking for an existing password account and preserves its role", async () => {
    const existing: UserRow = {
      id: "existing-client",
      email: "CLIENT@EXAMPLE.TEST",
      passwordHash: "argon-hash",
      firebaseUid: null,
      role: "CLIENT",
      name: "Client",
    };
    const { prisma, users } = makePrisma([existing]);
    await expect(
      loginOrRegisterGoogleUser(prisma, identity("google-client", existing.email.toLowerCase()), "DEVELOPER"),
    ).rejects.toMatchObject({ code: "FIREBASE_ACCOUNT_LINK_REQUIRED", statusCode: 409 });
    await expect(
      linkGoogleIdentity(prisma, existing.id, identity("google-client", "attacker@example.test")),
    ).rejects.toMatchObject({ code: "FIREBASE_LINK_EMAIL_MISMATCH", statusCode: 403 });
    expect(
      await linkGoogleIdentity(prisma, existing.id, identity("google-client", existing.email.toLowerCase())),
    ).toMatchObject({
      id: existing.id,
      role: "CLIENT",
    });
    expect(
      (await linkGoogleIdentity(prisma, existing.id, identity("google-client", existing.email.toLowerCase()))).role,
    ).toBe("CLIENT");
    expect(users.get(existing.id)?.firebaseUid).toBe("google-client");
  });

  it("requires an explicit authenticated relink when the Firebase project changes a user's UID", async () => {
    const existing: UserRow = {
      id: "existing-developer",
      email: "developer@example.test",
      passwordHash: "argon-hash",
      firebaseUid: "uid-from-previous-project",
      role: "DEVELOPER",
      name: "Developer",
    };
    const { prisma, users } = makePrisma([existing]);

    await expect(
      loginOrRegisterGoogleUser(prisma, identity("uid-from-new-project", existing.email), "CLIENT"),
    ).rejects.toMatchObject({ code: "FIREBASE_ACCOUNT_LINK_REQUIRED", statusCode: 409 });

    await expect(
      linkGoogleIdentity(prisma, existing.id, identity("uid-from-new-project", "attacker@example.test")),
    ).rejects.toMatchObject({ code: "FIREBASE_LINK_EMAIL_MISMATCH", statusCode: 403 });

    const linked = await linkGoogleIdentity(prisma, existing.id, identity("uid-from-new-project", existing.email));
    expect(linked).toMatchObject({ id: existing.id, role: "DEVELOPER" });
    expect(users.get(existing.id)?.firebaseUid).toBe("uid-from-new-project");
    await expect(
      loginOrRegisterGoogleUser(prisma, identity("uid-from-previous-project", existing.email), "CLIENT"),
    ).rejects.toMatchObject({ code: "FIREBASE_ACCOUNT_LINK_REQUIRED", statusCode: 409 });
  });

  it("does not relink a Google identity already owned by another CLARIVO account", async () => {
    const current: UserRow = {
      id: "current-user",
      email: "current@example.test",
      passwordHash: "hash-a",
      firebaseUid: "old-current-uid",
      role: "CLIENT",
      name: null,
    };
    const other: UserRow = {
      id: "other-user",
      email: "other@example.test",
      passwordHash: "hash-b",
      firebaseUid: "uid-owned-elsewhere",
      role: "DEVELOPER",
      name: null,
    };
    const { prisma, users } = makePrisma([current, other]);
    await expect(
      linkGoogleIdentity(prisma, current.id, identity("uid-owned-elsewhere", current.email)),
    ).rejects.toMatchObject({ code: "FIREBASE_IDENTITY_CONFLICT", statusCode: 409 });
    expect(users.get(current.id)?.firebaseUid).toBe("old-current-uid");
    expect(users.get(other.id)?.firebaseUid).toBe("uid-owned-elsewhere");
  });

  it("prevents concurrent duplicate account creation and concurrent identity linking", async () => {
    const { prisma, users, sessions } = makePrisma();
    const identityOutcomes = await Promise.allSettled([
      loginOrRegisterGoogleUser(prisma, identity("google-race", "race@example.test"), "CLIENT"),
      loginOrRegisterGoogleUser(prisma, identity("google-race", "race@example.test"), "DEVELOPER"),
    ]);
    expect(identityOutcomes.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(identityOutcomes.filter((result) => result.status === "rejected")).toHaveLength(1);
    const rejection = identityOutcomes.find((result) => result.status === "rejected");
    expect(rejection).toMatchObject({ status: "rejected", reason: { code: "LOGIN_ROLE_MISMATCH" } });
    expect(users.size).toBe(1);
    expect(sessions.size).toBe(1);

    const client: UserRow = {
      id: "link-race",
      email: "link@example.test",
      passwordHash: "hash",
      firebaseUid: null,
      role: "CLIENT",
      name: null,
    };
    const seeded = makePrisma([client]);
    const outcomes = await Promise.allSettled([
      linkGoogleIdentity(seeded.prisma, client.id, identity("google-link-race", client.email)),
      linkGoogleIdentity(seeded.prisma, client.id, identity("google-link-race", client.email)),
    ]);
    expect(outcomes.filter((result) => result.status === "fulfilled")).toHaveLength(2);
    expect(seeded.users.get(client.id)?.firebaseUid).toBe("google-link-race");
  });

  it("rejects invalid identities and requires role-scoped authentication plus CSRF for linking", async () => {
    const client: UserRow = {
      id: "client-1",
      email: "client@example.test",
      passwordHash: "hash",
      firebaseUid: null,
      role: "CLIENT",
      name: "Client",
    };
    const { prisma, sessions, users } = makePrisma([client]);
    const sessionHash = createHash("sha256").update("session").digest("hex");
    sessions.set(sessionHash, { id: sessionHash, userId: client.id, expiresAt: new Date(Date.now() + 60_000) });
    const provider: FirebaseIdentityProvider = {
      getClientConfig: () => ({ apiKey: "public-key", authDomain: "example.test", projectId: "clarivo-test" }),
      verifyGoogleIdToken: vi.fn(async (token) => {
        if (token !== "valid-token" && token !== "developer-token") {
          throw new AppError("INVALID_FIREBASE_TOKEN", "Invalid token.", 401);
        }
        if (token === "developer-token") return identity("google-dev", "developer@example.test");
        return identity("google-client", client.email);
      }),
    };
    const app = express();
    app.use(express.json());
    app.locals.prisma = prisma;
    app.use(authRouter({ prisma, secureCookies: false, firebase: provider }));
    app.use(errorHandler);

    const config = await request(app).get("/api/v1/auth/firebase/config");
    expect(config.status).toBe(200);
    expect(config.body).toEqual({ apiKey: "public-key", authDomain: "example.test", projectId: "clarivo-test" });
    expect(config.headers["referrer-policy"]).toBe("no-referrer");
    expect(config.headers["cache-control"]).toContain("no-store");
    const invalid = await request(app).post("/api/v1/auth/firebase").send({ idToken: "invalid", role: "CLIENT" });
    expect(invalid.status).toBe(401);
    expect(invalid.headers["cache-control"]).toContain("no-store");
    expect(JSON.stringify(invalid.body)).not.toContain("invalid");
    expect(users.size).toBe(1);

    const noSession = await request(app).post("/api/v1/auth/firebase/link").send({ idToken: "valid-token" });
    expect(noSession.status).toBe(401);
    const wrongCsrf = await request(app)
      .post("/api/v1/auth/firebase/link")
      .set("Cookie", "clarivo_client_session=session")
      .set("X-Clarivo-Portal", "client")
      .send({ idToken: "valid-token" });
    expect(wrongCsrf.status).toBe(403);
    const validLink = await request(app)
      .post("/api/v1/auth/firebase/link")
      .set("Cookie", "clarivo_client_session=session; clarivo_client_csrf=csrf")
      .set("X-Clarivo-Portal", "client")
      .set("X-CSRF-Token", "csrf")
      .send({ idToken: "valid-token" });
    expect(validLink.status).toBe(200);
    expect(validLink.body.user).toMatchObject({ id: client.id, role: "CLIENT" });

    const wrongPortalGoogleLogin = await request(app)
      .post("/api/v1/auth/firebase")
      .send({ idToken: "valid-token", role: "DEVELOPER" });
    expect(wrongPortalGoogleLogin.status).toBe(403);
    expect(wrongPortalGoogleLogin.body.error.code).toBe("LOGIN_ROLE_MISMATCH");
    expect(wrongPortalGoogleLogin.headers["set-cookie"]).toBeUndefined();

    const googleLogin = await request(app)
      .post("/api/v1/auth/firebase")
      .send({ idToken: "valid-token", role: "CLIENT" });
    expect(googleLogin.status).toBe(200);
    expect(googleLogin.body.user.role).toBe("CLIENT");
    expect(googleLogin.headers["referrer-policy"]).toBe("no-referrer");
    expect(googleLogin.headers["cache-control"]).toContain("no-store");
    expect(
      (googleLogin.headers["set-cookie"] as string[]).some(
        (value) =>
          value.startsWith("clarivo_client_session=") && value.includes("HttpOnly") && value.includes("SameSite=Lax"),
      ),
    ).toBe(true);
    const googleCookie = (googleLogin.headers["set-cookie"] as string[])
      .filter((value) => value.startsWith("clarivo_client_session=") || value.startsWith("clarivo_client_csrf="))
      .map((value) => value.split(";", 1)[0])
      .join("; ");
    expect(
      (await request(app).get("/api/v1/auth/me").set("Cookie", googleCookie).set("X-Clarivo-Portal", "developer"))
        .status,
    ).toBe(401);
    expect(
      (await request(app).get("/api/v1/auth/me").set("Cookie", googleCookie).set("X-Clarivo-Portal", "client")).body
        .user.role,
    ).toBe("CLIENT");

    const developerLogin = await request(app)
      .post("/api/v1/auth/firebase")
      .send({ idToken: "developer-token", role: "DEVELOPER" });
    expect(developerLogin.status).toBe(200);
    const developerCookie = (developerLogin.headers["set-cookie"] as string[])
      .filter((value) => value.startsWith("clarivo_developer_session=") || value.startsWith("clarivo_developer_csrf="))
      .map((value) => value.split(";", 1)[0])
      .join("; ");
    const bothRoleCookies = `${googleCookie}; ${developerCookie}`;
    expect(
      (await request(app).get("/api/v1/auth/me").set("Cookie", bothRoleCookies).set("X-Clarivo-Portal", "client")).body
        .user.role,
    ).toBe("CLIENT");
    expect(
      (await request(app).get("/api/v1/auth/me").set("Cookie", bothRoleCookies).set("X-Clarivo-Portal", "developer"))
        .body.user.role,
    ).toBe("DEVELOPER");
  });
});
