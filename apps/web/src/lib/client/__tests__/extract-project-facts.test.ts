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

  it("prioritizes explicit budget/deadline over reminder intervals, COD caps, and partial words, and extracts exclusions + full audience", () => {
    const facts = extractRecordedProjectFacts({
      briefContent: { objective: "Gym management platform for gym members, staff, and administrators." },
      messages: [
        { content: "Send email reminders 7 days and 1 day before membership expiry. No SMS notifications or WhatsApp notifications." },
        { content: "My total project budget is INR 80,000. Project deadline is 45 days. Support COD up to INR 1,000." },
        { content: "Exclude native mobile apps, debit card and credit card payments. QR code attendance is deferred for Phase 2." },
      ],
    });

    expect(facts.budget).toBe("INR 80,000");
    expect(facts.timeline).toBe("45 days");
    expect(facts.targetAudience).toEqual(expect.arrayContaining(["Gym Members", "Staff", "Administrators"]));
    expect(facts.exclusions.length).toBeGreaterThanOrEqual(2);
    expect(facts.futureScope.some((item) => /Phase 2/i.test(item))).toBe(true);
  });

  it("keeps order thresholds separate from the latest explicit project budget", () => {
    const messages = [
      { content: "My total project budget is INR 90,000, and I want the website completed within 60 days." },
      { content: "Add cash on delivery, but only for orders below INR 2,000." },
    ];
    const requirements = [{ description: "COD only for orders below INR 2,000." }];
    expect(extractRecordedProjectFacts({ messages, requirements }).budget).toBe("INR 90,000");
    expect(extractRecordedProjectFacts({ requirements }).budget).toBeNull();
    expect(
      extractRecordedProjectFacts({
        briefContent: { budget: "INR 90,000", timeline: "60 days" },
        requirements,
        messages: [
          ...messages,
          { content: "Actually, increase the total project budget to INR 1,10,000. The deadline remains 60 days." },
        ],
      }),
    ).toMatchObject({ budget: "INR 1,10,000", timeline: "60 days" });
  });
});
