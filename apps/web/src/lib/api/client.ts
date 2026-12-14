import { clientEnv } from "@/config/env";
import { ClarivoApiError, isBackendErrorPayload } from "./errors";

const CSRF_COOKIE_NAME = "clarivo_csrf";
const REAL_DEV_CSRF_COOKIE_NAME = "clarivo_developer_csrf";
const REAL_CLIENT_CSRF_COOKIE_NAME = "clarivo_client_csrf";
const DEMO_DEV_CSRF_COOKIE_NAME = "clarivo_demo_dev_csrf";
const DEMO_CLIENT_CSRF_COOKIE_NAME = "clarivo_demo_client_csrf";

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
  rawBody?: BodyInit;
  headers?: Record<string, string>;
  idempotencyKey?: string;
  signal?: AbortSignal;
  includeCsrf?: boolean;
  timeoutMs?: number;
}

const DEFAULT_REQUEST_TIMEOUT_MS = 65_000;

export function resolveRequestUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  if (typeof window !== "undefined") {
    try {
      const targetOrigin = new URL(clientEnv.apiBaseUrl).origin;
      if (targetOrigin !== window.location.origin) {
        return normalizedPath;
      }
    } catch {
      return normalizedPath;
    }
  }
  return `${clientEnv.apiBaseUrl.replace(/\/$/, "")}${normalizedPath}`;
}

export async function apiRequest<TResponse>(path: string, options: ApiRequestOptions = {}): Promise<TResponse> {
  const method = options.method ?? "GET";
  const url = resolveRequestUrl(path);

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

  let portalCsrfCookieName = CSRF_COOKIE_NAME;
  if (headers["X-Clarivo-Portal"] === "developer") {
    portalCsrfCookieName = readBrowserCookie(REAL_DEV_CSRF_COOKIE_NAME)
      ? REAL_DEV_CSRF_COOKIE_NAME
      : DEMO_DEV_CSRF_COOKIE_NAME;
  } else if (headers["X-Clarivo-Portal"] === "client") {
    portalCsrfCookieName = readBrowserCookie(REAL_CLIENT_CSRF_COOKIE_NAME)
      ? REAL_CLIENT_CSRF_COOKIE_NAME
      : DEMO_CLIENT_CSRF_COOKIE_NAME;
  }
  if (typeof window !== "undefined") {
    const pathname = window.location.pathname;
    const search = new URLSearchParams(window.location.search);
    const loginRole = search.get("role")?.toLowerCase();
    const nextPath = search.get("next") ?? "";
    const loginPortal =
      loginRole === "client" || nextPath === "/client" || nextPath.startsWith("/client/")
        ? "client"
        : loginRole === "developer" || nextPath === "/dashboard" || nextPath.startsWith("/dashboard/")
          ? "developer"
          : null;
    if (
      pathname.startsWith("/dashboard") ||
      ((pathname === "/login" || pathname === "/signup") && loginPortal === "developer")
    ) {
      headers["X-Clarivo-Portal"] = "developer";
      portalCsrfCookieName = readBrowserCookie(REAL_DEV_CSRF_COOKIE_NAME)
        ? REAL_DEV_CSRF_COOKIE_NAME
        : DEMO_DEV_CSRF_COOKIE_NAME;
    } else if (
      pathname.startsWith("/client") ||
      pathname.startsWith("/connect-developer") ||
      pathname.startsWith("/accept-invite") ||
      ((pathname === "/login" || pathname === "/signup") && loginPortal === "client")
    ) {
      headers["X-Clarivo-Portal"] = "client";
      portalCsrfCookieName = readBrowserCookie(REAL_CLIENT_CSRF_COOKIE_NAME)
        ? REAL_CLIENT_CSRF_COOKIE_NAME
        : DEMO_CLIENT_CSRF_COOKIE_NAME;
    }
  }

  const isMutation = method !== "GET";
  if (isMutation && options.includeCsrf !== false) {
    const csrfToken =
      readBrowserCookie(portalCsrfCookieName) ??
      (headers["X-Clarivo-Portal"] ? undefined : readBrowserCookie(CSRF_COOKIE_NAME));
    if (csrfToken) {
      headers["X-CSRF-Token"] = csrfToken;
    }
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const timeoutController = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => timeoutController.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      timeoutController.abort();
    } else {
      options.signal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }
  const timer =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          timeoutController.abort();
        }, timeoutMs)
      : null;

  let response: Response;
  let payload: unknown = null;
  try {
    const init: RequestInit = {
      method,
      credentials: "include",
      headers,
      ...(options.rawBody !== undefined
        ? { body: options.rawBody }
        : options.body !== undefined
          ? { body: JSON.stringify(options.body) }
          : {}),
      signal: timeoutController.signal,
    };
    response = await fetch(url, init);
    payload = await readApiPayload(response);

    if (
      isMutation &&
      options.includeCsrf !== false &&
      response.status === 403 &&
      isBackendErrorPayload(payload) &&
      payload.error.code === "CSRF_TOKEN_INVALID"
    ) {
      const refreshHeaders: Record<string, string> = { Accept: "application/json" };
      if (headers["X-Clarivo-Portal"]) refreshHeaders["X-Clarivo-Portal"] = headers["X-Clarivo-Portal"];
      const refresh = await fetch(resolveRequestUrl("/api/v1/auth/csrf"), {
        method: "GET",
        credentials: "include",
        headers: refreshHeaders,
        signal: timeoutController.signal,
      });
      const refreshed = refresh.ok ? await readApiPayload(refresh) : null;
      if (
        refreshed &&
        typeof refreshed === "object" &&
        "csrfToken" in refreshed &&
        typeof refreshed.csrfToken === "string" &&
        refreshed.csrfToken.length > 0
      ) {
        response = await fetch(url, {
          ...init,
          headers: { ...headers, "X-CSRF-Token": refreshed.csrfToken },
        });
        payload = await readApiPayload(response);
      }
    }
  } catch (err) {
    if (timedOut) {
      throw new ClarivoApiError({
        status: 408,
        code: "REQUEST_TIMEOUT",
        message: "The request timed out while waiting for CLARIVO. Please retry.",
      });
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
    options.signal?.removeEventListener("abort", onExternalAbort);
  }

  if (response.status === 204) return undefined as TResponse;

  if (!response.ok) {
    if (isBackendErrorPayload(payload)) {
      if (response.status === 403 && typeof window !== "undefined") {
        const pathname = window.location.pathname;
        if (payload.error.code === "DEVELOPER_PORTAL_ROLE_REQUIRED" && pathname.startsWith("/dashboard")) {
          window.location.replace("/client/entry");
        } else if (payload.error.code === "CLIENT_PORTAL_ROLE_REQUIRED" && pathname.startsWith("/client")) {
          window.location.replace("/dashboard");
        }
      }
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

async function readApiPayload(response: Response): Promise<unknown> {
  if (response.status === 204) return null;
  const contentType = response.headers.get("content-type") ?? "";
  return contentType.includes("application/json") ? response.json() : null;
}
