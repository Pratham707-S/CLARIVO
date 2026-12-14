import { describe, expect, it } from "vitest";
import { getBackendOrigin } from "./backend-proxy";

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
