import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import type { AccountRole, PrismaClient } from "@prisma/client";
import { AppError } from "../http/errors.js";

const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;

export type AuthUser = { id: string; email: string; name: string | null; role: AccountRole };
export type VerifiedGoogleIdentity = { uid: string; email: string; name?: string | null; provider: "google.com" };

function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function assertLoginRole(actualRole: AccountRole, expectedRole: AccountRole): void {
  if (actualRole === expectedRole) return;
  throw new AppError(
    "LOGIN_ROLE_MISMATCH",
    expectedRole === "CLIENT"
      ? "This is a Developer account. Switch to Developer sign-in to continue."
      : "This is a Client account. Switch to Client sign-in to continue.",
    403,
    { expectedRole, actualRole },
  );
}

function workspaceHandle(email: string, name: string | null): string {
  const source = (name || email.split("@")[0] || "developer")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${source || "developer"}-${randomBytes(4).toString("hex")}`;
}

export async function registerUser(
  prisma: PrismaClient,
  email: string,
  password: string,
  options?: { role?: AccountRole; name?: string },
): Promise<AuthUser & { token: string }> {
  const normalizedEmail = normalizeEmail(email);
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  const role: AccountRole = options?.role === "CLIENT" ? "CLIENT" : "DEVELOPER";
  const name = options?.name?.trim() || null;
  try {
    const user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        passwordHash,
        role,
        ...(name ? { name } : {}),
        ...(role === "DEVELOPER"
          ? {
              workspaceName: name || normalizedEmail.split("@")[0],
              workspaceHandle: workspaceHandle(normalizedEmail, name),
              workspaceDiscoverable: false,
            }
          : {}),
      },
      select: { id: true, email: true, name: true, role: true },
    });
    return { ...user, token: await createSession(prisma, user.id) };
  } catch (error) {
    if (isUniqueConstraint(error))
      throw new AppError("EMAIL_ALREADY_REGISTERED", "An account with that email already exists.", 409);
    throw error;
  }
}

export async function loginUser(
  prisma: PrismaClient,
  email: string,
  password: string,
  requiredRole?: AccountRole,
): Promise<AuthUser & { token: string }> {
  const user = await prisma.user.findFirst({
    where: { email: { equals: normalizeEmail(email), mode: "insensitive" } },
  });
  if (!user || !(await argon2.verify(user.passwordHash, password))) {
    throw new AppError("INVALID_CREDENTIALS", "Email or password is incorrect.", 401);
  }
  if (requiredRole) assertLoginRole(user.role, requiredRole);
  return {
    id: user.id,
    email: user.email,
    name: user.name ?? null,
    role: user.role,
    token: await createSession(prisma, user.id),
  };
}

/** Exchange a server-verified Google identity for a role-scoped CLARIVO session. */
export async function loginOrRegisterGoogleUser(
  prisma: PrismaClient,
  identity: VerifiedGoogleIdentity,
  requestedRole: AccountRole,
): Promise<AuthUser & { token: string }> {
  const email = normalizeEmail(identity.email);
  const existingByUid = await prisma.user.findUnique({ where: { firebaseUid: identity.uid } });
  if (existingByUid) {
    if (normalizeEmail(existingByUid.email) !== email) {
      throw new AppError("FIREBASE_IDENTITY_CONFLICT", "This Google identity is linked to another account.", 409);
    }
    assertLoginRole(existingByUid.role, requestedRole);
    return { ...toAuthUser(existingByUid), token: await createSession(prisma, existingByUid.id) };
  }

  const existingByEmail = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
  if (existingByEmail) {
    if (existingByEmail.firebaseUid) {
      throw new AppError(
        "FIREBASE_ACCOUNT_LINK_REQUIRED",
        "This account is linked to an earlier Google sign-in. Sign in with your CLARIVO password, then explicitly relink Google.",
        409,
      );
    }
    throw new AppError(
      "FIREBASE_ACCOUNT_LINK_REQUIRED",
      "Sign in with your CLARIVO password first, then link Google from this page.",
      409,
    );
  }

  const role: AccountRole = requestedRole === "CLIENT" ? "CLIENT" : "DEVELOPER";
  const name = identity.name?.trim() || null;
  // The random password is intentionally undisclosed; Google remains the login method.
  const passwordHash = await argon2.hash(randomBytes(48).toString("base64url"), { type: argon2.argon2id });
  try {
    const created = await prisma.user.create({
      data: {
        email,
        passwordHash,
        firebaseUid: identity.uid,
        role,
        ...(name ? { name } : {}),
        ...(role === "DEVELOPER"
          ? {
              workspaceName: name || email.split("@")[0],
              workspaceHandle: workspaceHandle(email, name),
              workspaceDiscoverable: false,
            }
          : {}),
      },
      select: { id: true, email: true, name: true, role: true },
    });
    return { ...created, token: await createSession(prisma, created.id) };
  } catch (error) {
    if (!isUniqueConstraint(error)) throw error;
    // A concurrent request may have created this identity. Never change its role.
    const raced = await prisma.user.findUnique({ where: { firebaseUid: identity.uid } });
    if (raced && normalizeEmail(raced.email) === email) {
      assertLoginRole(raced.role, requestedRole);
      return { ...toAuthUser(raced), token: await createSession(prisma, raced.id) };
    }
    const emailOwner = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
    if (emailOwner && !emailOwner.firebaseUid) {
      throw new AppError(
        "FIREBASE_ACCOUNT_LINK_REQUIRED",
        "Sign in with your CLARIVO password first, then link Google from this page.",
        409,
      );
    }
    throw new AppError("FIREBASE_IDENTITY_CONFLICT", "This Google identity cannot be linked to that account.", 409);
  }
}

/** Link only the currently authenticated account, with an atomic null-to-uid update. */
export async function linkGoogleIdentity(
  prisma: PrismaClient,
  userId: string,
  identity: VerifiedGoogleIdentity,
): Promise<AuthUser> {
  const account = await prisma.user.findUnique({ where: { id: userId } });
  if (!account) throw new AppError("UNAUTHENTICATED", "Sign in again before linking Google.", 401);
  if (normalizeEmail(account.email) !== normalizeEmail(identity.email)) {
    throw new AppError("FIREBASE_LINK_EMAIL_MISMATCH", "Use a Google account with the same verified email.", 403);
  }
  if (account.firebaseUid === identity.uid) return toAuthUser(account);
  try {
    const changed = await prisma.user.updateMany({
      // The caller must already hold this account's role-scoped session and
      // the new Google identity must have the same verified email. Compare
      // against the exact previous mapping so concurrent relinks cannot
      // overwrite one another; the unique firebaseUid constraint also keeps
      // an identity from moving between CLARIVO accounts.
      where: { id: account.id, firebaseUid: account.firebaseUid },
      data: { firebaseUid: identity.uid },
    });
    if (changed.count !== 1) {
      const latest = await prisma.user.findUnique({ where: { id: account.id } });
      if (latest?.firebaseUid === identity.uid) return toAuthUser(latest);
      throw new AppError("FIREBASE_IDENTITY_ALREADY_LINKED", "This account was linked by another request.", 409);
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (isUniqueConstraint(error)) {
      throw new AppError(
        "FIREBASE_IDENTITY_CONFLICT",
        "This Google account is linked to another CLARIVO account.",
        409,
      );
    }
    throw error;
  }
  return toAuthUser(await prisma.user.findUniqueOrThrow({ where: { id: account.id } }));
}

function toAuthUser(user: { id: string; email: string; name: string | null; role: AccountRole }): AuthUser {
  return { id: user.id, email: user.email, name: user.name ?? null, role: user.role };
}

export async function getUserBySession(prisma: PrismaClient, token: string | undefined): Promise<AuthUser | undefined> {
  if (!token) return undefined;
  const session = await prisma.session.findUnique({
    where: { id: hashSessionToken(token) },
    include: { user: { select: { id: true, email: true, name: true, role: true } } },
  });
  if (!session) return undefined;
  if (session.expiresAt <= new Date()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return undefined;
  }
  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name ?? null,
    role: session.user.role,
  };
}

export async function revokeSession(prisma: PrismaClient, token: string | undefined): Promise<void> {
  if (token) await prisma.session.deleteMany({ where: { id: hashSessionToken(token) } });
}

async function createSession(prisma: PrismaClient, userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await prisma.session.create({
    data: { id: hashSessionToken(token), userId, expiresAt: new Date(Date.now() + sessionLifetimeMs) },
  });
  return token;
}

function isUniqueConstraint(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
