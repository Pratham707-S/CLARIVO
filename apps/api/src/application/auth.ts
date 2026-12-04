import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import type { PrismaClient } from "@prisma/client";
import { AppError } from "../http/errors.js";

const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;

export type AuthUser = { id: string; email: string };

function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function registerUser(
  prisma: PrismaClient,
  email: string,
  password: string,
): Promise<AuthUser & { token: string }> {
  const normalizedEmail = normalizeEmail(email);
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  try {
    const user = await prisma.user.create({ data: { email: normalizedEmail, passwordHash } });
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
): Promise<AuthUser & { token: string }> {
  const user = await prisma.user.findUnique({ where: { email: normalizeEmail(email) } });
  if (!user || !(await argon2.verify(user.passwordHash, password))) {
    throw new AppError("INVALID_CREDENTIALS", "Email or password is incorrect.", 401);
  }
  return { id: user.id, email: user.email, token: await createSession(prisma, user.id) };
}

export async function getUserBySession(prisma: PrismaClient, token: string | undefined): Promise<AuthUser | undefined> {
  if (!token) return undefined;
  const session = await prisma.session.findUnique({ where: { id: hashSessionToken(token) }, include: { user: true } });
  if (!session) return undefined;
  if (session.expiresAt <= new Date()) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return undefined;
  }
  return { id: session.user.id, email: session.user.email };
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
