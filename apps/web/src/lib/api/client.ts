import { clientEnv } from "@/config/env";
import { ClarivoApiError, isBackendErrorPayload } from "./errors";
import { getDemoClientView, getDemoIntake, demoActions, demoProject, demoUser, isDemoModeActive, saveDemoState } from "@/lib/demo/data";
import type { ClientRequirement } from "./client-portal";

const CSRF_COOKIE_NAME = "clarivo_csrf";

function readBrowserCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const cookies = document.cookie ? document.cookie.split(";") : [];
  for (const rawCookie of cookies) {
    const [cookieName, ...rest] = rawCookie.trim().split("=");
    if (cookieName === name) {
      return decodeURIComponent(rest.join("="));
    }
  }
  return undefined;
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  idempotencyKey?: string;
  signal?: AbortSignal;
  includeCsrf?: boolean;
}

export async function apiRequest<TResponse>(path: string, options: ApiRequestOptions = {}): Promise<TResponse> {
  const method = options.method ?? "GET";
  // Development fixture mode is opted into with NEXT_PUBLIC_CLARIVO_TEST_FIXTURES.
  // Never let requests from a fixture-backed client page reach the configured API.
  if (isDemoModeActive()) {
    let session = getDemoIntake();
    if (path === "/api/v1/auth/me") return { user: demoUser } as TResponse;
    if (path === "/api/v1/projects" && method === "GET") return { projects: [demoProject] } as TResponse;
    if (path === "/api/v1/projects" && method === "POST") return { project: demoProject } as TResponse;
    if (path.endsWith("/client-view")) return getDemoClientView() as TResponse;
    if (path.endsWith("/actions")) return { actions: demoActions } as TResponse;
    if (path.endsWith("/interviews/active")) return { session: session.session } as TResponse;
    if (path.endsWith("/history")) return {
      sessionId: session.sessionId, status: session.session.status,
      turns: session.messages.map((message, index) => ({ ...message, sequence: index + 1, sourceMessageId: message.id })),
      questions: [], remainingCriticalBlockers: 2, summary: {},
    } as TResponse;
    if (path.endsWith("/interviews") && method === "POST") return { session: session.session } as TResponse;
    if (path.includes("/responses") && method === "POST") return {
      session: session.session,
      response: { id: `demo-response-${Date.now()}`, status: "ACCEPTED", interpretation: {
        intent: "ANSWER", summary: "Demo response captured locally.",
        assistantMessage: "I’ve added that to the UrbanWear project notes. We can refine the shipping and return details as you go.",
      } },
      requirements: session.requirements, report: session.report,
    } as TResponse;
    if (method !== "GET") {
      const view = getDemoClientView();
      if (path.includes("/approval/client")) {
        const body = options.body as { decision?: "APPROVED" | "REJECTED"; reason?: string } | undefined;
        const decision = body?.decision ?? "APPROVED";
        const timestamp = new Date().toISOString();
        const decisions = [...(view.agreement?.decisions ?? []).filter((item) => item.party !== "CLIENT"), {
          id: `demo-client-decision-${Date.now()}`, party: "CLIENT" as const, decision,
          snapshotVersion: 1, reason: body?.reason ?? null, actorId: demoUser.id, createdAt: timestamp,
        }];
        const developerApproved = decisions.some((item) => item.party === "DEVELOPER" && item.decision === "APPROVED");
        const updatedView = { ...view, agreement: view.agreement ? {
          ...view.agreement, decisions,
          status: decision === "REJECTED" ? "REJECTED" as const : developerApproved ? "APPROVED" as const : "PARTIALLY_APPROVED" as const,
        } : null };
        saveDemoState({ clientView: updatedView });
        return { agreement: updatedView.agreement } as TResponse;
      }
      if (path.includes("/clarifications/")) {
        const clarificationId = decodeURIComponent(path.split("/").at(-1) ?? "");
        const body = options.body as { status?: string; answer?: string } | undefined;
        const updatedView = { ...view, clarifications: view.clarifications.map((item) => item.id === clarificationId
          ? { ...item, status: body?.status === "DISMISSED" ? "DISMISSED" as const : "RESOLVED" as const, answer: body?.answer ?? null }
          : item) };
        saveDemoState({ clientView: updatedView });
        return { clarification: updatedView.clarifications.find((item) => item.id === clarificationId) } as TResponse;
      }
      if (path.includes("/requirements/")) {
        const requirementId = decodeURIComponent(path.split("/").at(-2) ?? "");
        const body = options.body as { description?: string; classification?: string } | undefined;
        const requirements = view.requirements.map((item) => {
          if (item.id !== requirementId) return item;
          const classification: ClientRequirement["classification"] =
            body?.classification === "CONFIRMED" || body?.classification === "SUGGESTED"
              ? body.classification
              : "UNCLEAR";
          return {
            ...item,
            description: body?.description ?? item.description,
            classification,
            version: item.version + 1,
            updatedAt: new Date().toISOString(),
          };
        });
        const updatedView = { ...view, requirements };
        saveDemoState({ clientView: updatedView });
        return { requirement: requirements.find((item) => item.id === requirementId) } as TResponse;
      }
      if (path.includes("/complete")) {
        session = { ...session, session: { ...session.session, status: "COMPLETED" } };
        saveDemoState({ intake: session });
        return { session: session.session, report: session.report } as TResponse;
      }
      if (path.includes("/skip")) {
        session = { ...session, session: { ...session.session, currentQuestion: null, stateVersion: session.session.stateVersion + 1 } };
        saveDemoState({ intake: session });
        return session.session as TResponse;
      }
      return {} as TResponse;
    }
    return {} as TResponse;
  }
  const url = `${clientEnv.apiBaseUrl.replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`;

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.headers ?? {}),
  };

  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (options.idempotencyKey) {
    headers["Idempotency-Key"] = options.idempotencyKey;
  }

  const isMutation = method !== "GET";
  if (isMutation && options.includeCsrf !== false) {
    const csrfToken = readBrowserCookie(CSRF_COOKIE_NAME);
    if (csrfToken) {
      headers["X-CSRF-Token"] = csrfToken;
    }
  }

  const response = await fetch(url, {
    method,
    credentials: "include",
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    ...(options.signal ? { signal: options.signal } : {}),
  });

  if (response.status === 204) {
    return undefined as TResponse;
  }

  let payload: unknown = null;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    payload = await response.json();
  }

  if (!response.ok) {
    if (isBackendErrorPayload(payload)) {
      throw new ClarivoApiError({
        status: response.status,
        code: payload.error.code,
        message: payload.error.message,
        requestId: payload.error.requestId,
      });
    }

    throw new ClarivoApiError({
      status: response.status,
      code: "HTTP_ERROR",
      message: `Request failed with status ${response.status}.`,
    });
  }

  return payload as TResponse;
}
