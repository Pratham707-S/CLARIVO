import { describe, expect, it } from "vitest";
import { shouldShowDeveloperConnection } from "../developer-connection";

describe("developer connection entry visibility", () => {
  it("appears as soon as a private project exists, including during active discovery", () => {
    expect(shouldShowDeveloperConnection({ projectId: "project-1", interviewStatus: "ACTIVE" })).toBe(true);
  });

  it.each(["PAUSED", "COMPLETED", "NEEDS_HUMAN_REVIEW"] as const)(
    "remains available when discovery is %s",
    (interviewStatus) => {
      expect(shouldShowDeveloperConnection({ projectId: "project-1", interviewStatus })).toBe(true);
    },
  );

  it("does not show before a project exists", () => {
    expect(shouldShowDeveloperConnection({ projectId: null })).toBe(false);
    expect(shouldShowDeveloperConnection({ projectId: "   " })).toBe(false);
  });
});
