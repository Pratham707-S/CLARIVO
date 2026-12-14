import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { AppError } from "../http/errors.js";
import { hasSufficientEvidence } from "./evidence.js";
import { createIntakeTelegramLinkToken } from "../integrations/telegram.js";
import type { AIProvider } from "../integrations/ai/provider.js";
import { runProjectAnalysis } from "./analysis.js";
import { isAnswerRelevantToClarification, reconcileProjectClarifications } from "./clarification-reconciliation.js";
import { getProjectClientView } from "./client-view.js";
import { enqueueReportRefresh } from "./report.js";
import { titleFromClientEvidence } from "./project-title.js";
import {
  completeInterview,
  ensureNextQuestion,
  getInterviewView,
  skipInterviewQuestion,
  submitInterviewResponse,
} from "./interview.js";

const TOKEN_HEADER = "x-clarivo-intake-session";

export function intakeSessionHeaderName(): string {
  return TOKEN_HEADER;
}

export async function createIntakeLink(
  prisma: PrismaClient,
  input: { ownerUserId: string; projectId?: string; expiresInHours: number },
) {
  if (input.projectId) {
    const membership = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: input.projectId, userId: input.ownerUserId } },
    });
    if (!membership || !["OWNER", "COLLABORATOR"].includes(membership.role))
      throw new AppError("PROJECT_NOT_FOUND", "The requested project could not be found.", 404);
  }
  const rawToken = randomBytes(32).toString("base64url");
  const link = await prisma.$transaction(async (transaction) => {
    const created = await transaction.intakeLink.create({
      data: {
        ownerUserId: input.ownerUserId,
        ...(input.projectId ? { projectId: input.projectId } : {}),
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(Date.now() + input.expiresInHours * 60 * 60 * 1000),
      },
    });
    if (input.projectId)
      await transaction.auditEvent.create({
        data: {
          projectId: input.projectId,
          actorId: input.ownerUserId,
          action: "INTAKE_LINK_CREATED",
          metadata: { intakeLinkId: created.id },
        },
      });
    return created;
  });
  return { token: rawToken, expiresAt: link.expiresAt };
}

export async function revokeIntakeLink(prisma: PrismaClient, input: { ownerUserId: string; linkId: string }) {
  const link = await prisma.intakeLink.findFirst({ where: { id: input.linkId, ownerUserId: input.ownerUserId } });
  if (!link) throw new AppError("INTAKE_LINK_NOT_FOUND", "The intake link was not found.", 404);
  return prisma.intakeLink.update({ where: { id: link.id }, data: { revokedAt: new Date() } });
}

export async function startPublicIntake(
  prisma: PrismaClient,
  input: {
    token: string;
    projectName: string;
    titleMode?: "AUTO" | "MANUAL";
    content: string;
    idempotencyKey: string;
    provider: Parameters<typeof submitInterviewResponse>[0]["provider"];
    model: string;
  },
) {
  const link = await findValidLink(prisma, input.token);
  const requestHash = createHash("sha256")
    .update(
      JSON.stringify({
        projectName: input.projectName,
        content: input.content,
        titleMode: input.titleMode ?? "MANUAL",
      }),
    )
    .digest("hex");
  const existing = await prisma.intakeSession.findUnique({
    where: { intakeLinkId_idempotencyKey: { intakeLinkId: link.id, idempotencyKey: input.idempotencyKey } },
  });
  if (existing) {
    if (existing.requestHash !== requestHash)
      throw new AppError("IDEMPOTENCY_KEY_CONFLICT", "The idempotency key was used for different intake content.", 409);
    throw new AppError(
      "INTAKE_ALREADY_STARTED",
      "This intake request already created a session. Continue with that session.",
      409,
    );
  }
  const projectName =
    !link.projectId && input.titleMode === "AUTO"
      ? await titleFromClientEvidence(input.provider, input.content)
      : input.projectName;
  const rawSessionToken = randomBytes(32).toString("base64url");
  let created: { projectId: string; interviewSessionId: string; intakeSessionId: string };
  try {
    created = await prisma.$transaction(async (transaction) => {
      const project = link.projectId
        ? await transaction.project.findUnique({ where: { id: link.projectId } })
        : await transaction.project.create({ data: { name: projectName } });
      if (!project) throw new AppError("PROJECT_NOT_FOUND", "The linked project no longer exists.", 404);
      if (!link.projectId)
        await transaction.projectMember.create({
          data: { projectId: project.id, userId: link.ownerUserId, role: "OWNER" },
        });
      const interview = await transaction.interviewSession.create({ data: { projectId: project.id } });
      const intakeSession = await transaction.intakeSession.create({
        data: {
          intakeLinkId: link.id,
          projectId: project.id,
          interviewSessionId: interview.id,
          sessionTokenHash: hashToken(rawSessionToken),
          idempotencyKey: input.idempotencyKey,
          requestHash,
        },
      });
      await transaction.auditEvent.create({
        data: {
          projectId: project.id,
          actorId: link.ownerUserId,
          action: "PUBLIC_INTAKE_STARTED",
          metadata: { intakeSessionId: intakeSession.id },
        },
      });
      return { projectId: project.id, interviewSessionId: interview.id, intakeSessionId: intakeSession.id };
    });
  } catch (error) {
    if (isUniqueConstraint(error))
      throw new AppError(
        "INTAKE_ALREADY_STARTED",
        "This intake request already created a session. Continue with that session.",
        409,
      );
    throw error;
  }
  await ensureNextQuestion(prisma, created.interviewSessionId);
  const response = await submitInterviewResponse(
    { prisma, provider: input.provider, model: input.model },
    {
      sessionId: created.interviewSessionId,
      userId: link.ownerUserId,
      content: input.content,
      expectedStateVersion: 1,
      idempotencyKey: `public-intake-start-${input.idempotencyKey}`,
      sourceChannel: "website-intake",
    },
  );
  return { sessionToken: rawSessionToken, response };
}

export async function submitPublicIntakeMessage(
  prisma: PrismaClient,
  input: {
    sessionId: string;
    sessionToken: string;
    content: string;
    expectedStateVersion: number;
    questionId?: string;
    idempotencyKey: string;
    provider: Parameters<typeof submitInterviewResponse>[0]["provider"];
    model: string;
  },
) {
  const access = await findSession(prisma, input.sessionId, input.sessionToken);
  return submitInterviewResponse(
    { prisma, provider: input.provider, model: input.model },
    {
      sessionId: access.interviewSessionId,
      userId: access.ownerUserId,
      content: input.content,
      expectedStateVersion: input.expectedStateVersion,
      ...(input.questionId ? { questionId: input.questionId } : {}),
      idempotencyKey: input.idempotencyKey,
      sourceChannel: "website-intake",
    },
  );
}

export async function skipPublicIntakeQuestion(
  prisma: PrismaClient,
  input: { sessionId: string; sessionToken: string; expectedStateVersion: number; reason: string },
) {
  const access = await findSession(prisma, input.sessionId, input.sessionToken);
  return skipInterviewQuestion(prisma, {
    sessionId: access.interviewSessionId,
    userId: access.ownerUserId,
    expectedStateVersion: input.expectedStateVersion,
    reason: input.reason,
  });
}

export async function getPublicIntakeSession(prisma: PrismaClient, input: { sessionId: string; sessionToken: string }) {
  const access = await findSession(prisma, input.sessionId, input.sessionToken);
  const [session, project, turns] = await Promise.all([
    getInterviewView(prisma, access.interviewSessionId),
    prisma.project.findUnique({ where: { id: access.projectId }, select: { name: true } }),
    prisma.interviewTurn.findMany({
      where: { sessionId: access.interviewSessionId },
      orderBy: { sequence: "asc" },
    }),
  ]);
  return { session, projectName: project?.name ?? "Client Project", turns };
}

export async function getPublicIntakeClientView(
  prisma: PrismaClient,
  input: { sessionId: string; sessionToken: string },
) {
  const access = await findSession(prisma, input.sessionId, input.sessionToken);
  return getProjectClientView(prisma, {
    projectId: access.projectId,
    interviewSessionId: access.interviewSessionId,
  });
}

export async function answerPublicIntakeClarification(
  prisma: PrismaClient,
  input: {
    sessionId: string;
    sessionToken: string;
    clarificationId: string;
    answer: string;
    provider?: AIProvider;
    model?: string;
  },
) {
  const access = await findSession(prisma, input.sessionId, input.sessionToken);
  const answer = input.answer.trim();
  if (!answer) throw new AppError("VALIDATION_ERROR", "An answer is required.", 400);
  const existing = await prisma.clarification.findFirst({
    where: { id: input.clarificationId, projectId: access.projectId },
  });
  if (!existing) throw new AppError("CLARIFICATION_NOT_FOUND", "The requested clarification was not found.", 404);

  const relevant = isAnswerRelevantToClarification(existing.question, answer);

  const { updated, sourceMessage } = await prisma.$transaction(async (transaction) => {
    const createdMessage = await transaction.sourceMessage.create({
      data: { projectId: access.projectId, content: answer, channel: "website-intake" },
    });
    let clarificationRecord = existing;
    if (relevant) {
      clarificationRecord = await transaction.clarification.update({
        where: { id: existing.id },
        data: { status: "RESOLVED" },
      });
      await transaction.interviewQuestion.updateMany({
        where: { clarificationId: existing.id, status: { in: ["OPEN", "SKIPPED"] } },
        data: { status: "ANSWERED", answeredAt: new Date() },
      });
      if (existing.requirementId) {
        const remainingOpen = await transaction.clarification.count({
          where: { projectId: access.projectId, requirementId: existing.requirementId, status: "OPEN" },
        });
        if (remainingOpen === 0) {
          const linkedReq = await transaction.requirement.findUnique({
            where: { id: existing.requirementId },
            include: { evidence: true },
          });
          if (linkedReq) {
            const hasValidEvidence = hasSufficientEvidence(
              linkedReq.evidence
                .filter((ev) => ev.version === linkedReq.version)
                .map((ev) => ({ status: ev.validationStatus, semanticSupport: ev.semanticSupport })),
            );
            await transaction.requirement.update({
              where: { id: existing.requirementId },
              data: {
                clarificationStatus: "RESOLVED",
                unresolvedDecisions: [],
                ...(linkedReq.classification === "UNCLEAR" && hasValidEvidence ? { classification: "CONFIRMED" } : {}),
              },
            });
          }
        }
      }
      await transaction.auditEvent.create({
        data: {
          projectId: access.projectId,
          actorId: access.ownerUserId,
          action: "CLARIFICATION_RESOLVED",
          metadata: {
            clarificationId: existing.id,
            answer,
            sourceMessageId: createdMessage.id,
            channel: "public-intake",
          },
        },
      });
    } else {
      await transaction.auditEvent.create({
        data: {
          projectId: access.projectId,
          actorId: access.ownerUserId,
          action: "CLARIFICATION_NOTE_RECORDED",
          metadata: {
            clarificationId: existing.id,
            answer,
            sourceMessageId: createdMessage.id,
            channel: "public-intake",
            reason: "Answer did not address this clarification topic; kept clarification open.",
          },
        },
      });
    }
    return { updated: clarificationRecord, sourceMessage: createdMessage };
  });

  let analysisStatus: "SUCCEEDED" | "FAILED" | "SKIPPED" = "SKIPPED";
  if (input.provider) {
    try {
      await runProjectAnalysis(
        { prisma, provider: input.provider, model: input.model ?? "gemini-2.5-flash" },
        { projectId: access.projectId, idempotencyKey: `clarification-analysis-${sourceMessage.id}` },
      );
      analysisStatus = "SUCCEEDED";
    } catch {
      analysisStatus = "FAILED";
    }
  }

  await reconcileProjectClarifications(prisma, {
    projectId: access.projectId,
    actorId: access.ownerUserId,
  }).catch(() => undefined);

  const session = await prisma.interviewSession.findUnique({
    where: { id: access.interviewSessionId },
    select: { stateVersion: true },
  });
  await enqueueReportRefresh(prisma, access.projectId, session?.stateVersion ?? 1).catch(() => undefined);

  return { clarification: updated, resolved: relevant, analysisStatus };
}

export async function completePublicIntake(
  prisma: PrismaClient,
  input: { sessionId: string; sessionToken: string; expectedStateVersion: number },
) {
  const access = await findSession(prisma, input.sessionId, input.sessionToken);
  return completeInterview(prisma, {
    sessionId: access.interviewSessionId,
    userId: access.ownerUserId,
    expectedStateVersion: input.expectedStateVersion,
  });
}

export function validateClientRedirectTarget(rawRedirect: unknown, projectId: string): string {
  const defaultTarget = `/client/agreement?projectId=${encodeURIComponent(projectId)}`;
  if (typeof rawRedirect !== "string") return defaultTarget;
  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith("/client") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return defaultTarget;
  }
  const [rawPath, rawQuery = ""] = trimmed.split("?");
  if (!rawPath || rawPath === "/client") return defaultTarget;
  const params = new URLSearchParams(rawQuery);
  if (!params.get("projectId")) {
    params.set("projectId", projectId);
  }
  const qs = params.toString();
  return qs ? `${rawPath}?${qs}` : rawPath;
}

export async function claimPublicIntakeSession(
  prisma: PrismaClient,
  input: { sessionId: string; sessionToken: string; userId: string; redirectTo?: string },
) {
  const access = await findSession(prisma, input.sessionId, input.sessionToken);
  return prisma.$transaction(async (transaction) => {
    const interviewSession = await transaction.interviewSession.findUnique({
      where: { id: access.interviewSessionId },
      select: { id: true, clientUserId: true },
    });
    if (!interviewSession)
      throw new AppError("INTERVIEW_NOT_FOUND", "The requested interview session could not be found.", 404);
    if (interviewSession.clientUserId && interviewSession.clientUserId !== input.userId)
      throw new AppError(
        "INTAKE_SESSION_ALREADY_CLAIMED",
        "This intake session has already been linked to another client account.",
        409,
      );

    const existingMembership = await transaction.projectMember.findUnique({
      where: { projectId_userId: { projectId: access.projectId, userId: input.userId } },
    });
    if (existingMembership && (existingMembership.role === "OWNER" || existingMembership.role === "COLLABORATOR")) {
      throw new AppError(
        "ROLE_CONFLICT",
        "Developer project members cannot claim their own intake link as a client.",
        409,
      );
    }
    if (!existingMembership) {
      await transaction.projectMember.create({
        data: { projectId: access.projectId, userId: input.userId, role: "CLIENT" },
      });
    }

    if (!interviewSession.clientUserId) {
      await transaction.interviewSession.update({
        where: { id: interviewSession.id },
        data: { clientUserId: input.userId },
      });
    }

    await transaction.projectAgreement.updateMany({
      where: {
        projectId: access.projectId,
        clientUserId: null,
        status: { in: ["PENDING", "PARTIALLY_APPROVED"] },
      },
      data: { clientUserId: input.userId },
    });

    // Reconcile any public-intake Telegram tokens/connections so public credentials
    // cannot bypass registered-account permissions after claiming.
    await transaction.telegramLinkToken.updateMany({
      where: {
        projectId: access.projectId,
        clientUserId: access.ownerUserId,
        usedAt: null,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
    const publicTgConn = await transaction.telegramConnection.findUnique({
      where: { projectId_clientUserId: { projectId: access.projectId, clientUserId: access.ownerUserId } },
    });
    if (publicTgConn) {
      const existingClientTgConn = await transaction.telegramConnection.findUnique({
        where: { projectId_clientUserId: { projectId: access.projectId, clientUserId: input.userId } },
      });
      if (!existingClientTgConn) {
        await transaction.telegramConnection.update({
          where: { id: publicTgConn.id },
          data: { clientUserId: input.userId },
        });
      } else {
        await transaction.telegramConnection.update({
          where: { id: publicTgConn.id },
          data: { status: "REVOKED", revokedAt: new Date() },
        });
      }
    }

    await transaction.auditEvent.create({
      data: {
        projectId: access.projectId,
        actorId: input.userId,
        action: "INTAKE_SESSION_CLAIMED",
        metadata: { intakeSessionId: access.id, interviewSessionId: access.interviewSessionId },
      },
    });

    const redirectTo = validateClientRedirectTarget(input.redirectTo, access.projectId);
    return {
      claimed: true as const,
      projectId: access.projectId,
      interviewSessionId: access.interviewSessionId,
      role: "CLIENT" as const,
      redirectTo,
    };
  });
}

export async function createPublicIntakeTelegramLinkFromToken(
  prisma: PrismaClient,
  input: { token: string; projectName?: string; idempotencyKey: string },
) {
  const link = await findValidLink(prisma, input.token);
  const requestHash = createHash("sha256")
    .update(JSON.stringify({ mode: "telegram-start", projectName: input.projectName ?? null }))
    .digest("hex");

  const existing = await prisma.intakeSession.findUnique({
    where: { intakeLinkId_idempotencyKey: { intakeLinkId: link.id, idempotencyKey: input.idempotencyKey } },
  });
  if (existing) {
    throw new AppError(
      "INTAKE_ALREADY_STARTED",
      "This intake request already created a session. Continue with that session.",
      409,
    );
  }

  const rawSessionToken = randomBytes(32).toString("base64url");
  let created: { projectId: string; projectName: string; interviewSessionId: string; intakeSessionId: string };
  try {
    created = await prisma.$transaction(async (transaction) => {
      const project = link.projectId
        ? await transaction.project.findUnique({ where: { id: link.projectId } })
        : await transaction.project.create({
            data: { name: input.projectName?.trim() || "Telegram Discovery Project" },
          });
      if (!project) throw new AppError("PROJECT_NOT_FOUND", "The linked project no longer exists.", 404);
      if (!link.projectId) {
        await transaction.projectMember.create({
          data: { projectId: project.id, userId: link.ownerUserId, role: "OWNER" },
        });
      }
      const interview = await transaction.interviewSession.create({ data: { projectId: project.id } });
      const intakeSession = await transaction.intakeSession.create({
        data: {
          intakeLinkId: link.id,
          projectId: project.id,
          interviewSessionId: interview.id,
          sessionTokenHash: hashToken(rawSessionToken),
          idempotencyKey: input.idempotencyKey,
          requestHash,
        },
      });
      await transaction.auditEvent.create({
        data: {
          projectId: project.id,
          actorId: link.ownerUserId,
          action: "PUBLIC_INTAKE_STARTED",
          metadata: { intakeSessionId: intakeSession.id, channel: "telegram" },
        },
      });
      return {
        projectId: project.id,
        projectName: project.name,
        interviewSessionId: interview.id,
        intakeSessionId: intakeSession.id,
      };
    });
  } catch (error) {
    if (isUniqueConstraint(error))
      throw new AppError(
        "INTAKE_ALREADY_STARTED",
        "This intake request already created a session. Continue with that session.",
        409,
      );
    throw error;
  }

  await ensureNextQuestion(prisma, created.interviewSessionId);
  const telegram = await createIntakeTelegramLinkToken(prisma, {
    projectId: created.projectId,
    ownerUserId: link.ownerUserId,
    intakeSessionId: created.intakeSessionId,
  });
  const session = await getInterviewView(prisma, created.interviewSessionId);
  return {
    sessionToken: rawSessionToken,
    project: { id: created.projectId, name: created.projectName },
    session,
    telegram,
  };
}

export async function createPublicIntakeTelegramLinkFromSession(
  prisma: PrismaClient,
  input: { sessionId: string; sessionToken: string },
) {
  const access = await findSession(prisma, input.sessionId, input.sessionToken);
  const interviewSession = await prisma.interviewSession.findUnique({
    where: { id: access.interviewSessionId },
    select: { clientUserId: true },
  });
  if (!interviewSession)
    throw new AppError("INTERVIEW_NOT_FOUND", "The requested interview session no longer exists.", 404);
  if (interviewSession.clientUserId) {
    throw new AppError(
      "INTAKE_ALREADY_CLAIMED",
      "This project session is already linked to a registered client account. Please sign in to continue on Telegram.",
      409,
    );
  }
  const telegram = await createIntakeTelegramLinkToken(prisma, {
    projectId: access.projectId,
    ownerUserId: access.ownerUserId,
    intakeSessionId: access.id,
  });
  return {
    project: { id: access.projectId },
    session: await getInterviewView(prisma, access.interviewSessionId),
    telegram,
  };
}

async function findValidLink(prisma: PrismaClient, token: string) {
  const link = await prisma.intakeLink.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!link || link.revokedAt || (link.expiresAt && link.expiresAt <= new Date()))
    throw new AppError("INTAKE_LINK_INVALID", "This intake link is invalid or expired.", 403);
  return link;
}

export async function inspectIntakeLink(prisma: PrismaClient, token: string) {
  const link = await findValidLink(prisma, token);
  return { expiresAt: link.expiresAt };
}

export async function findSession(prisma: PrismaClient, sessionId: string, sessionToken: string) {
  const session = await prisma.intakeSession.findFirst({
    where: {
      OR: [{ id: sessionId }, { interviewSessionId: sessionId }],
      sessionTokenHash: hashToken(sessionToken),
      revokedAt: null,
    },
    include: { intakeLink: true },
  });
  if (
    !session ||
    session.intakeLink.revokedAt ||
    (session.intakeLink.expiresAt && session.intakeLink.expiresAt <= new Date())
  )
    throw new AppError("INTAKE_SESSION_INVALID", "This intake session is no longer available.", 403);
  return { ...session, ownerUserId: session.intakeLink.ownerUserId };
}

function hashToken(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function isUniqueConstraint(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
