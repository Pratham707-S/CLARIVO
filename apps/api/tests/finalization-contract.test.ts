import { describe, expect, it } from "vitest";
import {
  ClientActionSchema,
  CompleteInterviewSchema,
  CreateIntakeLinkSchema,
  PublicIntakeMessageSchema,
  PublicIntakeStartSchema,
  ReportJobStatusSchema,
} from "@clarivo/contracts";

describe("finalization contracts", () => {
  it("bounds intake links and accepts the default expiry", () => {
    expect(CreateIntakeLinkSchema.parse({})).toEqual({ expiresInHours: 168 });
    expect(() => CreateIntakeLinkSchema.parse({ expiresInHours: 721 })).toThrow();
  });

  it("requires a sufficiently informative initial public request", () => {
    expect(() => PublicIntakeStartSchema.parse({ projectName: "Store", content: "too short" })).toThrow();
    expect(
      PublicIntakeStartSchema.parse({ projectName: "Store", content: "Build a small online clothing store." }),
    ).toEqual({
      projectName: "Store",
      content: "Build a small online clothing store.",
      titleMode: "MANUAL",
    });
  });

  it("requires optimistic state versions for public messages and completion", () => {
    expect(() => PublicIntakeMessageSchema.parse({ content: "More detail", expectedStateVersion: 0 })).toThrow();
    expect(CompleteInterviewSchema.parse({ expectedStateVersion: 3 })).toEqual({ expectedStateVersion: 3 });
  });

  it("keeps report states and client actions machine-readable", () => {
    expect(ReportJobStatusSchema.parse("RETRYABLE_FAILED")).toBe("RETRYABLE_FAILED");
    expect(
      ClientActionSchema.parse({
        id: "clarification:c1",
        type: "ANSWER_CLARIFICATION",
        status: "OPEN",
        description: "Choose a payment method.",
        sourceId: "c1",
      }).type,
    ).toBe("ANSWER_CLARIFICATION");
  });
});
