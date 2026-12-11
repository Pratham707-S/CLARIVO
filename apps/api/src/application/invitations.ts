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

export async function acceptProjectInvitation(prisma: PrismaClient, token: string, password: string) {
  const invitation = await prisma.projectInvitation.findUnique({
    where: { tokenHash: hash(token) },
    include: { project: { select: { id: true, name: true } } },
  });
  if (!invitation || invitation.acceptedAt || invitation.revokedAt || invitation.expiresAt <= new Date())
    throw new AppError("INVITATION_INVALID", "This client invitation is invalid or expired.", 410);
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  const sessionToken = randomBytes(32).toString("base64url");
  const user = await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({ where: { email: invitation.email } });
    if (existing)
      throw new AppError(
        "EMAIL_ALREADY_REGISTERED",
        "This email already has an account. Ask the project owner to add that account.",
        409,
      );
    const created = await tx.user.create({ data: { email: invitation.email, passwordHash, role: "CLIENT" } });
    await tx.projectMember.create({ data: { projectId: invitation.projectId, userId: created.id, role: "CLIENT" } });
    await tx.session.create({
      data: { id: hash(sessionToken), userId: created.id, expiresAt: new Date(Date.now() + 7 * 24 * 3600000) },
    });
    await tx.projectInvitation.update({ where: { id: invitation.id }, data: { acceptedAt: new Date() } });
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
  return { user: { id: user.id, email: user.email }, project: invitation.project, sessionToken };
}
