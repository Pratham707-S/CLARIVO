import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import type { AccountRole, PrismaClient } from "@prisma/client";
import { AppError } from "../http/errors.js";

const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;

export type AuthUser = { id: string; email: string; name: string | null; role: AccountRole };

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
    if (user?.firebaseUid) {
      throw new AppError(
        "GOOGLE_AUTH_RETIRED",
        "Google Sign-in has been retired. If you previously signed up only with Google, register a new password account or contact support to recover access.",
        401,
      );
    }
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
