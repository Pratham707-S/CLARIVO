import { describe, expect, it } from "vitest";
import { deriveExplicitRequirementDependencies, isCompoundRedundantCandidate } from "../src/application/analysis.js";
import {
  filterNewClarifications,
  hasSubstantiveAnswer,
  isAnswerRelevantToClarification,
  isSemanticallySimilarQuestion,
  shouldReconcileRequirementFromClarifications,
} from "../src/application/clarification-reconciliation.js";

describe("clarification reconciliation & deduplication", () => {
  it("deduplicates a compound payment requirement covered by individual requirements across messages", () => {
    const existing = [
      {
        id: "cod",
        description: "Customers can pay by Cash on Delivery for orders.",
        evidence: [{ sourceMessageId: "message-cod" }],
      },
      {
        id: "online",
        description: "Customers can pay online by UPI or card at checkout.",
        evidence: [{ sourceMessageId: "message-online" }],
      },
    ];
    expect(
      isCompoundRedundantCandidate(
        "Customers must be able to pay by Cash on Delivery and online by UPI or card at checkout.",
        existing,
      ),
    ).toBe(true);
    expect(
      isCompoundRedundantCandidate(
        "Customers must be able to pay by Cash on Delivery, online by UPI or card, and cryptocurrency at checkout.",
        existing,
      ),
    ).toBe(false);
  });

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

  it("does not resolve a business clarification from a bare acknowledgement", () => {
    expect(isAnswerRelevantToClarification("Which courier service should handle deliveries?", "Yes")).toBe(false);
    expect(isAnswerRelevantToClarification("Which courier service should handle deliveries?", "No, maybe later")).toBe(
      false,
    );
    expect(isAnswerRelevantToClarification("Which payment gateway should process online payments?", "Razorpay")).toBe(
      true,
    );
    expect(
      isAnswerRelevantToClarification(
        "Which courier service should handle deliveries?",
        "Use Delhivery for deliveries and Shiprocket as a fallback.",
      ),
    ).toBe(true);
  });

  it("extracts only explicit prerequisite statements and preserves requirement IDs", () => {
    const requirements = [
      { id: "req-booking", description: "Customers can confirm appointments." },
      { id: "req-payment", description: "Customers can complete online payment." },
    ];
    const dependencies = deriveExplicitRequirementDependencies(
      [
        { id: "msg-1", content: "Appointments can only be confirmed after online payment is captured." },
        { id: "msg-2", content: "Customers can view appointments and payment history." },
      ],
      requirements,
    );
    expect(dependencies).toContainEqual(
      expect.objectContaining({
        fromRequirementId: "req-booking",
        toRequirementId: "req-payment",
        sourceMessageId: "msg-1",
      }),
    );
    expect(dependencies).toHaveLength(1);
  });

  it("treats payment-method questions as one topic and suppresses semantic repeats", () => {
    expect(
      isSemanticallySimilarQuestion(
        "Which payment method should customers use?",
        "Should orders use COD or online payment?",
      ),
    ).toBe(true);
    expect(
      filterNewClarifications(
        [{ question: "Should checkout use COD or online payment?", priority: "HIGH" as const }],
        [{ id: "resolved-pay", question: "Which payment method should customers use?", status: "RESOLVED" }],
        [],
      ),
    ).toHaveLength(0);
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
      hasSubstantiveAnswer(gatewayQuestion, "We'll use Razorpay for online payments supporting UPI and cards.")
        .answered,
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

  it("never resolves unrelated authentication or reminder-channel clarifications from actor-noun overlap (BUG-41)", () => {
    expect(
      hasSubstantiveAnswer(
        "Is user authentication required for patients and doctors, and what roles or permission levels should exist?",
        "Clinic administrators will manage doctor profiles and schedules.",
      ).answered,
    ).toBe(false);

    expect(
      hasSubstantiveAnswer(
        "What channels should be used for appointment reminders (e.g., SMS, email, push notifications)?",
        "Patients must be able to reserve appointments through the website and check available doctor time slots.",
      ).answered,
    ).toBe(false);

    expect(
      isAnswerRelevantToClarification(
        "Are there specific user authentication or role-based access control requirements for patients, doctors, and clinic administrators?",
        "Use Razorpay for online appointment payments, supporting UPI and cards. Patients can also pay at the clinic.",
      ),
    ).toBe(false);

    expect(
      isAnswerRelevantToClarification(
        "Are there specific user authentication or role-based access control requirements for patients, doctors, and clinic administrators?",
        "Patients log in with mobile OTP and doctors/admins use email and password with RBAC.",
      ),
    ).toBe(true);
  });

  it("reconciles linked and unlinked UNCLEAR requirements once matching clarifications are resolved and no open blocker remains", () => {
    const bakeryReq = {
      id: "req-bakery-pay",
      description: "Online payments for bakery cake pre-orders and custom deposits.",
      classification: "UNCLEAR",
      clarificationStatus: "OPEN",
      unresolvedDecisions: ["Which payment gateway should be integrated for online payments?"],
    };

    // While a matching clarification is still OPEN, requirement stays unresolved
    expect(
      shouldReconcileRequirementFromClarifications(
        bakeryReq,
        [{ requirementId: null, question: "Which payment gateway should be integrated for online payments?" }],
        [],
      ),
    ).toBe(false);

    // Once the matching clarification is RESOLVED and no OPEN match remains, reconcile the requirement
    expect(
      shouldReconcileRequirementFromClarifications(
        bakeryReq,
        [],
        [{ requirementId: null, question: "Which payment gateway should be integrated for online payments?" }],
      ),
    ).toBe(true);
  });
});
