import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import type { PrismaClient } from "@prisma/client";
import { AppError } from "../http/errors.js";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");

export async function createDeveloperOnboardingLink(prisma: PrismaClient, developerId: string) {
  const developer = await prisma.user.findUnique({ where: { id: developerId }, select: { role: true } });
  if (!developer || developer.role !== "DEVELOPER")
    throw new AppError("DEVELOPER_ROLE_REQUIRED", "Only Developer accounts can create a client link.", 403);
  const token = `${developerId}.${randomBytes(32).toString("base64url")}`;
  await prisma.$transaction(async (tx) => {
    await tx.developerConnectionInvite.updateMany({
      where: { developerId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await tx.developerConnectionInvite.create({ data: { developerId, tokenHash: hash(token) } });
  });
  return { token, developerId };
}

async function getInvite(prisma: PrismaClient, token: string) {
  const invite = await prisma.developerConnectionInvite.findUnique({
    where: { tokenHash: hash(token) },
    include: { developer: true },
  });
  if (!invite || invite.revokedAt || invite.developer.role !== "DEVELOPER")
    throw new AppError("CONNECTION_INVALID", "This developer connection link is invalid or revoked.", 410);
  return invite;
}

export async function acceptDeveloperOnboardingLink(
  prisma: PrismaClient,
  token: string,
  email: string,
  password: string,
  projectId?: string,
  consentToShareProject = false,
) {
  return acceptDeveloperOnboardingLinkAttempt(prisma, token, email, password, projectId, consentToShareProject, 0);
}

async function acceptDeveloperOnboardingLinkAttempt(
  prisma: PrismaClient,
  token: string,
  email: string,
  password: string,
  projectId: string | undefined,
  consentToShareProject: boolean,
  attempt: number,
) {
  const invite = await getInvite(prisma, token);
  const developerId = invite.developerId;
  const normalizedEmail = email.trim().toLowerCase();
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  const sessionToken = randomBytes(32).toString("base64url");
  let result: {
    user: { id: string; email: string };
    developer: { id: string; email: string };
    sessionToken: string;
  };
  try {
    result = await prisma.$transaction(async (tx) => {
      const developer = invite.developer;
      const existing = await tx.user.findUnique({ where: { email: normalizedEmail } });
      if (existing && !(await argon2.verify(existing.passwordHash, password)))
        throw new AppError("INVALID_CREDENTIALS", "Email or password is incorrect.", 401);
      if (existing && existing.role !== "CLIENT")
        throw new AppError("ACCOUNT_ROLE_MISMATCH", "Sign in with a Client account to connect this workspace.", 409);
      const client =
        existing ?? (await tx.user.create({ data: { email: normalizedEmail, passwordHash, role: "CLIENT" } }));
      const relationshipTokenHash = hash(`relationship:${developerId}:${client.id}`);
      await tx.developerClientConnection.upsert({
        where: { developerId_clientId: { developerId, clientId: client.id } },
        update: { status: "ACTIVE", lastUsedAt: new Date() },
        create: {
          developerId,
          clientId: client.id,
          tokenHash: relationshipTokenHash,
          status: "ACTIVE",
          lastUsedAt: new Date(),
        },
      });
      if (projectId) {
        if (!consentToShareProject)
          throw new AppError("PROJECT_SHARING_CONSENT_REQUIRED", "Confirm project sharing before connecting it.", 400);
        const clientMembership = await tx.projectMember.findUnique({
          where: { projectId_userId: { projectId, userId: client.id } },
        });
        if (!clientMembership || clientMembership.role !== "OWNER")
          throw new AppError(
            "PROJECT_ACCESS_REQUIRED",
            "Choose a project you own before connecting it to a developer.",
            403,
          );
        const existingDeveloperMembership = await tx.projectMember.findUnique({
          where: { projectId_userId: { projectId, userId: developer.id } },
        });
        if (!existingDeveloperMembership) {
          await tx.projectMember.create({ data: { projectId, userId: developer.id, role: "COLLABORATOR" } });
          await tx.auditEvent.create({
            data: {
              projectId,
              actorId: client.id,
              action: "DEVELOPER_CONNECTED",
              metadata: { developerId: developer.id },
            },
          });
        }
      }
      await tx.developerConnectionInvite.update({ where: { id: invite.id }, data: { revokedAt: null } });
      await tx.session.create({
        data: { id: hash(sessionToken), userId: client.id, expiresAt: new Date(Date.now() + 7 * 24 * 3600000) },
      });
      return {
        user: { id: client.id, email: client.email },
        developer: { id: developer.id, email: developer.email },
        sessionToken,
      };
    });
  } catch (error) {
    // Two tabs can exchange the same reusable link and race to create the
    // client account or project membership. Retry only uniqueness races; the
    // transaction then observes the winner and follows the normal auth checks.
    if (isUniqueConstraint(error) && attempt < 2)
      return acceptDeveloperOnboardingLinkAttempt(
        prisma,
        token,
        email,
        password,
        projectId,
        consentToShareProject,
        attempt + 1,
      );
    throw error;
  }
  return result;
}

export async function inspectDeveloperOnboardingLink(prisma: PrismaClient, token: string) {
  const invite = await getInvite(prisma, token);
  return { developerId: invite.developerId, status: "AVAILABLE" as const };
}

export async function revokeDeveloperOnboardingLinks(prisma: PrismaClient, developerId: string) {
  await prisma.developerConnectionInvite.updateMany({
    where: { developerId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

function isUniqueConstraint(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
