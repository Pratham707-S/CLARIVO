import { describe, expect, it } from "vitest";
import {
  filterNewClarifications,
  hasSubstantiveAnswer,
  isSemanticallySimilarQuestion,
} from "../src/application/clarification-reconciliation.js";

describe("clarification reconciliation & deduplication", () => {
  it("prevents semantically duplicate questions from being added", () => {
    const existing = [
      {
        id: "clar-1",
        question: "Which payment gateway should be integrated for online security deposits?",
        status: "OPEN",
      },
    ];
    const candidates = [
      {
        question: "Which payment gateway provider should be integrated for processing online security deposits?",
        priority: "HIGH" as const,
      },
      {
        question: "What file formats are supported for document uploads?",
        priority: "MEDIUM" as const,
      },
    ];
    const filtered = filterNewClarifications(candidates, existing, []);
    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.question).toBe("What file formats are supported for document uploads?");
  });

  it("recognizes fully answered questions with substantive evidence", () => {
    const result = hasSubstantiveAnswer(
      "Which payment gateway should be integrated for online security deposits?",
      "Use Razorpay for online payments and security deposits.",
    );
    expect(result.answered).toBe(true);
    expect(result.excerpt).toContain("Razorpay");
  });

  it("keeps uncertain or partial answers open instead of resolving prematurely", () => {
    const result = hasSubstantiveAnswer(
      "How should vehicle damage charges be handled and deducted from the security deposit?",
      "Every booking requires a security deposit. I haven't decided how to handle vehicle damage charges yet.",
    );
    expect(result.answered).toBe(false);
  });

  it("recognizes when a skipped question is substantively answered later", () => {
    expect(
      isSemanticallySimilarQuestion(
        "How would you like to handle vehicle damage charges in the system?",
        "How should vehicle damage charges be handled and deducted from the security deposit?",
      ),
    ).toBe(true);

    const laterAnswer = hasSubstantiveAnswer(
      "How would you like to handle vehicle damage charges in the system?",
      "Vehicle damage charges must be supported by inspection photos and approved by the owner before deducting any amount.",
    );
    expect(laterAnswer.answered).toBe(true);
  });

  it("never reopens resolved clarifications unless an open conflict exists", () => {
    const resolvedExisting = [
      {
        id: "clar-resolved",
        question: "Which payment gateway should be integrated for online payments?",
        status: "RESOLVED",
      },
    ];
    const candidate = [
      {
        question: "Which payment gateway provider should be used for online payments?",
        priority: "HIGH" as const,
      },
    ];

    // Without conflict: stays closed (not reopened)
    expect(filterNewClarifications(candidate, resolvedExisting, [])).toHaveLength(0);

    // With an open conflicting requirement/evidence: allowed to reopen for clarification
    expect(
      filterNewClarifications(candidate, resolvedExisting, [
        { description: "Conflicting payment gateway provider mentioned for online payments" },
      ]),
    ).toHaveLength(1);
  });

  it("resolves payment gateway clarifications when concrete provider and methods are given, without resolving vague restatements", () => {
    const gatewayQuestion = "What specific payment gateway providers should be integrated for online payments?";

    expect(
      hasSubstantiveAnswer(gatewayQuestion, "We'll use Razorpay for online payments supporting UPI and cards.").answered,
    ).toBe(true);

    expect(hasSubstantiveAnswer(gatewayQuestion, "We need online payments.").answered).toBe(false);

    expect(
      hasSubstantiveAnswer(
        "What is the specific process or criteria for onboarding the initial 50 local restaurants?",
        "Onboard 50 local restaurants initially.",
      ).answered,
    ).toBe(false);

    expect(
      isSemanticallySimilarQuestion(
        "Are there any specific scalability or hosting requirements needed within the 60-day timeline?",
        "Are there specific hosting infrastructure requirements preferred for deployment within the 60-day timeline?",
      ),
    ).toBe(true);
  });
});
