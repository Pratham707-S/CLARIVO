import { describe, expect, it } from "vitest";
import { loadEnv } from "../src/config/env.js";

describe("security configuration", () => {
  it("keeps proxy trust disabled unless explicitly enabled", () => {
    expect(loadEnv({ DATABASE_URL: "postgresql://localhost/test" }).TRUST_PROXY).toBe("false");
    expect(loadEnv({ DATABASE_URL: "postgresql://localhost/test", TRUST_PROXY: "true" }).TRUST_PROXY).toBe("true");
  });
});
