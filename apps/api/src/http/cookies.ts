import { parse, serialize } from "cookie";
import type { Response } from "express";

export const sessionCookieName = "clarivo_session";
export const csrfCookieName = "clarivo_csrf";

export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  return parse(header)[name];
}

export function setAuthCookies(response: Response, sessionToken: string, csrfToken: string, secure: boolean): void {
  const common = { httpOnly: true, secure, sameSite: "lax" as const, path: "/" };
  response.appendHeader(
    "Set-Cookie",
    serialize(sessionCookieName, sessionToken, { ...common, maxAge: 60 * 60 * 24 * 7 }),
  );
  response.appendHeader(
    "Set-Cookie",
    serialize(csrfCookieName, csrfToken, { secure, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 }),
  );
}

export function clearAuthCookies(response: Response, secure: boolean): void {
  response.appendHeader(
    "Set-Cookie",
    serialize(sessionCookieName, "", { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 0 }),
  );
  response.appendHeader("Set-Cookie", serialize(csrfCookieName, "", { secure, sameSite: "lax", path: "/", maxAge: 0 }));
}
