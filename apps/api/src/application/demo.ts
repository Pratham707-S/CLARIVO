import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import type { PrismaClient } from "@prisma/client";
import { AppError } from "../http/errors.js";

const sessionLifetimeMs = 2 * 60 * 60 * 1000;
const intakeLifetimeMs = 24 * 60 * 60 * 1000;

export function isDemoEmail(email: string): boolean {
  return email.endsWith("@demo.clarivo.invalid");
}

export async function createDemoClientSession(
  prisma: PrismaClient,
  input: { projectId: string; ownerUserId: string },
) {
  const membership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId: input.projectId, userId: input.ownerUserId } },
    include: { user: { select: { id: true, email: true } } },
  });
  if (!membership || membership.role !== "OWNER" || !isDemoEmail(membership.user.email)) {
    throw new AppError("FORBIDDEN", "Demo client switching is available only for Judge Demo workspaces.", 403);
  }

  const rawSessionToken = randomBytes(32).toString("base64url");
  const sessionExpiresAt = new Date(Date.now() + sessionLifetimeMs);
  const clientEmail = `judge-client-${input.projectId}@demo.clarivo.invalid`;

  return prisma.$transaction(async (transaction) => {
    let clientUser = await transaction.user.findUnique({ where: { email: clientEmail } });
    if (!clientUser) {
      const passwordHash = await argon2.hash(randomBytes(32).toString("base64url"), { type: argon2.argon2id });
      clientUser = await transaction.user.create({ data: { email: clientEmail, passwordHash } });
    }
    await transaction.projectMember.upsert({
      where: { projectId_userId: { projectId: input.projectId, userId: clientUser.id } },
      update: { role: "CLIENT" },
      create: { projectId: input.projectId, userId: clientUser.id, role: "CLIENT" },
    });
    await transaction.projectAgreement.updateMany({
      where: { projectId: input.projectId, clientUserId: null },
      data: { clientUserId: clientUser.id },
    });
    await transaction.session.create({
      data: { id: hashToken(rawSessionToken), userId: clientUser.id, expiresAt: sessionExpiresAt },
    });
    return {
      user: { id: clientUser.id, email: clientUser.email },
      projectId: input.projectId,
      sessionExpiresAt,
      sessionToken: rawSessionToken,
    };
  });
}

export async function switchDemoDeveloperSession(
  prisma: PrismaClient,
  input: { projectId: string; clientUserId: string },
) {
  const clientMembership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId: input.projectId, userId: input.clientUserId } },
    include: { user: { select: { id: true, email: true } } },
  });
  if (
    !clientMembership ||
    !clientMembership.user.email.startsWith("judge-client-") ||
    !isDemoEmail(clientMembership.user.email)
  ) {
    throw new AppError("FORBIDDEN", "Developer switching is available only for Judge Demo client sessions.", 403);
  }
  const ownerMembership = await prisma.projectMember.findFirst({
    where: { projectId: input.projectId, role: "OWNER" },
    include: { user: { select: { id: true, email: true } } },
  });
  if (!ownerMembership || !isDemoEmail(ownerMembership.user.email)) {
    throw new AppError("FORBIDDEN", "No Judge Demo owner found for this project.", 403);
  }

  const rawSessionToken = randomBytes(32).toString("base64url");
  const sessionExpiresAt = new Date(Date.now() + sessionLifetimeMs);
  await prisma.session.create({
    data: { id: hashToken(rawSessionToken), userId: ownerMembership.user.id, expiresAt: sessionExpiresAt },
  });
  return {
    user: ownerMembership.user,
    projectId: input.projectId,
    sessionExpiresAt,
    sessionToken: rawSessionToken,
  };
}

export async function createDemoDeveloperWorkspace(prisma: PrismaClient) {
  const rawSessionToken = randomBytes(32).toString("base64url");
  const rawIntakeToken = randomBytes(32).toString("base64url");
  const sessionExpiresAt = new Date(Date.now() + sessionLifetimeMs);
  const intakeExpiresAt = new Date(Date.now() + intakeLifetimeMs);
  const email = `judge-${randomBytes(12).toString("hex")}@demo.clarivo.invalid`;
  const passwordHash = await argon2.hash(randomBytes(32).toString("base64url"), { type: argon2.argon2id });

  return prisma.$transaction(async (transaction) => {
    const user = await transaction.user.create({ data: { email, passwordHash } });
    const project = await transaction.project.create({
      data: {
        name: "CLARIVO Judge Demo Workspace",
        members: { create: { userId: user.id, role: "OWNER" } },
      },
    });
    await transaction.session.create({
      data: { id: hashToken(rawSessionToken), userId: user.id, expiresAt: sessionExpiresAt },
    });
    const intakeLink = await transaction.intakeLink.create({
      data: {
        ownerUserId: user.id,
        projectId: project.id,
        tokenHash: hashToken(rawIntakeToken),
        expiresAt: intakeExpiresAt,
      },
    });
    await transaction.auditEvent.create({
      data: {
        projectId: project.id,
        actorId: user.id,
        action: "DEMO_WORKSPACE_CREATED",
        metadata: { sessionExpiresAt, intakeExpiresAt },
      },
    });
    await transaction.auditEvent.create({
      data: {
        projectId: project.id,
        actorId: user.id,
        action: "INTAKE_LINK_CREATED",
        metadata: { intakeLinkId: intakeLink.id, demo: true },
      },
    });

    return {
      demo: true as const,
      user: { id: user.id, email: user.email },
      project: { id: project.id, name: project.name, role: "OWNER" as const },
      intakeLink: { token: rawIntakeToken, expiresAt: intakeLink.expiresAt },
      sessionExpiresAt,
      sessionToken: rawSessionToken,
    };
  });
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
