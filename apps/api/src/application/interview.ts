import { createHash } from "node:crypto";
import type { Prisma, PrismaClient, ProjectRole } from "@prisma/client";
import { InterviewInterpretationSchema, type InterviewInterpretation } from "@clarivo/contracts";
import { AppError } from "../http/errors.js";
import { detectConflicts, recomputeBlockers, reviseRequirement } from "./egrr.js";
import { isAnswerRelevantToClarification, isSemanticallySimilarQuestion } from "./clarification-reconciliation.js";
import { projectMembership } from "./projects.js";
import type { AIProvider, AIProviderInvocationTelemetry } from "../integrations/ai/provider.js";
import { AIProviderError } from "../integrations/ai/provider.js";
import { enqueueReportRefresh } from "./report.js";
import { runProjectAnalysis } from "./analysis.js";

type InterviewDependencies = {
  prisma: PrismaClient;
  provider: AIProvider;
  model: string;
  backgroundAnalysis?: boolean;
};

const priorityRank: Record<"HIGH" | "MEDIUM" | "LOW", number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };

export async function createInterviewSession(
  prisma: PrismaClient,
  input: { projectId: string; userId: string; role: ProjectRole; clientUserId?: string },
) {
  const clientUserId = input.role === "CLIENT" ? input.userId : input.clientUserId;
  if (input.role === "CLIENT" && input.clientUserId && input.clientUserId !== input.userId)
    throw new AppError("FORBIDDEN", "A client can only start an interview assigned to that client.", 403);
  if (clientUserId) {
    const membership = await projectMembership(prisma, input.projectId, clientUserId);
    if (membership.role !== "CLIENT")
      throw new AppError("INVALID_INTERVIEW_CLIENT", "The assigned interview user must have the client role.", 422);
  }
  const session = await prisma.$transaction(async (transaction) => {
    const created = await transaction.interviewSession.create({
      data: { projectId: input.projectId, ...(clientUserId ? { clientUserId } : {}) },
    });
    await transaction.auditEvent.create({
      data: {
        projectId: input.projectId,
        actorId: input.userId,
        action: "INTERVIEW_SESSION_CREATED",
        metadata: { sessionId: created.id },
      },
    });
    return created;
  });
  await ensureNextQuestion(prisma, session.id);
  return getInterviewView(prisma, session.id);
}

export async function getInterviewView(prisma: PrismaClient, sessionId: string) {
  const session = await prisma.interviewSession.findUnique({
    where: { id: sessionId },
    include: { questions: { orderBy: { sequence: "desc" } } },
  });
  if (!session) throw new AppError("INTERVIEW_NOT_FOUND", "The requested interview could not be found.", 404);
  const blockers = await prisma.projectBlocker.count({ where: { projectId: session.projectId, status: "OPEN" } });
  const currentQuestion = session.questions.find((question) => question.status === "OPEN") ?? null;
  return { ...session, currentQuestion, remainingCriticalBlockers: blockers };
}

export async function getInterviewSummary(prisma: PrismaClient, sessionId: string) {
  const session = await prisma.interviewSession.findUnique({
    where: { id: sessionId },
    include: {
      turns: {
        orderBy: { sequence: "asc" },
        include: { sourceMessage: { select: { channel: true, createdAt: true } } },
      },
      questions: { orderBy: { sequence: "asc" } },
      responses: {
        where: { status: "PROCESSED" },
        select: { id: true, turnId: true, interpretation: true, processedAt: true, createdAt: true },
      },
    },
  });
  if (!session) throw new AppError("INTERVIEW_NOT_FOUND", "The requested interview could not be found.", 404);
  const blockers = await prisma.projectBlocker.count({ where: { projectId: session.projectId, status: "OPEN" } });

  const responseByTurnId = new Map(session.responses.map((r) => [r.turnId, r]));
  const normalizedTurns: Array<
    Omit<(typeof session.turns)[number], "sourceMessage"> & {
      sourceChannel: string | null;
      sourceCreatedAt: string | null;
    }
  > = [];
  for (let i = 0; i < session.turns.length; i += 1) {
    const turn = session.turns[i]!;
    const { sourceMessage, ...turnFields } = turn;
    normalizedTurns.push({
      ...turnFields,
      sourceChannel: sourceMessage?.channel ?? null,
      sourceCreatedAt: sourceMessage?.createdAt.toISOString() ?? null,
    });
    if (turn.role !== "CLIENT") continue;
    const nextTurn = session.turns[i + 1];
    if (nextTurn?.role === "ASSISTANT") continue;
    const resp = responseByTurnId.get(turn.id);
    const interp =
      resp?.interpretation && typeof resp.interpretation === "object" && !Array.isArray(resp.interpretation)
        ? (resp.interpretation as Record<string, unknown>)
        : null;
    const assistantMessage = typeof interp?.assistantMessage === "string" ? interp.assistantMessage.trim() : "";
    if (assistantMessage) {
      normalizedTurns.push({
        id: `ai-resp-${resp!.id}`,
        sessionId: turn.sessionId,
        sequence: turn.sequence,
        role: "ASSISTANT",
        content: assistantMessage,
        sourceMessageId: null,
        createdAt: resp!.processedAt ?? resp!.createdAt,
        sourceChannel: null,
        sourceCreatedAt: null,
      });
    }
  }

  return {
    sessionId,
    status: session.status,
    turns: normalizedTurns,
    questions: session.questions,
    remainingCriticalBlockers: blockers,
    summary: session.summary,
  };
}

const pendingTrailingAnalysis = new Set<string>();

function scheduleTrailingAnalysis(dependencies: InterviewDependencies, projectId: string, stateVersion: number) {
  if (pendingTrailingAnalysis.has(projectId)) return;
  pendingTrailingAnalysis.add(projectId);
  const attempt = async (remaining: number) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    try {
      await runProjectAnalysis(dependencies, {
        projectId,
        idempotencyKey: `interview-analysis-${projectId}-trailing-${Date.now()}`,
      });
      await enqueueReportRefresh(dependencies.prisma, projectId, stateVersion);
      pendingTrailingAnalysis.delete(projectId);
    } catch (error) {
      if (error instanceof AppError && error.code === "ANALYSIS_IN_PROGRESS" && remaining > 1) {
        void attempt(remaining - 1);
      } else {
        pendingTrailingAnalysis.delete(projectId);
      }
    }
  };
  void attempt(6);
}

export async function submitInterviewResponse(
  dependencies: InterviewDependencies,
  input: {
    sessionId: string;
    userId: string;
    content: string;
    expectedStateVersion: number;
    questionId?: string;
    idempotencyKey: string;
    sourceChannel?: string;
  },
) {
  const requestHash = createHash("sha256")
    .update(
      JSON.stringify({
        content: input.content,
        questionId: input.questionId,
      }),
    )
    .digest("hex");
  const scope = `interview:response:${input.sessionId}`;
  const claimed = await claimResponse(dependencies.prisma, { ...input, scope, requestHash });
  if (claimed.completed) return claimed.response;
  const response = claimed.response as { id: string; questionId: string | null; sourceMessageId: string };
  try {
    const context = await dependencies.prisma.interviewSession.findUnique({
      where: { id: input.sessionId },
      include: { turns: { orderBy: { sequence: "desc" }, take: 10 } },
    });
    if (!context) throw new AppError("INTERVIEW_NOT_FOUND", "The requested interview could not be found.", 404);
    const questionRecord = response.questionId
      ? await dependencies.prisma.interviewQuestion.findUnique({ where: { id: response.questionId } })
      : null;
    const question = questionRecord?.question ?? "Please tell us more about this project requirement.";
    const requirements = await dependencies.prisma.requirement.findMany({
      where: { projectId: context.projectId },
      orderBy: { createdAt: "asc" },
      take: 30,
      select: { id: true, description: true, classification: true, unresolvedDecisions: true },
    });
    const recentSourceMessages = await dependencies.prisma.sourceMessage.findMany({
      where: { projectId: context.projectId },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { id: true, channel: true, content: true },
    });
    const providerStartedAt = Date.now();
    const interpretation = dependencies.provider.interpretInterview
      ? await dependencies.provider.interpretInterview({
          projectId: context.projectId,
          sessionId: input.sessionId,
          question,
          response: input.content,
          responseSourceMessageId: response.sourceMessageId,
          requirements,
          previousTurns: [...context.turns].reverse().map((turn) => ({ role: turn.role, content: turn.content })),
          recentSourceMessages: recentSourceMessages.reverse().map((message) => ({
            ...message,
            content: message.content.slice(0, 700),
          })),
        })
      : fallbackInterpretation();
    const providerMs = Date.now() - providerStartedAt;
    const parsed = InterviewInterpretationSchema.safeParse(interpretation);
    if (!parsed.success) throw new AIProviderError("INVALID_AI_OUTPUT", "The AI interview response was invalid.");
    const conversational = withAssistantMessage(parsed.data);
    await applyInterpretation(dependencies.prisma, input, response.id, response.sourceMessageId, conversational);
    const providerTelemetry = dependencies.provider.getLastInvocationTelemetry?.();
    return finalizeResponse(dependencies, { ...input, scope, requestHash }, conversational, response.id, {
      providerMs,
      contextMessages: recentSourceMessages.length,
      ...(providerTelemetry ? { providerTelemetry } : {}),
    });
  } catch (error) {
    await markResponseFailed(dependencies.prisma, response.id, scope, input.idempotencyKey, error);
    if (error instanceof AppError) throw error;
    if (error instanceof AIProviderError)
      throw new AppError(
        error.code,
        error.message,
        error.code === "AI_TIMEOUT" || error.code === "AI_UNAVAILABLE" || error.code === "AI_QUOTA_EXCEEDED"
          ? 503
          : 502,
      );
    throw error;
  }
}

export async function pauseInterview(
  prisma: PrismaClient,
  input: { sessionId: string; userId: string; expectedStateVersion: number; reason: string },
) {
  return updateInterviewState(prisma, {
    ...input,
    status: "PAUSED",
    pausedReason: input.reason,
    action: "INTERVIEW_PAUSED",
  });
}

export async function resumeInterview(
  prisma: PrismaClient,
  input: { sessionId: string; userId: string; expectedStateVersion: number },
) {
  return updateInterviewState(prisma, { ...input, status: "ACTIVE", pausedReason: null, action: "INTERVIEW_RESUMED" });
}

export async function requestHumanReview(
  prisma: PrismaClient,
  input: { sessionId: string; userId: string; expectedStateVersion: number; reason: string },
) {
  return updateInterviewState(prisma, {
    ...input,
    status: "NEEDS_HUMAN_REVIEW",
    pausedReason: input.reason,
    action: "INTERVIEW_HUMAN_REVIEW_REQUESTED",
  });
}

export async function completeInterview(
  prisma: PrismaClient,
  input: { sessionId: string; userId: string; expectedStateVersion: number },
) {
  const projectId = await prisma.$transaction(async (transaction) => {
    const session = await transaction.interviewSession.findUnique({ where: { id: input.sessionId } });
    if (!session) throw new AppError("INTERVIEW_NOT_FOUND", "The requested interview could not be found.", 404);
    ensureStateVersion(session.stateVersion, input.expectedStateVersion);
    if (session.status !== "ACTIVE") throw new AppError("INTERVIEW_NOT_ACTIVE", "This interview is not active.", 409);
    await transaction.interviewSession.update({
      where: { id: input.sessionId },
      data: { status: "COMPLETED", stateVersion: { increment: 1 } },
    });
    await transaction.auditEvent.create({
      data: {
        projectId: session.projectId,
        actorId: input.userId,
        action: "INTERVIEW_COMPLETED",
        metadata: { sessionId: input.sessionId },
      },
    });
    return session.projectId;
  });
  const report = await enqueueReportRefresh(prisma, projectId, input.expectedStateVersion + 1);
  return { session: await getInterviewView(prisma, input.sessionId), report };
}

export async function skipInterviewQuestion(
  prisma: PrismaClient,
  input: { sessionId: string; userId: string; expectedStateVersion: number; reason: string },
) {
  await prisma.$transaction(async (transaction) => {
    const session = await transaction.interviewSession.findUnique({ where: { id: input.sessionId } });
    if (!session) throw new AppError("INTERVIEW_NOT_FOUND", "The requested interview could not be found.", 404);
    ensureStateVersion(session.stateVersion, input.expectedStateVersion);
    const question = await transaction.interviewQuestion.findFirst({
      where: { sessionId: input.sessionId, status: "OPEN" },
      orderBy: { sequence: "asc" },
    });
    if (!question) throw new AppError("INTERVIEW_QUESTION_NOT_FOUND", "There is no open interview question.", 409);
    let clarificationId = question.clarificationId;
    if (!clarificationId) {
      const openClarifications = await transaction.clarification.findMany({
        where: { projectId: session.projectId, status: "OPEN" },
        select: { id: true, question: true },
      });
      const existingClarification = openClarifications.find((c) =>
        isSemanticallySimilarQuestion(c.question, question.question),
      );
      if (existingClarification) {
        clarificationId = existingClarification.id;
      } else {
        let analysisRun = await transaction.analysisRun.findFirst({
          where: { projectId: session.projectId },
          orderBy: { createdAt: "desc" },
          select: { id: true },
        });
        if (!analysisRun) {
          analysisRun = await transaction.analysisRun.create({
            data: {
              projectId: session.projectId,
              status: "SUCCEEDED",
              model: "clarification-skip",
              requestHash: `skip-${question.id}`,
              idempotencyKey: `skip-${question.id}`,
              completedAt: new Date(),
            },
            select: { id: true },
          });
        }
        const createdClarification = await transaction.clarification.create({
          data: {
            projectId: session.projectId,
            analysisRunId: analysisRun.id,
            question: question.question,
            priority: question.priority,
            status: "OPEN",
          },
        });
        clarificationId = createdClarification.id;
      }
    }
    await transaction.interviewQuestion.update({
      where: { id: question.id },
      data: { status: "SKIPPED", skipReason: input.reason, clarificationId },
    });
    await transaction.interviewSession.update({
      where: { id: input.sessionId },
      data: { stateVersion: { increment: 1 } },
    });
    await transaction.auditEvent.create({
      data: {
        projectId: session.projectId,
        actorId: input.userId,
        action: "INTERVIEW_QUESTION_SKIPPED",
        metadata: { sessionId: input.sessionId, questionId: question.id, reason: input.reason },
      },
    });
    return session.projectId;
  });
  await ensureNextQuestion(prisma, input.sessionId);
  return getInterviewView(prisma, input.sessionId);
}

async function claimResponse(
  prisma: PrismaClient,
  input: {
    sessionId: string;
    userId: string;
    content: string;
    expectedStateVersion: number;
    questionId?: string;
    idempotencyKey: string;
    sourceChannel?: string;
    scope: string;
    requestHash: string;
  },
) {
  const existing = await prisma.idempotencyRecord.findUnique({
    where: { scope_key: { scope: input.scope, key: input.idempotencyKey } },
  });
  if (existing) {
    if (existing.requestHash !== input.requestHash)
      throw new AppError(
        "IDEMPOTENCY_KEY_CONFLICT",
        "The idempotency key was already used for different response content.",
        409,
      );
    const response = await prisma.interviewResponse.findUnique({
      where: { sessionId_idempotencyKey: { sessionId: input.sessionId, idempotencyKey: input.idempotencyKey } },
    });
    if (existing.status === "completed" && existing.response) return { completed: true, response: existing.response };
    if (response?.status === "FAILED") {
      await prisma.interviewResponse.update({
        where: { id: response.id },
        data: { status: "PROCESSING", errorCode: null },
      });
      return { completed: false, response };
    }
    throw new AppError("INTERVIEW_RESPONSE_IN_PROGRESS", "This interview response is already being processed.", 409);
  }
  try {
    return await prisma.$transaction(async (transaction) => {
      // A retry with a refreshed idempotency key may recover a provider-failed
      // turn only when its exact content/question hash matches. Reuse the
      // persisted source message and turn instead of writing duplicates.
      const failedEquivalent = await transaction.interviewResponse.findFirst({
        where: { sessionId: input.sessionId, requestHash: input.requestHash, status: "FAILED" },
        orderBy: { createdAt: "desc" },
      });
      if (failedEquivalent) {
        await transaction.idempotencyRecord.create({
          data: { key: input.idempotencyKey, scope: input.scope, requestHash: input.requestHash, status: "pending" },
        });
        const recovered = await transaction.interviewResponse.update({
          where: { id: failedEquivalent.id },
          data: { idempotencyKey: input.idempotencyKey, status: "PROCESSING", errorCode: null },
        });
        return { completed: false, response: recovered };
      }
      const session = await transaction.interviewSession.findUnique({ where: { id: input.sessionId } });
      if (!session) throw new AppError("INTERVIEW_NOT_FOUND", "The requested interview could not be found.", 404);
      ensureStateVersion(session.stateVersion, input.expectedStateVersion);
      const question = input.questionId
        ? await transaction.interviewQuestion.findFirst({
            where: { id: input.questionId, sessionId: input.sessionId, status: { in: ["OPEN", "SKIPPED"] } },
          })
        : await transaction.interviewQuestion.findFirst({
            where: { sessionId: input.sessionId, status: "OPEN" },
            orderBy: { sequence: "asc" },
          });
      if (input.questionId && !question)
        throw new AppError("INTERVIEW_QUESTION_NOT_FOUND", "The requested interview question could not be found.", 409);
      const canContinueDuringReview = session.status === "NEEDS_HUMAN_REVIEW";
      const canRevisitCompleted = session.status === "COMPLETED" && question?.status === "SKIPPED";
      if (session.status !== "ACTIVE" && !canContinueDuringReview && !canRevisitCompleted)
        throw new AppError("INTERVIEW_NOT_ACTIVE", "This interview is not accepting responses.", 409);
      if (question?.status === "SKIPPED")
        await transaction.interviewQuestion.update({
          where: { id: question.id },
          data: { status: "OPEN", skipReason: null },
        });
      const maxTurn = await transaction.interviewTurn.aggregate({
        where: { sessionId: input.sessionId },
        _max: { sequence: true },
      });
      const source = await transaction.sourceMessage.create({
        data: { projectId: session.projectId, content: input.content, channel: input.sourceChannel ?? "interview" },
      });
      const turn = await transaction.interviewTurn.create({
        data: {
          sessionId: input.sessionId,
          sequence: (maxTurn._max.sequence ?? 0) + 1,
          role: "CLIENT",
          content: input.content,
          sourceMessageId: source.id,
        },
      });
      await transaction.idempotencyRecord.create({
        data: { key: input.idempotencyKey, scope: input.scope, requestHash: input.requestHash, status: "pending" },
      });
      const response = await transaction.interviewResponse.create({
        data: {
          sessionId: input.sessionId,
          ...(question ? { questionId: question.id } : {}),
          turnId: turn.id,
          sourceMessageId: source.id,
          idempotencyKey: input.idempotencyKey,
          requestHash: input.requestHash,
          content: input.content,
          status: "PROCESSING",
        },
      });
      await transaction.interviewSession.update({
        where: { id: input.sessionId },
        data: { stateVersion: { increment: 1 } },
      });
      return { completed: false, response };
    });
  } catch (error) {
    if (isUniqueConstraint(error))
      throw new AppError("INTERVIEW_RESPONSE_IN_PROGRESS", "This interview response is already being processed.", 409);
    throw error;
  }
}

async function applyInterpretation(
  prisma: PrismaClient,
  input: { sessionId: string; userId: string },
  responseId: string,
  sourceMessageId: string,
  interpretation: InterviewInterpretation,
) {
  const session = await prisma.interviewSession.findUniqueOrThrow({ where: { id: input.sessionId } });
  for (const proposal of interpretation.requirementProposals) {
    const current = await prisma.requirement.findFirst({
      where: {
        id: proposal.requirementId,
        projectId: session.projectId,
      },
    });
    if (!current) continue;
    try {
      await reviseRequirement(prisma, {
        projectId: current.projectId,
        requirementId: current.id,
        userId: input.userId,
        revision: { ...proposal, expectedVersion: current.version },
      });
    } catch (error) {
      if (error instanceof AppError && error.code === "EVIDENCE_REQUIRED") {
        await reviseRequirement(prisma, {
          projectId: current.projectId,
          requirementId: current.id,
          userId: input.userId,
          revision: {
            ...proposal,
            classification: "UNCLEAR",
            unresolvedDecisions: [
              ...new Set([
                ...proposal.unresolvedDecisions,
                "AI-proposed confirmation lacked valid supporting evidence; review required.",
              ]),
            ],
            expectedVersion: current.version,
          },
        }).catch(() => undefined);
      }
      await prisma.auditEvent.create({
        data: {
          projectId: session.projectId,
          actorId: input.userId,
          action: "AI_PROPOSAL_QUARANTINED",
          metadata: {
            sessionId: input.sessionId,
            responseId,
            sourceMessageId,
            requirementId: current.id,
            reason: error instanceof Error ? error.message : String(error),
          },
        },
      });
    }
  }
  if (interpretation.intent === "CONTRADICTORY")
    await detectConflicts(prisma, { projectId: session.projectId, userId: input.userId });
  await recomputeBlockers(prisma, { projectId: session.projectId, userId: input.userId });
}

async function finalizeResponse(
  dependencies: InterviewDependencies,
  input: { sessionId: string; userId: string; idempotencyKey: string; scope: string; requestHash: string },
  interpretation: InterviewInterpretation,
  responseId: string,
  telemetry: { providerMs: number; contextMessages: number; providerTelemetry?: AIProviderInvocationTelemetry },
) {
  const { prisma } = dependencies;
  const result = await prisma.$transaction(async (transaction) => {
    const response = await transaction.interviewResponse.findUniqueOrThrow({ where: { id: responseId } });
    const session = await transaction.interviewSession.findUniqueOrThrow({ where: { id: input.sessionId } });
    const answeredQuestionRecord = response.questionId
      ? await transaction.interviewQuestion.findFirst({
          where: { id: response.questionId, sessionId: input.sessionId },
          select: { id: true, question: true, clarificationId: true },
        })
      : null;
    const substantivelyAnswered = Boolean(
      answeredQuestionRecord &&
      interpretation.answersCurrentQuestion &&
      isAnswerRelevantToClarification(answeredQuestionRecord.question, response.content),
    );
    if (answeredQuestionRecord && substantivelyAnswered) {
      const answeredQuestion = await transaction.interviewQuestion.update({
        where: { id: answeredQuestionRecord.id },
        data: { status: "ANSWERED", answeredAt: new Date() },
      });
      if (answeredQuestion.clarificationId) {
        const linked = await transaction.clarification.findFirst({
          where: { id: answeredQuestion.clarificationId, projectId: session.projectId, status: "OPEN" },
        });
        if (linked) {
          await transaction.clarification.update({
            where: { id: linked.id },
            data: { status: "RESOLVED" },
          });
          await transaction.auditEvent.create({
            data: {
              projectId: session.projectId,
              actorId: input.userId,
              action: "CLARIFICATION_RESOLVED",
              metadata: {
                clarificationId: linked.id,
                sourceMessageId: response.sourceMessageId,
                answer: response.content,
                reconciledFromInterviewQuestionId: answeredQuestion.id,
              },
            },
          });
        }
      }
    }
    const status: "ACTIVE" | "PAUSED" | "NEEDS_HUMAN_REVIEW" =
      interpretation.conversationAction === "PAUSE"
        ? "PAUSED"
        : interpretation.requiresHumanReview || interpretation.intent === "CONTRADICTORY"
          ? "NEEDS_HUMAN_REVIEW"
          : "ACTIVE";
    await transaction.interviewResponse.update({
      where: { id: responseId },
      data: {
        status: "PROCESSED",
        interpretation: interpretation as unknown as Prisma.InputJsonValue,
        processedAt: new Date(),
      },
    });
    const assistantReply = interpretation.assistantMessage?.trim();
    if (assistantReply) {
      const [maxTurn, latestTurn] = await Promise.all([
        transaction.interviewTurn.aggregate({ where: { sessionId: input.sessionId }, _max: { sequence: true } }),
        transaction.interviewTurn.findFirst({
          where: { sessionId: input.sessionId },
          orderBy: { sequence: "desc" },
          select: { role: true, content: true },
        }),
      ]);
      if (!(latestTurn?.role === "ASSISTANT" && latestTurn.content.trim() === assistantReply)) {
        await transaction.interviewTurn.create({
          data: {
            sessionId: input.sessionId,
            sequence: (maxTurn._max.sequence ?? 0) + 1,
            role: "ASSISTANT",
            content: assistantReply,
          },
        });
      }
    }
    await transaction.interviewSession.update({
      where: { id: input.sessionId },
      data: {
        status,
        pausedReason:
          status === "PAUSED"
            ? "The client requested a pause."
            : status === "NEEDS_HUMAN_REVIEW"
              ? "Human review is required for this response."
              : null,
        summary: { lastInterpretation: interpretation } as Prisma.InputJsonValue,
      },
    });
    await transaction.idempotencyRecord.update({
      where: { scope_key: { scope: input.scope, key: input.idempotencyKey } },
      data: { status: "completed", response: { responseId, status: "PROCESSED" } },
    });
    await transaction.auditEvent.create({
      data: {
        projectId: session.projectId,
        actorId: input.userId,
        action: "INTERVIEW_RESPONSE_PROCESSED",
        metadata: { sessionId: input.sessionId, responseId, intent: interpretation.intent },
      },
    });
    await transaction.auditEvent.create({
      data: {
        projectId: session.projectId,
        actorId: input.userId,
        action: "INTERVIEW_PROVIDER_TIMING_RECORDED",
        metadata: {
          sessionId: input.sessionId,
          providerMs: telemetry.providerMs,
          contextMessages: telemetry.contextMessages,
          attempts: telemetry.providerTelemetry?.attempts,
          providerOutcome: telemetry.providerTelemetry?.outcome,
          usage: telemetry.providerTelemetry?.usage,
        },
      },
    });
    return { projectId: session.projectId };
  });
  if (
    interpretation.nextQuestion &&
    result.projectId &&
    interpretation.conversationAction === "ASK_QUESTION" &&
    interpretation.intent !== "CONTRADICTORY" &&
    !interpretation.requiresHumanReview
  )
    await createQuestionIfRelevant(
      prisma,
      input.sessionId,
      interpretation.nextQuestion.question,
      interpretation.nextQuestion.priority,
      interpretation.nextQuestion.requirementIds[0],
    );
  else if (
    interpretation.conversationAction === "ASK_QUESTION" &&
    interpretation.intent !== "CONTRADICTORY" &&
    !interpretation.requiresHumanReview
  )
    await ensureNextQuestion(prisma, input.sessionId);
  let session = await getInterviewView(prisma, input.sessionId);
  const runInBackground =
    dependencies.backgroundAnalysis ?? (process.env.NODE_ENV !== "test" && process.env.VITEST !== "true");
  let analysisStatus: "SUCCEEDED" | "FAILED" | "IN_PROGRESS" = "SUCCEEDED";
  let report: Awaited<ReturnType<typeof enqueueReportRefresh>> | null = null;

  const runDownstream = async () => {
    try {
      await runProjectAnalysis(dependencies, {
        projectId: result.projectId,
        idempotencyKey: `interview-analysis-${input.sessionId}-${session.stateVersion}`,
      });
    } catch (error) {
      if (error instanceof AppError && error.code === "ANALYSIS_IN_PROGRESS") {
        scheduleTrailingAnalysis(dependencies, result.projectId, session.stateVersion);
      } else {
        throw error;
      }
    }
    if (interpretation.intent !== "CONTRADICTORY" && !interpretation.requiresHumanReview) {
      await ensureNextQuestion(prisma, input.sessionId);
    }
    return enqueueReportRefresh(prisma, result.projectId, session.stateVersion);
  };

  if (runInBackground) {
    analysisStatus = "IN_PROGRESS";
    setImmediate(() => {
      void runDownstream().catch((error) => {
        console.warn(
          "[interview] Background downstream analysis failed:",
          error instanceof Error ? error.message : error,
        );
      });
    });
  } else {
    try {
      report = await runDownstream();
      session = await getInterviewView(prisma, input.sessionId);
    } catch (error) {
      analysisStatus = error instanceof AppError && error.code === "ANALYSIS_IN_PROGRESS" ? "IN_PROGRESS" : "FAILED";
      report = await enqueueReportRefresh(prisma, result.projectId, session.stateVersion);
    }
  }

  const requirements = await prisma.requirement.findMany({
    where: { projectId: result.projectId },
    orderBy: { createdAt: "asc" },
    include: { evidence: true },
  });
  return {
    session,
    response: { id: responseId, status: "PROCESSED", interpretation },
    requirements,
    report,
    analysisStatus,
  };
}

export function withAssistantMessage(interpretation: InterviewInterpretation): InterviewInterpretation {
  if (interpretation.assistantMessage) return interpretation;
  const question = interpretation.nextQuestion?.question;
  const prefix =
    interpretation.intent === "CONTRADICTORY"
      ? "Thanks for clarifying. I noticed this may conflict with an earlier project detail, so I’ll keep it for review."
      : interpretation.intent === "UNRELATED"
        ? "I can help with the project scope. Let’s bring this back to the build so I can guide you properly."
        : interpretation.intent === "UNCLEAR"
          ? "Thanks for explaining that. I want to make sure I capture it correctly."
          : "Thanks, that helps me understand the project better.";
  return {
    ...interpretation,
    assistantMessage:
      question && interpretation.conversationAction === "ASK_QUESTION" ? `${prefix} ${question}` : prefix,
  };
}

export async function ensureNextQuestion(prisma: PrismaClient, sessionId: string) {
  const session = await prisma.interviewSession.findUnique({ where: { id: sessionId } });
  if (!session || session.status !== "ACTIVE") return;
  const open = await prisma.interviewQuestion.findFirst({ where: { sessionId, status: "OPEN" } });
  if (open) return;
  const candidate = await chooseQuestion(prisma, session.projectId, sessionId);
  if (candidate)
    await createQuestionIfRelevant(
      prisma,
      sessionId,
      candidate.question,
      candidate.priority,
      candidate.requirementId,
      candidate.clarificationId,
    );
}

async function chooseQuestion(prisma: PrismaClient, projectId: string, sessionId: string) {
  const [clarifications, requirements, questions, sourceMessages] = await Promise.all([
    prisma.clarification.findMany({ where: { projectId, status: "OPEN" }, orderBy: { createdAt: "asc" } }),
    prisma.requirement.findMany({ where: { projectId }, orderBy: { createdAt: "asc" } }),
    prisma.interviewQuestion.findMany({
      where: { sessionId },
      select: { clarificationId: true, requirementId: true, question: true },
    }),
    prisma.sourceMessage.findMany({
      where: { projectId },
      orderBy: { createdAt: "asc" },
      take: 30,
      select: { content: true },
    }),
  ]);
  const usedClarifications = new Set(questions.map((question) => question.clarificationId).filter(Boolean));
  const clarification = clarifications
    .filter((item) => !usedClarifications.has(item.id))
    .sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority])[0];
  if (clarification)
    return { question: clarification.question, priority: clarification.priority, clarificationId: clarification.id };
  const usedRequirements = new Set(questions.map((question) => question.requirementId).filter(Boolean));
  const unresolved = requirements.find(
    (item) =>
      !usedRequirements.has(item.id) &&
      (item.classification !== "CONFIRMED" ||
        item.validationStatus !== "VALID" ||
        (Array.isArray(item.unresolvedDecisions) && item.unresolvedDecisions.length > 0)),
  );
  if (unresolved) {
    const decision = Array.isArray(unresolved.unresolvedDecisions) ? unresolved.unresolvedDecisions[0] : undefined;
    return {
      question: typeof decision === "string" ? decision : `Please clarify the requirement: ${unresolved.description}`,
      priority: "HIGH" as const,
      requirementId: unresolved.id,
    };
  }

  const source = sourceMessages
    .map((message) => message.content)
    .join(" ")
    .toLowerCase();
  const askedTopics = new Set(questions.map((question) => questionTopic(question.question)).filter(Boolean));
  const candidates: Array<{ topic: QuestionTopic; relevant: boolean; question: string }> = [
    {
      topic: "timeline",
      relevant:
        /jaldi|soon|urgent|asap|launch|deadline|ready|deliver/.test(source) &&
        !/\b\d+\s*(day|days|week|weeks|month|months)\b|\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/.test(source),
      question: "When do you need the first usable version ready? An exact date or a rough number of days is enough.",
    },
    {
      topic: "payment",
      relevant:
        /e-?commerce|shop|store|product|order|sell/.test(source) &&
        !/payment|upi|card|cash on delivery|cod|razorpay|stripe/.test(source),
      question: "How should customers pay: online payment, cash on delivery, or both?",
    },
    {
      topic: "admin",
      relevant:
        /e-?commerce|shop|store|product|order|sell/.test(source) &&
        !/admin|dashboard|manage products|inventory|catalog/.test(source),
      question: "Who will add products and manage orders after the store goes live?",
    },
    {
      topic: "audience",
      relevant: !/customer|user|buyer|visitor|client|seller/.test(source),
      question: "Who is the main audience for this project?",
    },
  ];
  const next = candidates.find((candidate) => candidate.relevant && !askedTopics.has(candidate.topic));
  return next ? { question: next.question, priority: "MEDIUM" as const } : undefined;
}

type QuestionTopic = "timeline" | "payment" | "admin" | "audience" | "scope";

export function questionTopic(question: string): QuestionTopic | undefined {
  const normalized = question.toLowerCase();
  if (/when|deadline|date|ready|launch|how many days|how soon|timeline/.test(normalized)) return "timeline";
  if (/pay|payment|upi|card|cash on delivery|cod|razorpay|stripe/.test(normalized)) return "payment";
  if (/admin|dashboard|manage|product|inventory|catalog|orders/.test(normalized)) return "admin";
  if (/audience|customer|user|buyer|visitor|seller|who will use/.test(normalized)) return "audience";
  if (/scope|include|exclude|first version|must have|out of scope/.test(normalized)) return "scope";
  return undefined;
}

export function isSemanticallyDuplicateQuestion(first: string, second: string): boolean {
  const firstTopic = questionTopic(first);
  return firstTopic !== undefined && firstTopic === questionTopic(second);
}

async function createQuestionIfRelevant(
  prisma: PrismaClient,
  sessionId: string,
  question: string,
  priority: "HIGH" | "MEDIUM" | "LOW",
  requirementId?: string,
  clarificationId?: string,
) {
  const existingOpen = await prisma.interviewQuestion.findFirst({ where: { sessionId, status: "OPEN" } });
  if (existingOpen) return existingOpen;
  const duplicate = await prisma.interviewQuestion.findFirst({
    where: { sessionId, question, status: { not: "SKIPPED" } },
  });
  if (duplicate) return duplicate;
  const existingTopic = questionTopic(question);
  if (existingTopic) {
    const topicDuplicate = await prisma.interviewQuestion.findMany({
      where: { sessionId, status: { not: "SKIPPED" } },
      select: { id: true, question: true },
    });
    const semanticDuplicate = topicDuplicate.find((item) => isSemanticallyDuplicateQuestion(item.question, question));
    if (semanticDuplicate) return prisma.interviewQuestion.findUniqueOrThrow({ where: { id: semanticDuplicate.id } });
  }
  return prisma.$transaction(async (transaction) => {
    const maxQuestion = await transaction.interviewQuestion.aggregate({
      where: { sessionId },
      _max: { sequence: true },
    });
    const maxTurn = await transaction.interviewTurn.aggregate({ where: { sessionId }, _max: { sequence: true } });
    const created = await transaction.interviewQuestion.create({
      data: {
        sessionId,
        sequence: (maxQuestion._max.sequence ?? 0) + 1,
        question,
        priority,
        ...(requirementId ? { requirementId } : {}),
        ...(clarificationId ? { clarificationId } : {}),
      },
    });
    const latestTurn = await transaction.interviewTurn.findFirst({
      where: { sessionId },
      orderBy: { sequence: "desc" },
      select: { role: true, content: true },
    });
    const alreadyShownInLatestAssistant =
      latestTurn?.role === "ASSISTANT" &&
      (latestTurn.content.trim() === question.trim() || latestTurn.content.includes(question.trim()));
    if (!alreadyShownInLatestAssistant) {
      await transaction.interviewTurn.create({
        data: { sessionId, sequence: (maxTurn._max.sequence ?? 0) + 1, role: "ASSISTANT", content: question },
      });
    }
    return created;
  });
}

async function updateInterviewState(
  prisma: PrismaClient,
  input: {
    sessionId: string;
    userId: string;
    expectedStateVersion: number;
    status: "ACTIVE" | "PAUSED" | "NEEDS_HUMAN_REVIEW";
    pausedReason: string | null;
    action: string;
  },
) {
  await prisma.$transaction(async (transaction) => {
    const session = await transaction.interviewSession.findUnique({ where: { id: input.sessionId } });
    if (!session) throw new AppError("INTERVIEW_NOT_FOUND", "The requested interview could not be found.", 404);
    ensureStateVersion(session.stateVersion, input.expectedStateVersion);
    await transaction.interviewSession.update({
      where: { id: input.sessionId },
      data: { status: input.status, pausedReason: input.pausedReason, stateVersion: { increment: 1 } },
    });
    await transaction.auditEvent.create({
      data: {
        projectId: session.projectId,
        actorId: input.userId,
        action: input.action,
        metadata: { sessionId: input.sessionId },
      },
    });
  });
  return getInterviewView(prisma, input.sessionId);
}

async function markResponseFailed(
  prisma: PrismaClient,
  responseId: string,
  scope: string,
  key: string,
  error: unknown,
) {
  const code =
    error instanceof AIProviderError
      ? error.code
      : error instanceof AppError
        ? error.code
        : "INTERVIEW_PROCESSING_FAILED";
  await prisma
    .$transaction([
      prisma.interviewResponse.update({ where: { id: responseId }, data: { status: "FAILED", errorCode: code } }),
      prisma.idempotencyRecord.update({
        where: { scope_key: { scope, key } },
        data: { status: "failed", response: { responseId, status: "FAILED", errorCode: code } },
      }),
    ])
    .catch(() => undefined);
}

function ensureStateVersion(actual: number, expected: number) {
  if (actual !== expected)
    throw new AppError("INTERVIEW_STATE_CONFLICT", "The interview changed before this action was saved.", 409);
}

function fallbackInterpretation(): InterviewInterpretation {
  return {
    intent: "UNCLEAR",
    summary: "The response needs clarification.",
    assistantMessage: "Thanks for sharing that. Could you tell me a little more about the project requirement?",
    requirementProposals: [],
    nextQuestion: null,
    conversationAction: "ASK_QUESTION",
    answersCurrentQuestion: true,
    requiresHumanReview: false,
  };
}

function isUniqueConstraint(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
