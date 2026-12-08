import { describe, expect, it, vi } from "vitest";
import { apiRequest } from "../client";
import { ClarivoApiError, isBackendErrorPayload } from "../errors";

describe("ClarivoApiError & payload guard", () => {
  it("recognizes valid backend error payloads", () => {
    expect(
      isBackendErrorPayload({
        error: { code: "INVALID_INPUT", message: "Too short", requestId: "req_123" },
      }),
    ).toBe(true);

    expect(isBackendErrorPayload({ message: "bad" })).toBe(false);
    expect(isBackendErrorPayload(null)).toBe(false);
  });

  it("constructs ClarivoApiError with status, code, and requestId", () => {
    const err = new ClarivoApiError({
      status: 429,
      code: "RATE_LIMITED",
      message: "Too many requests",
      requestId: "req_456",
    });

    expect(err.status).toBe(429);
    expect(err.code).toBe("RATE_LIMITED");
    expect(err.requestId).toBe("req_456");
    expect(err.message).toBe("Too many requests");
  });

  it("throws ClarivoApiError REQUEST_TIMEOUT (408) when a slow request exceeds timeoutMs", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn((_url, init?: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
    }) as typeof fetch;

    try {
      await expect(apiRequest("/api/v1/health/ready", { timeoutMs: 15 })).rejects.toMatchObject({
        name: "ClarivoApiError",
        status: 408,
        code: "REQUEST_TIMEOUT",
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
