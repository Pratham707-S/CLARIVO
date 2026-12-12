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

export async function createDemoSandbox(prisma: PrismaClient) {
  const tag = randomBytes(6).toString("hex");
  const devSessionToken = randomBytes(32).toString("base64url");
  const clientSessionToken = randomBytes(32).toString("base64url");
  const sessionExpiresAt = new Date(Date.now() + sessionLifetimeMs);

  const devEmail = `judge-dev-${tag}@demo.clarivo.invalid`;
  const clientEmail = `judge-client-${tag}@demo.clarivo.invalid`;
  const passwordHash = await argon2.hash(randomBytes(32).toString("base64url"), { type: argon2.argon2id });

  return prisma.$transaction(async (transaction) => {
    const developer = await transaction.user.create({
      data: {
        email: devEmail,
        name: "Demo Developer (MATRIX)",
        role: "DEVELOPER",
        workspaceName: "Demo Studio (MATRIX)",
        workspaceHandle: `demo-studio-${tag}`,
        workspaceDiscoverable: true,
        passwordHash,
      },
      select: { id: true, email: true, name: true, role: true, workspaceName: true, workspaceHandle: true },
    });

    const client = await transaction.user.create({
      data: {
        email: clientEmail,
        name: "Demo Client (Priya)",
        role: "CLIENT",
        passwordHash,
      },
      select: { id: true, email: true, name: true, role: true },
    });

    const project = await transaction.project.create({
      data: {
        name: "Smart Bakery Storefront",
        origin: "CLIENT",
        clientOwnerId: client.id,
        members: { create: { userId: client.id, role: "CLIENT" } },
      },
      select: { id: true, name: true },
    });

    const session = await transaction.interviewSession.create({
      data: {
        projectId: project.id,
        clientUserId: client.id,
        status: "ACTIVE",
        stateVersion: 2,
      },
      select: { id: true },
    });

    const clientIdea =
      "I run a local artisan bakery and want an online storefront where customers can browse daily cakes, customize cake flavors and sizes, pay online, and schedule local delivery.";
    const aiReply =
      "Got it! To make sure your developer builds the exact ordering flow you need: should customers be able to choose specific delivery time slots, and do you want Cash on Delivery in addition to online payments?";

    const clientMessage = await transaction.sourceMessage.create({
      data: {
        projectId: project.id,
        channel: "website",
        content: clientIdea,
      },
      select: { id: true },
    });

    await transaction.interviewTurn.createMany({
      data: [
        {
          sessionId: session.id,
          sequence: 1,
          role: "CLIENT",
          content: clientIdea,
          sourceMessageId: clientMessage.id,
        },
        {
          sessionId: session.id,
          sequence: 2,
          role: "ASSISTANT",
          content: aiReply,
        },
      ],
    });

    const analysisRun = await transaction.analysisRun.create({
      data: {
        projectId: project.id,
        status: "SUCCEEDED",
        model: "clarivo-demo-seed",
        requestHash: hashToken(`demo-seed-${tag}`),
        idempotencyKey: `demo-seed-${tag}`,
        completedAt: new Date(),
      },
      select: { id: true },
    });

    const firstQuote = "browse daily cakes, customize cake flavors and sizes";
    const secondQuote = "pay online, and schedule local delivery";
    const sourceHash = hashToken(clientIdea);

    await transaction.requirement.create({
      data: {
        projectId: project.id,
        analysisRunId: analysisRun.id,
        description: "Interactive cake catalog with flavor and size customization options.",
        category: "FUNCTIONAL",
        classification: "CONFIRMED",
        approvalStatus: "PENDING",
        validationStatus: "VALID",
        clarificationStatus: "RESOLVED",
        evidence: {
          create: {
            sourceMessageId: clientMessage.id,
            quotation: firstQuote,
            startOffset: clientIdea.indexOf(firstQuote),
            endOffset: clientIdea.indexOf(firstQuote) + firstQuote.length,
            sourceContentHash: sourceHash,
            validationStatus: "VALID",
            semanticSupport: true,
          },
        },
      },
    });

    await transaction.requirement.create({
      data: {
        projectId: project.id,
        analysisRunId: analysisRun.id,
        description: "Online checkout with scheduled local delivery.",
        category: "FUNCTIONAL",
        classification: "CONFIRMED",
        approvalStatus: "PENDING",
        validationStatus: "VALID",
        clarificationStatus: "RESOLVED",
        evidence: {
          create: {
            sourceMessageId: clientMessage.id,
            quotation: secondQuote,
            startOffset: clientIdea.indexOf(secondQuote),
            endOffset: clientIdea.indexOf(secondQuote) + secondQuote.length,
            sourceContentHash: sourceHash,
            validationStatus: "VALID",
            semanticSupport: true,
          },
        },
      },
    });

    await transaction.requirement.create({
      data: {
        projectId: project.id,
        analysisRunId: analysisRun.id,
        description: "Delivery time-slot rules and Cash on Delivery support.",
        category: "FUNCTIONAL",
        classification: "UNCLEAR",
        clarificationStatus: "OPEN",
        approvalStatus: "PENDING",
      },
    });

    await transaction.clarification.create({
      data: {
        projectId: project.id,
        analysisRunId: analysisRun.id,
        question: "Should customers choose specific delivery time slots and pay via Cash on Delivery?",
        priority: "HIGH",
        status: "OPEN",
      },
    });

    await transaction.session.createMany({
      data: [
        { id: hashToken(devSessionToken), userId: developer.id, expiresAt: sessionExpiresAt },
        { id: hashToken(clientSessionToken), userId: client.id, expiresAt: sessionExpiresAt },
      ],
    });

    return {
      demo: true as const,
      sandboxTag: tag,
      developer: {
        user: developer,
        sessionToken: devSessionToken,
      },
      client: {
        user: client,
        sessionToken: clientSessionToken,
      },
      project: {
        id: project.id,
        name: project.name,
      },
      sessionExpiresAt,
    };
  });
}
