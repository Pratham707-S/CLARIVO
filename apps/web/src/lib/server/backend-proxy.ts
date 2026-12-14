import type { NextRequest } from "next/server";

const FORWARDED_REQUEST_HEADERS = [
  "content-type",
  "accept",
  "cookie",
  "x-csrf-token",
  "idempotency-key",
  "x-clarivo-intake-session",
  "x-clarivo-invitation-exchange",
  "x-clarivo-portal",
];

function getBackendOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3000";
  return raw.replace(/\/$/, "");
}

function adaptSetCookieForOrigin(rawCookie: string, isHttpLocal: boolean): string {
  let updated = rawCookie.replace(/;\s*Domain=[^;]+/gi, "");
  if (isHttpLocal) {
    updated = updated.replace(/;\s*Secure/gi, "");
  }
  return updated;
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

  const setCookies = typeof upstream.headers.getSetCookie === "function" ? upstream.headers.getSetCookie() : [];
  for (const cookieHeader of setCookies) {
    responseHeaders.append("set-cookie", adaptSetCookieForOrigin(cookieHeader, isHttpLocal));
  }

  const payload = upstream.status === 204 ? null : await upstream.arrayBuffer();
  return new Response(payload, {
    status: upstream.status,
    headers: responseHeaders,
  });
}
