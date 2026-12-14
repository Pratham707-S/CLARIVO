import type { NextRequest } from "next/server";

const FORWARDED_REQUEST_HEADERS = [
  "content-type",
  "accept",
  "cookie",
  "x-csrf-token",
  "idempotency-key",
  "x-clarivo-intake-session",
  "x-clarivo-invitation-exchange",
  "x-clarivo-connection-exchange",
  "x-clarivo-intake-link-exchange",
  "x-clarivo-portal",
];

export function getBackendOrigin(env: Record<string, string | undefined> = process.env): string {
  // The Next server handles /api/v1 through this proxy. Falling back to the
  // frontend origin recursively calls the same route until the request stalls.
  const raw = env.NEXT_PUBLIC_API_BASE_URL?.trim() || "http://127.0.0.1:4000";
  return raw.replace(/\/$/, "");
}

function adaptSetCookieForOrigin(rawCookie: string, isHttpLocal: boolean): string {
  let updated = rawCookie.replace(/;\s*Domain=[^;]+/gi, "");
  if (isHttpLocal) {
    updated = updated.replace(/;\s*Secure/gi, "");
  }
  return updated;
}

/**
 * Preserve each upstream cookie across runtimes whose Fetch Headers do not
 * implement getSetCookie(). Some runtimes expose the values as one combined
 * header, so split only at commas followed by a cookie-name assignment (the
 * Expires attribute's weekday comma is therefore left intact).
 */
export function getSetCookieHeaders(headers: Pick<Headers, "get"> & { getSetCookie?: () => string[] }): string[] {
  if (typeof headers.getSetCookie === "function") {
    const cookies = headers.getSetCookie();
    if (cookies.length > 0) return cookies;
  }

  const combined = headers.get("set-cookie");
  if (!combined) return [];
  return combined
    .split(/,\s*(?=[!#$%&'*+.^_`|~0-9A-Za-z-]+=)/)
    .map((cookie) => cookie.trim())
    .filter(Boolean);
}

export async function proxyToBackend(request: NextRequest): Promise<Response> {
  const targetUrl = `${getBackendOrigin()}${request.nextUrl.pathname}${request.nextUrl.search}`;
  const headers = new Headers();

  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) {
      headers.set(name, value);
    }
  }

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const body = hasBody ? await request.arrayBuffer() : undefined;

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      ...(body !== undefined ? { body } : {}),
      redirect: "manual",
    });
  } catch {
    return Response.json(
      {
        error: {
          code: "BACKEND_UNAVAILABLE",
          message: "Backend service is temporarily unreachable or waking up from cold start. Please retry.",
          requestId: "proxy-upstream-error",
        },
      },
      { status: 502 },
    );
  }

  const responseHeaders = new Headers();
  const contentType = upstream.headers.get("content-type");
  if (contentType) {
    responseHeaders.set("content-type", contentType);
  }

  const isHttpLocal = request.nextUrl.protocol === "http:" || request.headers.get("x-forwarded-proto") === "http";

  const setCookies = getSetCookieHeaders(upstream.headers);
  for (const cookieHeader of setCookies) {
    responseHeaders.append("set-cookie", adaptSetCookieForOrigin(cookieHeader, isHttpLocal));
  }

  const payload = upstream.status === 204 ? null : await upstream.arrayBuffer();
  return new Response(payload, {
    status: upstream.status,
    headers: responseHeaders,
  });
}
