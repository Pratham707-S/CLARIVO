import { CompleteInterviewSchema, PublicIntakeMessageSchema, PublicIntakeStartSchema } from "@clarivo/contracts";
import { apiRequest } from "./client";

export type PublicIntakeStartInput = (typeof PublicIntakeStartSchema)["_output"];
export type PublicIntakeMessageInput = (typeof PublicIntakeMessageSchema)["_output"];
export type CompleteInterviewInput = (typeof CompleteInterviewSchema)["_output"];

export const publicIntakeApi = {
  start: (linkToken: string, input: PublicIntakeStartInput, idempotencyKey: string) =>
    apiRequest<{ sessionToken: string; response: unknown }>(
      `/api/v1/public/intake/${encodeURIComponent(linkToken)}/start`,
      {
        method: "POST",
        body: input,
        idempotencyKey,
        includeCsrf: false,
      },
    ),
  session: (sessionId: string, sessionToken: string) =>
    apiRequest<{ session: unknown }>(`/api/v1/public/intake/sessions/${encodeURIComponent(sessionId)}`, {
      headers: { "X-Clarivo-Intake-Session": sessionToken },
      includeCsrf: false,
    }),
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
} as const;
