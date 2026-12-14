import { CompleteInterviewSchema, PublicIntakeMessageSchema, PublicIntakeStartSchema } from "@clarivo/contracts";
import { apiRequest } from "./client";
import type { ClientViewResponse, InterviewSessionView, InterviewTurn } from "./client-portal";

export type PublicIntakeStartInput = (typeof PublicIntakeStartSchema)["_output"];
export type PublicIntakeMessageInput = (typeof PublicIntakeMessageSchema)["_output"];
export type CompleteInterviewInput = (typeof CompleteInterviewSchema)["_output"];

export const publicIntakeApi = {
  exchange: (token: string, exchangeId: string) =>
    apiRequest<{ exchangeId: string; expiresAt: string | null }>("/api/v1/public/intake/exchange", {
      method: "POST",
      body: { token, exchangeId },
      includeCsrf: false,
    }),
  start: (exchangeId: string, input: PublicIntakeStartInput, idempotencyKey: string) =>
    apiRequest<{ sessionToken: string; response: unknown }>("/api/v1/public/intake/start", {
      method: "POST",
      body: { ...input, exchangeId },
      headers: { "X-Clarivo-Intake-Link-Exchange": exchangeId },
      idempotencyKey,
      includeCsrf: false,
    }),
  session: (sessionId: string, sessionToken: string) =>
    apiRequest<{
      session: InterviewSessionView;
      projectName?: string;
      turns?: InterviewTurn[];
    }>(`/api/v1/public/intake/sessions/${encodeURIComponent(sessionId)}`, {
      headers: { "X-Clarivo-Intake-Session": sessionToken },
      includeCsrf: false,
    }),
  clientView: (sessionId: string, sessionToken: string) =>
    apiRequest<ClientViewResponse>(`/api/v1/public/intake/sessions/${encodeURIComponent(sessionId)}/client-view`, {
      headers: { "X-Clarivo-Intake-Session": sessionToken },
      includeCsrf: false,
    }),
  answerClarification: (sessionId: string, sessionToken: string, clarificationId: string, answer: string) =>
    apiRequest<unknown>(
      `/api/v1/public/intake/sessions/${encodeURIComponent(sessionId)}/clarifications/${encodeURIComponent(clarificationId)}`,
      {
        method: "POST",
        body: { answer },
        headers: { "X-Clarivo-Intake-Session": sessionToken },
        includeCsrf: false,
      },
    ),
  message: (sessionId: string, sessionToken: string, input: PublicIntakeMessageInput, idempotencyKey: string) =>
    apiRequest<unknown>(`/api/v1/public/intake/sessions/${encodeURIComponent(sessionId)}/messages`, {
      method: "POST",
      body: input,
      headers: { "X-Clarivo-Intake-Session": sessionToken },
      idempotencyKey,
      includeCsrf: false,
    }),
  skipQuestion: (sessionId: string, sessionToken: string, input: { reason: string; expectedStateVersion: number }) =>
    apiRequest<unknown>(`/api/v1/public/intake/sessions/${encodeURIComponent(sessionId)}/skip`, {
      method: "POST",
      body: input,
      headers: { "X-Clarivo-Intake-Session": sessionToken },
      includeCsrf: false,
    }),
  complete: (sessionId: string, sessionToken: string, input: CompleteInterviewInput) =>
    apiRequest<unknown>(`/api/v1/public/intake/sessions/${encodeURIComponent(sessionId)}/complete`, {
      method: "POST",
      body: input,
      headers: { "X-Clarivo-Intake-Session": sessionToken },
      includeCsrf: false,
    }),
  claim: (sessionId: string, sessionToken: string, redirectTo?: string) =>
    apiRequest<{
      claimed: boolean;
      projectId: string;
      interviewSessionId: string;
      role?: "CLIENT";
      redirectTo?: string;
    }>(`/api/v1/public/intake/sessions/${encodeURIComponent(sessionId)}/claim`, {
      method: "POST",
      body: redirectTo ? { redirectTo } : {},
      headers: { "X-Clarivo-Intake-Session": sessionToken },
    }),
  telegramLinkFromToken: (exchangeId: string, idempotencyKey: string, projectName?: string) =>
    apiRequest<{
      sessionToken: string;
      project: { id: string; name?: string };
      session: InterviewSessionView;
      telegram: { token: string; expiresAt: string; botUsername: string; deepLink: string };
    }>("/api/v1/public/intake/telegram-link", {
      method: "POST",
      body: projectName ? { projectName } : {},
      headers: { "X-Clarivo-Intake-Link-Exchange": exchangeId },
      idempotencyKey,
      includeCsrf: false,
    }),
  telegramLinkFromSession: (sessionId: string, sessionToken: string) =>
    apiRequest<{
      project: { id: string };
      session: InterviewSessionView;
      telegram: { token: string; expiresAt: string; botUsername: string; deepLink: string };
    }>(`/api/v1/public/intake/sessions/${encodeURIComponent(sessionId)}/telegram-link`, {
      method: "POST",
      body: {},
      headers: { "X-Clarivo-Intake-Session": sessionToken },
      includeCsrf: false,
    }),
} as const;
