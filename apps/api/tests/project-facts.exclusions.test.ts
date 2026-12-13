import { describe, expect, it } from "vitest";
import {
  exclusionSubjectForValidation,
  extractStructuredProjectFacts,
  isExplicitExclusionEvidence,
} from "../src/application/project-facts.js";

describe("grounded project exclusions", () => {
  it.each([
    ["Do not include native mobile apps.", "native mobile apps"],
    ["No online payments.", "online payments"],
    ["Exclude delivery functionality.", "delivery functionality"],
    ["We only support pickup.", "Delivery functionality (pickup only)"],
    ["Mobile applications are out of scope.", "Mobile applications"],
  ])("extracts explicit exclusion: %s", (content, expected) => {
    expect(extractStructuredProjectFacts([{ content }]).exclusions).toContain(expected);
    expect(isExplicitExclusionEvidence(content)).toBe(true);
  });

  it("does not classify optional ideas or missing requirements as exclusions", () => {
    const facts = extractStructuredProjectFacts([
      { content: "We may add mobile apps in Phase 2. Online payments are undecided." },
    ]);
    expect(facts.exclusions).toEqual([]);
    expect(facts.futureScope).toHaveLength(1);
  });

  it("normalizes legacy exclusion statements to their implementation subject", () => {
    expect(exclusionSubjectForValidation("Do not include native mobile apps.")).toBe("native mobile apps");
    expect(exclusionSubjectForValidation("Delivery functionality (pickup only)")).toBe("Delivery functionality");
  });
});
