import { clientEnv } from "@/config/env";
import { ClarivoApiError, isBackendErrorPayload } from "./errors";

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

function resolveRequestUrl(path: string): string {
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
