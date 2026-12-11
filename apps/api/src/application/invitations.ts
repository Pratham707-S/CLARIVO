import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import type { PrismaClient } from "@prisma/client";
import { AppError } from "../http/errors.js";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");

export async function createProjectInvitation(
  prisma: PrismaClient,
  input: { projectId: string; invitedById: string; email: string; expiresInHours: number },
) {
  const rawToken = randomBytes(32).toString("base64url");
  const invitation = await prisma.$transaction(async (tx) => {
    await tx.projectInvitation.updateMany({
      where: { projectId: input.projectId, email: input.email.trim().toLowerCase(), acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return tx.projectInvitation.create({
      data: {
        projectId: input.projectId,
        invitedById: input.invitedById,
        email: input.email.trim().toLowerCase(),
        tokenHash: hash(rawToken),
        expiresAt: new Date(Date.now() + input.expiresInHours * 3600000),
      },
      include: { project: { select: { name: true } } },
    });
  });
  return {
    token: rawToken,
    email: invitation.email,
    projectName: invitation.project.name,
    expiresAt: invitation.expiresAt,
  };
}

export async function getProjectInvitation(prisma: PrismaClient, token: string) {
  const invitation = await prisma.projectInvitation.findUnique({
    where: { tokenHash: hash(token) },
    include: { project: { select: { name: true } } },
  });
  if (!invitation || invitation.acceptedAt || invitation.revokedAt || invitation.expiresAt <= new Date())
    throw new AppError("INVITATION_INVALID", "This client invitation is invalid or expired.", 410);
  return { email: invitation.email, projectName: invitation.project.name, expiresAt: invitation.expiresAt };
}

export async function acceptProjectInvitation(
  prisma: PrismaClient,
  token: string,
  input: { password?: string; authenticatedUserId?: string },
) {
  const invitation = await prisma.projectInvitation.findUnique({
    where: { tokenHash: hash(token) },
    include: { project: { select: { id: true, name: true } } },
  });
  if (!invitation || invitation.acceptedAt || invitation.revokedAt || invitation.expiresAt <= new Date())
    throw new AppError("INVITATION_INVALID", "This client invitation is invalid or expired.", 410);
  if (invitation.role !== "CLIENT")
    throw new AppError("INVITATION_ROLE_INVALID", "This link is not a client invitation.", 409);
  const passwordHash = input.password ? await argon2.hash(input.password, { type: argon2.argon2id }) : null;
  const sessionToken = randomBytes(32).toString("base64url");
  const user = await prisma.$transaction(async (tx) => {
    const claimed = await tx.projectInvitation.updateMany({
      where: { id: invitation.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { acceptedAt: new Date() },
    });
    if (claimed.count !== 1)
      throw new AppError("INVITATION_INVALID", "This client invitation is invalid or expired.", 410);
    const existing = await tx.user.findUnique({ where: { email: invitation.email } });
    if (existing && existing.role !== "CLIENT")
      throw new AppError(
        "MEMBER_ROLE_PROTECTED",
        "This account has a different role and cannot be granted Client membership.",
        409,
      );
    if (input.authenticatedUserId && (!existing || input.authenticatedUserId !== existing.id))
      throw new AppError(
        "INVITATION_ACCOUNT_MISMATCH",
        "Sign in with the email address this invitation was sent to.",
        403,
      );
    if (existing && input.authenticatedUserId !== existing.id)
      throw new AppError(
        "AUTHENTICATION_REQUIRED",
        "Sign in with the invited Client account to accept this invitation.",
        401,
      );
    if (!existing && !passwordHash)
      throw new AppError(
        "ACCOUNT_SETUP_REQUIRED",
        "Set a password to create your Client account and accept this invitation.",
        400,
      );
    const created =
      existing ??
      (await tx.user.create({ data: { email: invitation.email, passwordHash: passwordHash!, role: "CLIENT" } }));
    const inviter = await tx.user.findUnique({ where: { id: invitation.invitedById }, select: { role: true } });
    if (!inviter || inviter.role !== "DEVELOPER")
      throw new AppError("INVITATION_SENDER_INVALID", "This invitation is no longer valid.", 409);
    const currentMembership = await tx.projectMember.findUnique({
      where: { projectId_userId: { projectId: invitation.projectId, userId: created.id } },
    });
    if (currentMembership && currentMembership.role !== "CLIENT")
      throw new AppError("MEMBER_ROLE_PROTECTED", "This project membership has a protected role.", 409);
    if (!currentMembership)
      await tx.projectMember.create({ data: { projectId: invitation.projectId, userId: created.id, role: "CLIENT" } });
    const relationshipHash = hash(`relationship:${invitation.invitedById}:${created.id}`);
    await tx.developerClientConnection.upsert({
      where: { developerId_clientId: { developerId: invitation.invitedById, clientId: created.id } },
      update: { status: "ACTIVE", lastUsedAt: new Date() },
      create: {
        developerId: invitation.invitedById,
        clientId: created.id,
        tokenHash: relationshipHash,
        status: "ACTIVE",
        lastUsedAt: new Date(),
      },
    });
    if (!existing)
      await tx.session.create({
        data: { id: hash(sessionToken), userId: created.id, expiresAt: new Date(Date.now() + 7 * 24 * 3600000) },
      });
    await tx.auditEvent.create({
      data: {
        projectId: invitation.projectId,
        actorId: created.id,
        action: "PROJECT_INVITATION_ACCEPTED",
        metadata: { invitationId: invitation.id, role: "CLIENT" },
      },
    });
    return created;
  });
  return {
    user: { id: user.id, email: user.email, role: user.role },
    project: invitation.project,
    ...(input.authenticatedUserId ? {} : { sessionToken }),
  };
}
