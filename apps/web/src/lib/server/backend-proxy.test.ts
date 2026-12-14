import { describe, expect, it } from "vitest";
import { getBackendOrigin, getSetCookieHeaders } from "./backend-proxy";

describe("backend proxy origin", () => {
  it("defaults to the local API instead of recursively calling the Next frontend", () => {
    expect(getBackendOrigin({})).toBe("http://127.0.0.1:4000");
  });

  it("uses an explicitly configured API origin and removes its trailing slash", () => {
    expect(getBackendOrigin({ NEXT_PUBLIC_API_BASE_URL: "http://localhost:4000/" })).toBe("http://localhost:4000");
  });

  it("uses the local API fallback for an empty configured origin", () => {
    expect(getBackendOrigin({ NEXT_PUBLIC_API_BASE_URL: "   " })).toBe("http://127.0.0.1:4000");
  });
});

describe("backend proxy Set-Cookie forwarding", () => {
  it("preserves separate cookies when the runtime supports getSetCookie", () => {
    const headers = {
      get: () => "ignored=combined",
      getSetCookie: () => [
        "client_session=opaque; Path=/; HttpOnly; Secure; SameSite=Lax",
        "client_csrf=token; Path=/; Secure",
      ],
    };
    expect(getSetCookieHeaders(headers)).toEqual([
      "client_session=opaque; Path=/; HttpOnly; Secure; SameSite=Lax",
      "client_csrf=token; Path=/; Secure",
    ]);
  });

  it("splits combined Set-Cookie values without breaking Expires attributes", () => {
    const headers = {
      get: () =>
        "session=opaque; Expires=Wed, 21 Oct 2030 07:28:00 GMT; Path=/; HttpOnly, csrf=token; Path=/; Secure",
    };
    expect(getSetCookieHeaders(headers)).toEqual([
      "session=opaque; Expires=Wed, 21 Oct 2030 07:28:00 GMT; Path=/; HttpOnly",
      "csrf=token; Path=/; Secure",
    ]);
  });

  it("returns no cookies when the upstream did not set any", () => {
    expect(getSetCookieHeaders({ get: () => null })).toEqual([]);
  });
});
