import { describe, expect, it } from "vitest";
import { extractRecordedProjectFacts } from "../extract-project-facts";

describe("extractRecordedProjectFacts", () => {
  it("extracts explicitly recorded budget, timeline, scale, platform, and target roles", () => {
    const facts = extractRecordedProjectFacts({
      briefContent: {
        objective: "Build a gym management web app for 3 branches serving 500 members with a budget of ₹80,000 in 6 weeks.",
      },
      requirements: [
        {
          description: "Allow members to check in with QR codes and trainers to view class schedules.",
        },
      ],
    });

    expect(facts.objective).toContain("gym management web app");
    expect(facts.budget).toBe("₹80,000");
    expect(facts.timeline).toBe("6 weeks");
    expect(facts.scale).toContain("3 branches");
    expect(facts.scale).toContain("500 members");
    expect(facts.platform).toContain("Web Application");
    expect(facts.targetAudience.length).toBeGreaterThan(0);
  });

  it("returns null for unrecorded facts instead of inventing values or matching partial words like orders,", () => {
    const facts = extractRecordedProjectFacts({
      briefContent: {
        objective: "Online store where customers can browse orders, pick sizes and colors, and track deliveries.",
      },
      requirements: [],
    });

    expect(facts.objective).toContain("Online store");
    expect(facts.budget).toBeNull();
    expect(facts.timeline).toBeNull();
    expect(facts.scale).toBeNull();
  });
});
