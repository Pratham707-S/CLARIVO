import { describe, expect, it } from "vitest";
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
});
