import { describe, expect, it } from "vitest";
import { evidenceAdjustedClassification, validateEvidence } from "../src/application/evidence.js";

function validate(source: string, description: string) {
  return validateEvidence(
    {
      sourceMessageId: "source-1",
      quotation: source,
      startOffset: 0,
      endOffset: Array.from(source).length,
    },
    { id: "source-1", content: source, channel: "website" },
    description,
  );
}

describe("evidence polarity", () => {
  it.each([
    ["Do not include native mobile apps.", "Include native mobile apps."],
    ["No online payments.", "Support online payments."],
    ["Don't support Cash on Delivery.", "Support Cash on Delivery."],
    ["Remove delivery functionality.", "The system must provide delivery functionality."],
    ["Mobile apps are out of scope.", "Build mobile applications."],
    ["Native mobile apps include mat karo.", "Include native mobile apps."],
    ["Native mobile apps nahi chahiye.", "Include native mobile apps."],
  ])("does not confirm a positive requirement from negative evidence: %s", (source, description) => {
    const validation = validate(source, description);
    expect(validation.status).toBe("INVALID");
    expect(evidenceAdjustedClassification("CONFIRMED", [validation])).toBe("UNCLEAR");
  });

  it.each([
    ["Include native mobile apps.", "Native mobile apps are in scope."],
    ["We accept online payments only; Cash on Delivery is not supported.", "Online payments are required."],
    ["We accept online payments only; Cash on Delivery is not supported.", "Cash on Delivery is excluded."],
    ["Not only online payments but also cash payments are supported.", "Online payments are supported."],
    ["Actually, include appointment reminders.", "Appointment reminders are required."],
    [
      "Actually charge a 50% cancellation fee if cancelled within 12 hours.",
      "Charge a 50% cancellation fee for cancellations within 12 hours.",
    ],
  ])("validates matching polarity and explicit revisions: %s", (source, description) => {
    expect(validate(source, description).status).toBe("VALID");
  });

  it.each([
    ["If the budget allows, include native mobile apps.", "Include native mobile apps."],
    ["Maybe we should support online payments.", "Support online payments."],
    ["I don't want no online payments.", "Support online payments."],
    ["We might not include delivery.", "Exclude delivery."],
  ])("keeps conditional or ambiguous evidence unconfirmed: %s", (source, description) => {
    expect(validate(source, description).status).toBe("INVALID");
  });

  it("validates a positive item in a mixed positive/negative statement against its own clause", () => {
    expect(
      validate("We accept online payments only; Cash on Delivery is not supported.", "Online payments are required.")
        .status,
    ).toBe("VALID");
  });

  it("validates all evidence-backed parts of a compound positive and exclusion requirement", () => {
    const source =
      "Customers should be able to choose delivery time slots between 9 AM and 7 PM. We accept online payments only. Cash on Delivery is not supported.";
    const description =
      "Customers can choose delivery time slots between 9 AM and 7 PM; online payments are accepted and Cash on Delivery is excluded.";
    expect(validate(source, description).status).toBe("VALID");
  });
});
