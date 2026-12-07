import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { TelegramWebhookUpdateSchema } from "@clarivo/contracts";
import type { Env } from "../config/env.js";
import { AppError } from "../http/errors.js";
import {
  completeInterview,
  createInterviewSession,
  ensureNextQuestion,
  getInterviewView,
  pauseInterview,
  resumeInterview,
  skipInterviewQuestion,
  submitInterviewResponse,
} from "../application/interview.js";
import type { AIProvider } from "./ai/provider.js";

type TelegramUpdate = ReturnType<typeof TelegramWebhookUpdateSchema.parse>;
const TELEGRAM_MAX_PROCESSING_ATTEMPTS = 3;
const TELEGRAM_STALE_AFTER_MS = 60_000;

export interface TelegramBotClient {
  sendMessage(chatId: string, text: string): Promise<void>;
}

export interface TelegramBotStatus {
  configured: boolean;
  mode: "webhook" | "polling";
  webhookConfigured: boolean;
  bot: { id: number; username: string | null; firstName: string } | null;
}

export async function getTelegramBotStatus(
  env: Pick<Env, "TELEGRAM_BOT_TOKEN" | "TELEGRAM_MODE" | "TELEGRAM_WEBHOOK_URL" | "TELEGRAM_API_TIMEOUT_MS">,
): Promise<TelegramBotStatus> {
  if (!env.TELEGRAM_BOT_TOKEN) {
    return {
      configured: false,
      mode: env.TELEGRAM_MODE,
      webhookConfigured: Boolean(env.TELEGRAM_WEBHOOK_URL),
      bot: null,
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.TELEGRAM_API_TIMEOUT_MS);
  try {
    const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/getMe`, {
      signal: controller.signal,
    });
    const body = (await response.json()) as {
      ok?: boolean;
      result?: { id: number; username?: string; first_name: string };
    };
    if (!response.ok || !body.ok || !body.result)
      throw new AppError("TELEGRAM_STATUS_UNAVAILABLE", "Telegram bot status is unavailable.", 503);
    return {
      configured: true,
      mode: env.TELEGRAM_MODE,
      webhookConfigured: Boolean(env.TELEGRAM_WEBHOOK_URL),
      bot: { id: body.result.id, username: body.result.username ?? null, firstName: body.result.first_name },
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("TELEGRAM_STATUS_UNAVAILABLE", "Telegram bot status is unavailable.", 503);
  } finally {
    clearTimeout(timer);
  }
}

export interface TelegramPollingClient extends TelegramBotClient {
  getUpdates(offset: number | undefined, timeoutSeconds: number, signal: AbortSignal): Promise<TelegramUpdate[]>;
}

export class TelegramApiClient implements TelegramPollingClient {
  constructor(
    private readonly token: string,
    private readonly timeoutMs: number,
    private readonly maxAttempts: number,
  ) {}

  async sendMessage(chatId: string, text: string): Promise<void> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        const response = await fetch(`https://api.telegram.org/bot${this.token}/sendMessage`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, text }),
          signal: controller.signal,
        });
        const payload = (await response.json()) as { ok?: boolean };
        if (response.ok && payload.ok) return;
        throw new Error("TELEGRAM_API_ERROR");
      } catch (error) {
        lastError = error;
        if (attempt < this.maxAttempts) await new Promise((resolve) => setTimeout(resolve, 100 * attempt));
      } finally {
        clearTimeout(timer);
      }
    }
    void lastError;
    throw new AppError("TELEGRAM_DELIVERY_FAILED", "Telegram could not receive the message.", 503);
  }

  async getUpdates(offset: number | undefined, timeoutSeconds: number, signal: AbortSignal): Promise<TelegramUpdate[]> {
    const query = new URLSearchParams({
      timeout: String(timeoutSeconds),
      allowed_updates: JSON.stringify(["message"]),
    });
    if (offset !== undefined) query.set("offset", String(offset));
    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      try {
        const response = await fetch(`https://api.telegram.org/bot${this.token}/getUpdates?${query}`, { signal });
        const payload = (await response.json()) as { ok?: boolean; result?: unknown };
        if (!response.ok || payload.ok !== true || !Array.isArray(payload.result))
          throw new Error("TELEGRAM_API_ERROR");
        const updates = payload.result
          .map((item) => TelegramWebhookUpdateSchema.safeParse(item))
          .filter((item): item is { success: true; data: TelegramUpdate } => item.success)
          .map((item) => item.data);
        return updates;
      } catch (error) {
        if (signal.aborted) throw error;
        if (attempt < this.maxAttempts) await new Promise((resolve) => setTimeout(resolve, 100 * attempt));
      }
    }
    throw new AppError("TELEGRAM_POLL_FAILED", "Telegram updates could not be retrieved.", 503);
  }
}

export function createTelegramClient(
  env: Pick<Env, "TELEGRAM_BOT_TOKEN" | "TELEGRAM_API_TIMEOUT_MS" | "TELEGRAM_MAX_ATTEMPTS">,
): TelegramBotClient | undefined {
  return env.TELEGRAM_BOT_TOKEN
    ? new TelegramApiClient(env.TELEGRAM_BOT_TOKEN, env.TELEGRAM_API_TIMEOUT_MS, env.TELEGRAM_MAX_ATTEMPTS)
    : undefined;
}

export type TelegramPollingLogger = Pick<Console, "info" | "warn">;

export class TelegramPollingRunner {
  private stopped = false;
  private offset: number | undefined;
  private activeRequest: AbortController | undefined;

  constructor(
    private readonly client: TelegramPollingClient,
    private readonly processUpdate: (update: TelegramUpdate) => Promise<unknown>,
    private readonly timeoutSeconds: number,
    private readonly intervalMs: number,
    private readonly logger: TelegramPollingLogger = console,
  ) {}

  async start(): Promise<void> {
    this.logger.info("Telegram polling started.");
    while (!this.stopped) {
      this.activeRequest = new AbortController();
      try {
        const updates = await this.client.getUpdates(this.offset, this.timeoutSeconds, this.activeRequest.signal);
        for (const update of updates) {
          if (this.stopped) break;
          try {
            await this.processUpdate(update);
          } catch (error) {
            this.logger.warn(`Telegram update ${update.update_id} was persisted for recovery.`);
            void error;
          }
          // Telegram's offset can advance after durable persistence. Recovery
          // reclaims failed/stale rows from PostgreSQL after a restart.
          this.offset = update.update_id + 1;
        }
      } catch (error) {
        if (!this.stopped) this.logger.warn("Telegram polling request failed; retrying.");
        void error;
      } finally {
        this.activeRequest = undefined;
      }
      if (!this.stopped) await new Promise((resolve) => setTimeout(resolve, this.intervalMs));
    }
    this.logger.info("Telegram polling stopped.");
  }

  stop(): void {
    this.stopped = true;
    this.activeRequest?.abort();
  }
}

export function createTelegramPollingRunner(
  prisma: PrismaClient,
  provider: AIProvider,
  env: Pick<
    Env,
    | "TELEGRAM_BOT_TOKEN"
    | "TELEGRAM_API_TIMEOUT_MS"
    | "TELEGRAM_MAX_ATTEMPTS"
    | "TELEGRAM_POLL_TIMEOUT_SEC"
    | "TELEGRAM_POLL_INTERVAL_MS"
    | "TELEGRAM_WEBHOOK_URL"
    | "GEMINI_MODEL"
  >,
  logger?: TelegramPollingLogger,
): TelegramPollingRunner | undefined {
  if (!env.TELEGRAM_BOT_TOKEN) return undefined;
  if (env.TELEGRAM_WEBHOOK_URL)
    throw new AppError("TELEGRAM_MODE_CONFLICT", "Polling requires an empty webhook URL.", 409);
  const client = new TelegramApiClient(env.TELEGRAM_BOT_TOKEN, env.TELEGRAM_API_TIMEOUT_MS, env.TELEGRAM_MAX_ATTEMPTS);
  return new TelegramPollingRunner(
    client,
    (update) => processTelegramUpdate(prisma, client, provider, update, env.GEMINI_MODEL),
    env.TELEGRAM_POLL_TIMEOUT_SEC,
    env.TELEGRAM_POLL_INTERVAL_MS,
    logger,
  );
}

export async function createTelegramLinkToken(
  prisma: PrismaClient,
  input: { projectId: string; actorId: string; clientUserId: string },
) {
  const membership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId: input.projectId, userId: input.clientUserId } },
  });
  if (!membership || membership.role !== "CLIENT")
    throw new AppError("INVALID_TELEGRAM_CLIENT", "The Telegram link must target an authorized client member.", 422);
  const rawToken = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
  const tokenHash = hashToken(rawToken);
  const token = await prisma.$transaction(async (transaction) => {
    await transaction.telegramLinkToken.updateMany({
      where: { projectId: input.projectId, clientUserId: input.clientUserId, usedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    const created = await transaction.telegramLinkToken.create({
      data: { projectId: input.projectId, clientUserId: input.clientUserId, tokenHash, expiresAt },
    });
    await transaction.auditEvent.create({
      data: {
        projectId: input.projectId,
        actorId: input.actorId,
        action: "TELEGRAM_LINK_TOKEN_CREATED",
        metadata: { clientUserId: input.clientUserId },
      },
    });
    return created;
  });
  return { token: rawToken, expiresAt: token.expiresAt };
}

export async function createIntakeTelegramLinkToken(
  prisma: PrismaClient,
  input: { projectId: string; ownerUserId: string; intakeSessionId: string },
) {
  const rawToken = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
  const tokenHash = hashToken(rawToken);
  const token = await prisma.$transaction(async (transaction) => {
    await transaction.telegramLinkToken.updateMany({
      where: { projectId: input.projectId, clientUserId: input.ownerUserId, usedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    const created = await transaction.telegramLinkToken.create({
      data: { projectId: input.projectId, clientUserId: input.ownerUserId, tokenHash, expiresAt },
    });
    await transaction.auditEvent.create({
      data: {
        projectId: input.projectId,
        actorId: input.ownerUserId,
        action: "PUBLIC_INTAKE_TELEGRAM_LINK_CREATED",
        metadata: { intakeSessionId: input.intakeSessionId },
      },
    });
    return created;
  });
  return { token: rawToken, expiresAt: token.expiresAt };
}

export async function listTelegramConnections(prisma: PrismaClient, projectId: string) {
  return prisma.telegramConnection.findMany({
    where: { projectId },
    select: {
      id: true,
      projectId: true,
      clientUserId: true,
      telegramChatId: true,
      status: true,
      createdAt: true,
      revokedAt: true,
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function revokeTelegramConnection(
  prisma: PrismaClient,
  input: { projectId: string; connectionId: string; actorId: string },
) {
  const connection = await prisma.telegramConnection.findFirst({
    where: { id: input.connectionId, projectId: input.projectId },
  });
  if (!connection) throw new AppError("TELEGRAM_CONNECTION_NOT_FOUND", "The Telegram connection was not found.", 404);
  const result = await prisma.$transaction(async (transaction) => {
    const updated = await transaction.telegramConnection.update({
      where: { id: connection.id },
      data: { status: "REVOKED", revokedAt: new Date() },
    });
    await transaction.auditEvent.create({
      data: {
        projectId: input.projectId,
        actorId: input.actorId,
        action: "TELEGRAM_CONNECTION_REVOKED",
        metadata: { connectionId: connection.id },
      },
    });
    return updated;
  });
  return result;
}

export async function claimTelegramUpdate(
  prisma: PrismaClient,
  raw: unknown,
): Promise<{ duplicate: true } | { duplicate: false; update: TelegramUpdate }> {
  const parsed = TelegramWebhookUpdateSchema.safeParse(raw);
  if (!parsed.success) throw new AppError("TELEGRAM_UPDATE_INVALID", "The Telegram update format is invalid.", 400);
  const update = parsed.data;
  const existing = await prisma.telegramUpdate.findUnique({ where: { updateId: update.update_id } });
  if (existing?.status === "PROCESSED") return { duplicate: true };
  if (existing?.status === "PROCESSING") {
    const stale = existing.receivedAt.getTime() < Date.now() - TELEGRAM_STALE_AFTER_MS;
    if (!stale || existing.attempts >= TELEGRAM_MAX_PROCESSING_ATTEMPTS) return { duplicate: true };
    const reclaimed = await prisma.telegramUpdate.updateMany({
      where: {
        updateId: update.update_id,
        status: "PROCESSING",
        receivedAt: { lt: new Date(Date.now() - TELEGRAM_STALE_AFTER_MS) },
        attempts: { lt: TELEGRAM_MAX_PROCESSING_ATTEMPTS },
      },
      data: { receivedAt: new Date(), attempts: { increment: 1 }, errorCode: null, payload: raw as object },
    });
    return reclaimed.count === 1 ? { duplicate: false, update } : { duplicate: true };
  }
  if (existing?.status === "FAILED") {
    if (existing.attempts >= TELEGRAM_MAX_PROCESSING_ATTEMPTS || !isRetryableTelegramError(existing.errorCode))
      return { duplicate: true };
    const reclaimed = await prisma.telegramUpdate.updateMany({
      where: { updateId: update.update_id, status: "FAILED", attempts: { lt: TELEGRAM_MAX_PROCESSING_ATTEMPTS } },
      data: {
        status: "PROCESSING",
        receivedAt: new Date(),
        attempts: { increment: 1 },
        errorCode: null,
        payload: raw as object,
      },
    });
    return reclaimed.count === 1 ? { duplicate: false, update } : { duplicate: true };
  }
  try {
    await prisma.telegramUpdate.create({ data: { updateId: update.update_id, payload: raw as object, attempts: 1 } });
  } catch (error) {
    if (isUnique(error)) return { duplicate: true };
    throw error;
  }
  return { duplicate: false, update };
}

export async function recoverTelegramUpdates(
  prisma: PrismaClient,
  bot: TelegramBotClient,
  provider: AIProvider,
  model = "gemini-2.5-flash",
  logger: TelegramPollingLogger = console,
) {
  const candidates = await prisma.telegramUpdate.findMany({
    where: {
      OR: [
        { status: "FAILED", attempts: { lt: TELEGRAM_MAX_PROCESSING_ATTEMPTS } },
        {
          status: "PROCESSING",
          receivedAt: { lt: new Date(Date.now() - TELEGRAM_STALE_AFTER_MS) },
          attempts: { lt: TELEGRAM_MAX_PROCESSING_ATTEMPTS },
        },
      ],
    },
    orderBy: { receivedAt: "asc" },
    take: 20,
  });
  let recovered = 0;
  for (const candidate of candidates) {
    const claimed = await claimTelegramUpdate(prisma, candidate.payload);
    if (claimed.duplicate) continue;
    recovered += 1;
    try {
      await executeClaimedTelegramUpdate(prisma, bot, provider, claimed.update, model);
    } catch (error) {
      logger.warn(`Telegram update ${candidate.updateId} recovery failed.`);
      void error;
    }
  }
  return recovered;
}

export async function executeClaimedTelegramUpdate(
  prisma: PrismaClient,
  bot: TelegramBotClient,
  provider: AIProvider,
  update: TelegramUpdate,
  model = "gemini-2.5-flash",
) {
  try {
    const result = await processNewUpdate(prisma, bot, provider, update, model);
    await prisma.telegramUpdate.update({
      where: { updateId: update.update_id },
      data: {
        status: "PROCESSED",
        processedAt: new Date(),
        ...(result.connectionId ? { connectionId: result.connectionId } : {}),
      },
    });
    return { duplicate: false, ...result };
  } catch (error) {
    await prisma.telegramUpdate
      .update({
        where: { updateId: update.update_id },
        data: { status: "FAILED", errorCode: error instanceof AppError ? error.code : "TELEGRAM_PROCESSING_FAILED" },
      })
      .catch(() => undefined);
    throw error;
  }
}

export async function processTelegramUpdate(
  prisma: PrismaClient,
  bot: TelegramBotClient,
  provider: AIProvider,
  raw: unknown,
  model = "gemini-2.5-flash",
) {
  const claimed = await claimTelegramUpdate(prisma, raw);
  if (claimed.duplicate) return { duplicate: true };
  return executeClaimedTelegramUpdate(prisma, bot, provider, claimed.update, model);
}

async function processNewUpdate(
  prisma: PrismaClient,
  bot: TelegramBotClient,
  provider: AIProvider,
  update: TelegramUpdate,
  model: string,
) {
  const message = update.message;
  if (!message?.text) return { connectionId: undefined };
  const chatId = String(message.chat.id);
  const text = message.text.trim();
  if (text.startsWith("/start ")) {
    try {
      const { connection, projectName } = await linkChat(
        prisma,
        update.update_id,
        chatId,
        message.from?.id,
        text.slice(7).trim(),
      );
      const session = await activeInterview(prisma, connection.projectId, connection.clientUserId);
      await deliver(
        prisma,
        bot,
        connection.id,
        chatId,
        session.currentQuestion
          ? `Hi, I’m CLARIVO, an AI Business Analyst. You’re connected to "${projectName}". ${session.currentQuestion.question}`
          : `Hi, I’m CLARIVO, an AI Business Analyst. You’re connected to "${projectName}". Tell me what you want to build.`,
      );
      return { connectionId: connection.id };
    } catch (error) {
      const msg =
        error instanceof AppError && error.code === "TELEGRAM_CHAT_ALREADY_LINKED"
          ? "This Telegram chat is already linked to another project member."
          : "This Telegram link is invalid, already used, or expired. Please request a fresh connection link from CLARIVO.";
      await bot.sendMessage(chatId, msg);
      return { connectionId: undefined };
    }
  }
  const connection = await prisma.telegramConnection.findFirst({
    where: { telegramChatId: chatId, status: "ACTIVE" },
    orderBy: { updatedAt: "desc" },
    include: { project: { select: { name: true } } },
  });
  if (text === "/start") {
    if (!connection) {
      await bot.sendMessage(
        chatId,
        "This Telegram chat is not linked to a CLARIVO project yet. Open your CLARIVO Client Portal and tap 'Continue on Telegram' to connect.",
      );
      return { connectionId: undefined };
    }
    const session = await activeInterview(prisma, connection.projectId, connection.clientUserId);
    await deliver(
      prisma,
      bot,
      connection.id,
      chatId,
      session.currentQuestion
        ? `You’re connected to "${connection.project.name}". ${session.currentQuestion.question}`
        : `You’re connected to "${connection.project.name}". Send your project details anytime, or use /help for commands.`,
    );
    return { connectionId: connection.id };
  }
  if (!connection) {
    await bot.sendMessage(
      chatId,
      "This Telegram chat is not linked to a CLARIVO project. Ask the project owner for a new link.",
    );
    return { connectionId: undefined };
  }
  if (text === "/stop") {
    await revokeTelegramConnection(prisma, {
      projectId: connection.projectId,
      connectionId: connection.id,
      actorId: connection.clientUserId,
    });
    await bot.sendMessage(chatId, `Telegram access has been revoked for "${connection.project.name}".`);
    return { connectionId: connection.id };
  }
  const session = await activeInterview(prisma, connection.projectId, connection.clientUserId);
  if (text === "/status") {
    const openClarifications = await prisma.clarification.count({
      where: { projectId: connection.projectId, status: "OPEN" },
    });
    const questionLine = session.currentQuestion
      ? session.currentQuestion.question
      : session.status === "COMPLETED"
        ? "None (discovery is complete — view your brief and report in CLARIVO)"
        : session.status === "PAUSED"
          ? "Paused (send /resume to continue)"
          : "None (send /complete to finish discovery or share more details)";
    await deliver(
      prisma,
      bot,
      connection.id,
      chatId,
      `Project: ${connection.project.name}\nInterview status: ${session.status}\nPending clarifications: ${openClarifications}\nReadiness blockers: ${session.remainingCriticalBlockers}\nCurrent question: ${questionLine}`,
    );
    return { connectionId: connection.id };
  }
  if (text === "/skip") {
    try {
      await ensureNextQuestion(prisma, session.id);
      const refreshed = await getInterviewView(prisma, session.id);
      const skipped = await skipInterviewQuestion(prisma, {
        sessionId: session.id,
        userId: connection.clientUserId,
        expectedStateVersion: refreshed.stateVersion,
        reason: "Skipped from Telegram.",
      });
      await deliver(
        prisma,
        bot,
        connection.id,
        chatId,
        skipped.currentQuestion
          ? `Got it — I’ve marked that as a pending clarification so we can revisit it later. Next question: ${skipped.currentQuestion.question}`
          : "Got it — I’ve marked that as a pending clarification so you can revisit it later in CLARIVO. Send another detail or use /complete when you’re done.",
      );
    } catch (error) {
      await deliver(
        prisma,
        bot,
        connection.id,
        chatId,
        error instanceof AppError && error.code === "INTERVIEW_QUESTION_NOT_FOUND"
          ? "There is no open question to skip right now. Share your next requirement or send /complete."
          : error instanceof AppError && error.code === "INTERVIEW_STATE_CONFLICT"
            ? "This interview changed in another session. Please send /skip again."
            : "I couldn’t skip that question right now. Please try again.",
      );
    }
    return { connectionId: connection.id };
  }
  if (text === "/complete") {
    try {
      await completeInterview(prisma, {
        sessionId: session.id,
        userId: connection.clientUserId,
        expectedStateVersion: session.stateVersion,
      });
      await deliver(
        prisma,
        bot,
        connection.id,
        chatId,
        `Discovery for "${connection.project.name}" is now complete! Your requirements, clarifications, and report are ready in the CLARIVO portal.`,
      );
    } catch (error) {
      await deliver(
        prisma,
        bot,
        connection.id,
        chatId,
        error instanceof AppError && error.code === "INTERVIEW_NOT_ACTIVE"
          ? session.status === "COMPLETED"
            ? `Discovery for "${connection.project.name}" is already complete. View your brief and report in CLARIVO.`
            : "This interview is currently paused. Send /resume first to continue, or unpause before completing."
          : error instanceof AppError && error.code === "INTERVIEW_STATE_CONFLICT"
            ? "This interview changed in another session. Please send /complete again."
            : "I couldn’t complete the discovery session right now. Please try again.",
      );
    }
    return { connectionId: connection.id };
  }
  if (text === "/pause") {
    try {
      await pauseInterview(prisma, {
        sessionId: session.id,
        userId: connection.clientUserId,
        expectedStateVersion: session.stateVersion,
        reason: "Client requested a pause from Telegram.",
      });
      await deliver(
        prisma,
        bot,
        connection.id,
        chatId,
        "No problem — I’ll pause here. Send /resume whenever you’re ready.",
      );
    } catch (error) {
      await deliver(
        prisma,
        bot,
        connection.id,
        chatId,
        error instanceof AppError && error.code === "INTERVIEW_STATE_CONFLICT"
          ? "This interview changed in another session. Please try /pause again."
          : "I couldn’t pause the interview right now. Please try again.",
      );
    }
    return { connectionId: connection.id };
  }
  if (text === "/resume") {
    try {
      let resumed = await resumeInterview(prisma, {
        sessionId: session.id,
        userId: connection.clientUserId,
        expectedStateVersion: session.stateVersion,
      });
      if (!resumed.currentQuestion) {
        await ensureNextQuestion(prisma, session.id);
        resumed = await getInterviewView(prisma, session.id);
      }
      await deliver(
        prisma,
        bot,
        connection.id,
        chatId,
        resumed.currentQuestion
          ? `Welcome back — we can continue. ${resumed.currentQuestion.question}`
          : "Welcome back — tell me when you’re ready to continue, or send /complete if discovery is finished.",
      );
    } catch (error) {
      await deliver(
        prisma,
        bot,
        connection.id,
        chatId,
        error instanceof AppError && error.code === "INTERVIEW_STATE_CONFLICT"
          ? "This interview changed in another session. Please try /resume again."
          : "I couldn’t resume the interview right now. Please try again.",
      );
    }
    return { connectionId: connection.id };
  }
  if (text === "/help") {
    await deliver(
      prisma,
      bot,
      connection.id,
      chatId,
      "Send your project details naturally. Commands: /status (active project), /skip (skip current question), /complete (finish discovery), /pause, /resume, or /stop (unlink Telegram).",
    );
    return { connectionId: connection.id };
  }
  try {
    const result = (await submitInterviewResponse(
      { prisma, provider, model },
      {
        sessionId: session.id,
        userId: connection.clientUserId,
        content: text,
        expectedStateVersion: session.stateVersion,
        idempotencyKey: `telegram-update-${update.update_id}`,
        sourceChannel: "telegram",
      },
    )) as {
      session: { status: string; currentQuestion: { question: string } | null };
      response?: {
        interpretation?: { assistantMessage?: string; conversationAction?: string };
      };
    };
    const interpretation = result.response?.interpretation;
    const generatedMessage = interpretation?.assistantMessage;
    const followUpQuestion = result.session.currentQuestion?.question;
    const conversationalReply =
      generatedMessage && followUpQuestion && !/[?？]/.test(generatedMessage)
        ? `${generatedMessage}\n\nNext question: ${followUpQuestion}`
        : generatedMessage && !followUpQuestion && !/[?？]/.test(generatedMessage)
          ? `${generatedMessage} Share any additional details or send /complete when you’re ready to finish discovery.`
          : generatedMessage;
    const reply =
      result.session.status === "NEEDS_HUMAN_REVIEW"
        ? "Thanks, I’ve recorded that. It may conflict with an earlier detail, so a project analyst will review it before we continue."
        : (conversationalReply ??
          followUpQuestion ??
          "Thanks, I’ve recorded that. I’ll keep the project details ready for your review.");
    await deliver(prisma, bot, connection.id, chatId, reply);
  } catch (error) {
    const message =
      error instanceof AppError && error.code === "INTERVIEW_STATE_CONFLICT"
        ? "This interview changed. Please send your answer again."
        : "Your response could not be processed yet. Please try again later.";
    await deliver(prisma, bot, connection.id, chatId, message);
  }
  return { connectionId: connection.id };
}

async function linkChat(
  prisma: PrismaClient,
  updateId: number,
  chatId: string,
  telegramUserId: number | undefined,
  token: string,
) {
  const linked = await prisma.$transaction(async (transaction) => {
    const link = await transaction.telegramLinkToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { project: { select: { name: true } } },
    });
    if (!link || link.usedAt || link.revokedAt || link.expiresAt <= new Date())
      throw new AppError("TELEGRAM_LINK_INVALID", "This Telegram link is invalid or expired.", 403);
    const existingChat = await transaction.telegramConnection.findUnique({
      where: { projectId_telegramChatId: { projectId: link.projectId, telegramChatId: chatId } },
    });
    if (existingChat && existingChat.clientUserId !== link.clientUserId)
      throw new AppError(
        "TELEGRAM_CHAT_ALREADY_LINKED",
        "This Telegram chat is linked to another project member.",
        409,
      );
    const connection = await transaction.telegramConnection.upsert({
      where: { projectId_clientUserId: { projectId: link.projectId, clientUserId: link.clientUserId } },
      create: {
        projectId: link.projectId,
        clientUserId: link.clientUserId,
        telegramChatId: chatId,
        telegramUserId: telegramUserId?.toString() ?? null,
      },
      update: {
        telegramChatId: chatId,
        telegramUserId: telegramUserId?.toString() ?? null,
        status: "ACTIVE",
        revokedAt: null,
        updatedAt: new Date(),
      },
    });
    await transaction.telegramLinkToken.update({ where: { id: link.id }, data: { usedAt: new Date() } });
    await transaction.auditEvent.create({
      data: {
        projectId: link.projectId,
        actorId: link.clientUserId,
        action: "TELEGRAM_CHAT_LINKED",
        metadata: { connectionId: connection.id, updateId },
      },
    });
    return { connection, projectName: link.project.name };
  });
  return linked;
}

async function activeInterview(prisma: PrismaClient, projectId: string, clientUserId: string) {
  const existing = await prisma.interviewSession.findFirst({
    where: { projectId, clientUserId, status: { in: ["ACTIVE", "PAUSED", "NEEDS_HUMAN_REVIEW"] } },
    orderBy: { updatedAt: "desc" },
  });
  if (existing) return getInterviewView(prisma, existing.id);

  // Public intake Telegram links bind to the project owner's userId without granting CLIENT membership;
  // resolve the active IntakeSession's InterviewSession so Website and Telegram share the same conversation.
  const membership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: clientUserId } },
    select: { role: true },
  });
  if (membership && membership.role !== "CLIENT") {
    const intake = await prisma.intakeSession.findFirst({
      where: {
        projectId,
        revokedAt: null,
        interviewSession: { status: { in: ["ACTIVE", "PAUSED", "NEEDS_HUMAN_REVIEW"] } },
      },
      orderBy: { createdAt: "desc" },
      select: { interviewSessionId: true },
    });
    if (intake) return getInterviewView(prisma, intake.interviewSessionId);
    const anyIntake = await prisma.intakeSession.findFirst({
      where: { projectId, revokedAt: null },
      orderBy: { createdAt: "desc" },
      select: { interviewSessionId: true },
    });
    if (anyIntake) return getInterviewView(prisma, anyIntake.interviewSessionId);
  }

  return createInterviewSession(prisma, { projectId, userId: clientUserId, role: "CLIENT" });
}

async function deliver(
  prisma: PrismaClient,
  bot: TelegramBotClient,
  connectionId: string,
  chatId: string,
  content: string,
) {
  const delivery = await prisma.telegramDelivery.create({
    data: { connectionId, telegramChatId: chatId, content, status: "FAILED", attempts: 1 },
  });
  try {
    await bot.sendMessage(chatId, content);
    await prisma.telegramDelivery.update({ where: { id: delivery.id }, data: { status: "SENT", sentAt: new Date() } });
  } catch {
    await prisma.telegramDelivery
      .update({ where: { id: delivery.id }, data: { lastError: "TELEGRAM_DELIVERY_FAILED" } })
      .catch(() => undefined);
    throw new AppError("TELEGRAM_DELIVERY_FAILED", "Telegram could not receive the message.", 503);
  }
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
function isUnique(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

function isRetryableTelegramError(errorCode: string | null): boolean {
  return (
    !errorCode || ["AI_TIMEOUT", "AI_UNAVAILABLE", "AI_QUOTA_EXCEEDED", "TELEGRAM_DELIVERY_FAILED"].includes(errorCode)
  );
}
