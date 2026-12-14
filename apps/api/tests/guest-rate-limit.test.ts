import { describe, expect, it } from "vitest";
import { enterGuestAnalysis } from "../src/http/guest-rate-limit.js";

describe("guest analysis limits", () => {
  it("enforces request and concurrency budgets", () => {
    const requestKey = `request-${Date.now()}`;
    for (let index = 0; index < 10; index += 1) enterGuestAnalysis(requestKey)();
    expect(() => enterGuestAnalysis(requestKey)).toThrowError(/rate limited/i);

    const concurrentKey = `concurrent-${Date.now()}`;
    const releaseOne = enterGuestAnalysis(concurrentKey);
    const releaseTwo = enterGuestAnalysis(concurrentKey);
    expect(() => enterGuestAnalysis(concurrentKey)).toThrowError(/busy/i);
    releaseOne();
    releaseTwo();
  });
});
