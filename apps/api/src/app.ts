import express, { type Express } from "express";
import { errorHandler } from "./http/errors.js";
import { requestId } from "./http/request-id.js";
import { healthRouter } from "./http/routes/health.js";
import { authRouter } from "./http/routes/auth.js";
import { projectsRouter } from "./http/routes/projects.js";
import { createPrismaClient } from "./infrastructure/prisma.js";
import { analysisRouter } from "./http/routes/analysis.js";
import type { AIProvider } from "./integrations/ai/provider.js";
import { GeminiProvider } from "./integrations/ai/gemini.js";
import { loadEnv } from "./config/env.js";
import { egrrRouter } from "./http/routes/egrr.js";
import { interviewRouter } from "./http/routes/interview.js";
import { agreementRouter } from "./http/routes/agreement.js";
import { telegramRouter } from "./http/routes/telegram.js";
import { intakeRouter } from "./http/routes/intake.js";
import { reportsRouter } from "./http/routes/reports.js";
import { demoRouter } from "./http/routes/demo.js";
import { technicalPlanningRouter } from "./http/routes/technical-planning.js";
import { analystRouter } from "./http/routes/analyst.js";
import { invitationsRouter } from "./http/routes/invitations.js";
import { connectionsRouter } from "./http/routes/connections.js";
import { scopeChangesRouter } from "./http/routes/scope-changes.js";
import { executionPlanningRouter } from "./http/routes/execution-planning.js";
import { speechRouter } from "./http/routes/speech.js";
import { GroqWhisperProvider } from "./integrations/speech/groq-whisper.js";
import type { SpeechToTextProvider } from "./integrations/speech/provider.js";
import { billingRouter } from "./http/routes/billing.js";

export function createApp(
  options: {
    prisma?: ReturnType<typeof createPrismaClient>;
    aiProvider?: AIProvider;
    speechProvider?: SpeechToTextProvider;
  } = {},
): Express {
  const prisma = options.prisma ?? createPrismaClient();
  const env = loadEnv();
  const provider = options.aiProvider ?? new GeminiProvider(env);
  const speechProvider =
    options.speechProvider ??
    new GroqWhisperProvider(
      env,
      provider.transcribeSpeechAudio ? (input) => provider.transcribeSpeechAudio!(input) : undefined,
      provider.transliterateSpeechText ? (input) => provider.transliterateSpeechText!(input) : undefined,
    );
  const app = express();
  app.locals.prisma = prisma;
  app.locals.provider = provider;
  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUST_PROXY === "true");
  app.use(requestId);
  app.use("/api/v1/billing/webhook", express.raw({ type: "application/json", limit: "64kb" }));
  app.use(express.json({ limit: "256kb" }));
  const origins = env.CORS_ORIGINS.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.use((request, response, next) => {
    const origin = request.header("origin");
    if (origin && origins.includes(origin)) {
      response.setHeader("Access-Control-Allow-Origin", origin);
      response.setHeader("Access-Control-Allow-Credentials", "true");
      response.setHeader("Vary", "Origin");
      response.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, X-CSRF-Token, Idempotency-Key, X-Clarivo-Portal, X-Clarivo-Invitation-Exchange, X-Clarivo-Connection-Exchange, X-Clarivo-Intake-Link-Exchange, X-Audio-Duration-Ms, X-Transcription-Language",
      );
      response.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    }
    if (request.method === "OPTIONS") return response.status(204).send();
    next();
  });
  app.use(healthRouter({ prisma }));
  app.use(demoRouter({ prisma, secureCookies: env.NODE_ENV === "production" }));
  app.use(authRouter({ prisma, secureCookies: env.NODE_ENV === "production" }));
  app.use(billingRouter({ prisma, env }));
  app.use(speechRouter({ prisma, provider: speechProvider, timeoutMs: env.GROQ_STT_TIMEOUT_MS }));
  app.use(invitationsRouter({ prisma, secureCookies: env.NODE_ENV === "production" }));
  app.use(
    connectionsRouter({
      prisma,
      secureCookies: env.NODE_ENV === "production",
      excludedDirectoryUserIds: env.DIRECTORY_EXCLUDED_USER_IDS.split(",")
        .map((id) => id.trim())
        .filter(Boolean),
    }),
  );
  app.use(scopeChangesRouter({ prisma, provider }));
  app.use(projectsRouter({ prisma, provider }));
  app.use(analysisRouter({ prisma, provider, model: env.GEMINI_MODEL }));
  app.use(technicalPlanningRouter({ prisma, provider, model: env.GEMINI_MODEL }));
  app.use(executionPlanningRouter({ prisma, provider, model: env.GEMINI_MODEL }));
  app.use(analystRouter({ prisma, provider, model: env.GEMINI_MODEL }));
  app.use(egrrRouter({ prisma, provider, model: env.GEMINI_MODEL }));
  app.use(interviewRouter({ prisma, provider, model: env.GEMINI_MODEL }));
  app.use(agreementRouter({ prisma }));
  app.use(telegramRouter({ prisma, env, provider }));
  app.use(
    intakeRouter({ prisma, provider, model: env.GEMINI_MODEL, env, secureCookies: env.NODE_ENV === "production" }),
  );
  app.use(reportsRouter({ prisma }));
  app.use((_request, response) =>
    response.status(404).json({
      error: { code: "NOT_FOUND", message: "Route not found.", requestId: response.getHeader("x-request-id") },
    }),
  );
  app.use(errorHandler);
  return app;
}
