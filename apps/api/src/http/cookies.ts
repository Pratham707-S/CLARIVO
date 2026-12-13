import { parse, serialize } from "cookie";
import type { Response } from "express";

export const sessionCookieName = "clarivo_session";
export const csrfCookieName = "clarivo_csrf";
export const clientSessionCookieName = "clarivo_client_session";
export const clientCsrfCookieName = "clarivo_client_csrf";
export const developerSessionCookieName = "clarivo_developer_session";
export const developerCsrfCookieName = "clarivo_developer_csrf";
export const demoDevSessionCookieName = "clarivo_demo_dev_session";
export const demoDevCsrfCookieName = "clarivo_demo_dev_csrf";
export const demoClientSessionCookieName = "clarivo_demo_client_session";
export const demoClientCsrfCookieName = "clarivo_demo_client_csrf";

export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  return parse(header)[name];
}

export function authCookieNames(role: "DEVELOPER" | "CLIENT") {
  return role === "DEVELOPER"
    ? { session: developerSessionCookieName, csrf: developerCsrfCookieName }
    : { session: clientSessionCookieName, csrf: clientCsrfCookieName };
}

export function setAuthCookies(
  response: Response,
  role: "DEVELOPER" | "CLIENT",
  sessionToken: string,
  csrfToken: string,
  secure: boolean,
): void {
  const common = { httpOnly: true, secure, sameSite: "lax" as const, path: "/" };
  const names = authCookieNames(role);
  response.appendHeader("Set-Cookie", serialize(names.session, sessionToken, { ...common, maxAge: 60 * 60 * 24 * 7 }));
  response.appendHeader(
    "Set-Cookie",
    serialize(names.csrf, csrfToken, { secure, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 }),
  );
  // Retain the legacy CSRF mirror for single-session clients during rollout.
  response.appendHeader(
    "Set-Cookie",
    serialize(csrfCookieName, csrfToken, { secure, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 }),
  );
}

export function clearSelectedSessionCookies(
  response: Response,
  sessionName: string,
  csrfName: string,
  secure: boolean,
): void {
  response.appendHeader(
    "Set-Cookie",
    serialize(sessionName, "", { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 0 }),
  );
  response.appendHeader("Set-Cookie", serialize(csrfName, "", { secure, sameSite: "lax", path: "/", maxAge: 0 }));
  if (sessionName === sessionCookieName) {
    response.appendHeader(
      "Set-Cookie",
      serialize(csrfCookieName, "", { secure, sameSite: "lax", path: "/", maxAge: 0 }),
    );
    clearLegacySessionCookie(response, secure);
  }
}

function clearLegacySessionCookie(response: Response, secure: boolean): void {
  response.appendHeader(
    "Set-Cookie",
    serialize(sessionCookieName, "", { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 0 }),
  );
}

export function setDemoRoleCookies(
  response: Response,
  role: "DEVELOPER" | "CLIENT",
  sessionToken: string,
  csrfToken: string,
  secure: boolean,
  preservePairedRole = false,
): void {
  // Demo entry must not sign a registered user out. The real-account cookie
  // remains authoritative in auth resolution; demo pages select their role
  // with the portal header. Keep the paired role only when this entry is
  // explicitly tied to the same sandbox.
  const sName = role === "DEVELOPER" ? demoDevSessionCookieName : demoClientSessionCookieName;
  const cName = role === "DEVELOPER" ? demoDevCsrfCookieName : demoClientCsrfCookieName;
  const otherSessionName = role === "DEVELOPER" ? demoClientSessionCookieName : demoDevSessionCookieName;
  const otherCsrfName = role === "DEVELOPER" ? demoClientCsrfCookieName : demoDevCsrfCookieName;
  const maxAge = 60 * 60 * 2;
  if (!preservePairedRole) {
    response.appendHeader(
      "Set-Cookie",
      serialize(otherSessionName, "", { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 0 }),
    );
    response.appendHeader(
      "Set-Cookie",
      serialize(otherCsrfName, "", { secure, sameSite: "lax", path: "/", maxAge: 0 }),
    );
  }
  response.appendHeader(
    "Set-Cookie",
    serialize(sName, sessionToken, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge }),
  );
  response.appendHeader("Set-Cookie", serialize(cName, csrfToken, { secure, sameSite: "lax", path: "/", maxAge }));
}

export function clearDemoRoleCookies(response: Response, secure: boolean): void {
  for (const name of [demoDevSessionCookieName, demoClientSessionCookieName]) {
    response.appendHeader(
      "Set-Cookie",
      serialize(name, "", { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 0 }),
    );
  }
  for (const name of [demoDevCsrfCookieName, demoClientCsrfCookieName]) {
    response.appendHeader("Set-Cookie", serialize(name, "", { secure, sameSite: "lax", path: "/", maxAge: 0 }));
  }
}
