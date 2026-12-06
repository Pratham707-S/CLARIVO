import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import type { PrismaClient } from "@prisma/client";

const sessionLifetimeMs = 2 * 60 * 60 * 1000;
const intakeLifetimeMs = 24 * 60 * 60 * 1000;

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
