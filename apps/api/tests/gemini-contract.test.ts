import { describe, expect, it, vi } from "vitest";
import {
  adaptProviderInterviewResponse,
  GeminiProvider,
  parseInterviewInterpretation,
  parseProviderInterviewResponse,
} from "../src/integrations/ai/gemini.js";
import { AIProviderError } from "../src/integrations/ai/provider.js";

const actions = ["ASK_QUESTION", "ANSWER_ONLY", "ACKNOWLEDGE_ONLY", "DEFER_QUESTION", "PAUSE", "HUMAN_REVIEW"] as const;

function fixture(action: (typeof actions)[number]) {
  return {
    intent: action === "HUMAN_REVIEW" ? "CONTRADICTORY" : "ANSWER",
    summary: "Synthetic contract fixture.",
    assistantMessage: "Thanks, I’ve captured that.",
    requirementProposals: [],
    nextQuestion:
      action === "ASK_QUESTION" ? { question: "Who is the audience?", priority: "MEDIUM", requirementIds: [] } : null,
    conversationAction: action,
    answersCurrentQuestion: action === "ASK_QUESTION",
    requiresHumanReview: action === "HUMAN_REVIEW",
  };
}

describe("Gemini interview contract boundary", () => {
  it.each(actions)("accepts the %s action with the complete shape", (action) => {
    expect(parseInterviewInterpretation(fixture(action)).conversationAction).toBe(action);
  });

  it("accepts a nullable next question and optional assistant message", () => {
    const value = fixture("ACKNOWLEDGE_ONLY");
    delete (value as { assistantMessage?: string }).assistantMessage;
    expect(parseInterviewInterpretation(value).nextQuestion).toBeNull();
  });

  it("rejects incomplete requirement proposals", () => {
    const value = fixture("ANSWER_ONLY");
    value.requirementProposals = [{ description: "Incomplete proposal" }];
    try {
      parseInterviewInterpretation(value);
      throw new Error("expected invalid output");
    } catch (error) {
      expect(error).toBeInstanceOf(AIProviderError);
      expect((error as AIProviderError).code).toBe("INVALID_AI_OUTPUT");
    }
  });

  it("rejects malformed non-null next questions", () => {
    const value = fixture("ASK_QUESTION");
    value.nextQuestion = { question: "Who is the audience?", priority: "MEDIUM" } as never;
    try {
      parseInterviewInterpretation(value);
      throw new Error("expected invalid output");
    } catch (error) {
      expect(error).toBeInstanceOf(AIProviderError);
      expect((error as AIProviderError).code).toBe("INVALID_AI_OUTPUT");
    }
  });

  it("derives evidence offsets from a valid source quotation", () => {
    const provider = parseProviderInterviewResponse({
      intent: "ANSWER",
      summary: "Synthetic invalid evidence.",
      assistantMessage: "I’ll keep this unresolved.",
      proposals: [
        {
          candidateReference: "candidate-1",
          description: "Known requirement.",
          classification: "CONFIRMED",
          evidenceQuotations: ["known text"],
          unresolvedDecisions: [],
          changeReason: "Synthetic invalid evidence.",
        },
      ],
      nextQuestion: null,
      conversationAction: "ANSWER_ONLY",
      answersCurrentQuestion: true,
      requiresHumanReview: false,
    });
    const adapted = adaptProviderInterviewResponse(provider, {
      projectId: "project-1",
      sessionId: "session-1",
      question: "What is needed?",
      response: "known text",
      responseSourceMessageId: "source-1",
      requirements: [
        { id: "requirement-1", description: "Known requirement.", classification: "UNCLEAR", unresolvedDecisions: [] },
      ],
      previousTurns: [],
      recentSourceMessages: [{ id: "source-1", channel: "telegram", content: "known text" }],
    });
    expect(adapted.requirementProposals[0]?.evidence[0]).toMatchObject({
      sourceMessageId: "source-1",
      startOffset: 0,
      endOffset: 10,
    });
  });

  it("rejects evidence that is not present in the authorized source", () => {
    const provider = parseProviderInterviewResponse({
      intent: "ANSWER",
      summary: "Synthetic invalid evidence.",
      assistantMessage: "I’ll keep this unresolved.",
      proposals: [
        {
          candidateReference: "candidate-1",
          description: "Known requirement.",
          classification: "CONFIRMED",
          evidenceQuotations: ["not in source"],
          unresolvedDecisions: [],
          changeReason: "Synthetic invalid evidence.",
        },
      ],
      nextQuestion: null,
      conversationAction: "ANSWER_ONLY",
      answersCurrentQuestion: true,
      requiresHumanReview: false,
    });
    expect(() =>
      adaptProviderInterviewResponse(provider, {
        projectId: "project-1",
        sessionId: "session-1",
        question: "What is needed?",
        response: "known text",
        responseSourceMessageId: "source-1",
        requirements: [
          {
            id: "requirement-1",
            description: "Known requirement.",
            classification: "UNCLEAR",
            unresolvedDecisions: [],
          },
        ],
        previousTurns: [],
        recentSourceMessages: [{ id: "source-1", channel: "telegram", content: "known text" }],
      }),
    ).toThrowError("missing or ambiguous");
  });

  it("resolves a provider proposal to an authorized backend requirement", () => {
    const provider = parseProviderInterviewResponse({
      intent: "ANSWER",
      summary: "The client confirmed the store scope.",
      assistantMessage: "Got it — I’ve captured that.",
      proposals: [
        {
          candidateReference: "candidate-1",
          description: "The store is single-vendor.",
          classification: "CONFIRMED",
          evidenceQuotations: ["Only my own products."],
          unresolvedDecisions: [],
          changeReason: "The client clarified the seller model.",
        },
      ],
      nextQuestion: null,
      conversationAction: "ANSWER_ONLY",
      answersCurrentQuestion: true,
      requiresHumanReview: false,
    });
    const adapted = adaptProviderInterviewResponse(provider, {
      projectId: "project-1",
      sessionId: "session-1",
      question: "Who will sell products?",
      response: "Only my own products.",
      responseSourceMessageId: "source-1",
      requirements: [
        {
          id: "requirement-1",
          description: "The store sells the owner's products only.",
          classification: "UNCLEAR",
          unresolvedDecisions: [],
        },
      ],
      previousTurns: [],
      recentSourceMessages: [{ id: "source-1", channel: "telegram", content: "Only my own products." }],
    });
    expect(adapted.requirementProposals[0]?.requirementId).toBe("requirement-1");
  });

  it("rejects an unsupported provider proposal instead of inventing an ID", () => {
    const provider = parseProviderInterviewResponse({
      intent: "ANSWER",
      summary: "Synthetic unsupported proposal.",
      assistantMessage: "I’ll keep this unresolved.",
      proposals: [
        {
          candidateReference: "candidate-2",
          description: "Unsupported.",
          classification: "SUGGESTED",
          evidence: [],
          unresolvedDecisions: [],
          changeReason: "Synthetic test.",
        },
      ],
      nextQuestion: null,
      conversationAction: "ANSWER_ONLY",
      answersCurrentQuestion: false,
      requiresHumanReview: false,
    });
    expect(() =>
      adaptProviderInterviewResponse(provider, {
        projectId: "project-1",
        sessionId: "session-1",
        question: "What is needed?",
        response: "Something else.",
        responseSourceMessageId: "source-1",
        requirements: [],
        previousTurns: [],
        recentSourceMessages: [],
      }),
    ).toThrowError("unknown or cross-project");
  });

  it("maps multiple candidate revisions deterministically", () => {
    const provider = parseProviderInterviewResponse({
      intent: "MIXED",
      summary: "Two authorized requirements changed.",
      assistantMessage: "I’ve captured both updates.",
      proposals: [
        {
          candidateReference: "candidate-1",
          description: "Wholesale and retail audience.",
          classification: "CONFIRMED",
          evidenceQuotations: [],
          unresolvedDecisions: [],
          changeReason: "The client expanded the audience.",
        },
        {
          candidateReference: "candidate-2",
          description: "Budget is INR 20,000.",
          classification: "CONFIRMED",
          evidenceQuotations: [],
          unresolvedDecisions: [],
          changeReason: "The client revised the budget.",
        },
      ],
      nextQuestion: null,
      conversationAction: "ANSWER_ONLY",
      answersCurrentQuestion: true,
      requiresHumanReview: false,
    });
    const adapted = adaptProviderInterviewResponse(provider, {
      projectId: "project-1",
      sessionId: "session-1",
      question: "What changed?",
      response: "Wholesale and retail; budget is INR 20,000.",
      responseSourceMessageId: "source-1",
      requirements: [
        { id: "requirement-a", description: "Audience.", classification: "UNCLEAR", unresolvedDecisions: [] },
        { id: "requirement-b", description: "Budget.", classification: "UNCLEAR", unresolvedDecisions: [] },
      ],
      previousTurns: [],
      recentSourceMessages: [],
    });
    expect(adapted.requirementProposals.map((proposal) => proposal.requirementId)).toEqual([
      "requirement-a",
      "requirement-b",
    ]);
  });

  it("resolves repeated quotations to the current responseSourceMessageId without failing", () => {
    const provider = parseProviderInterviewResponse({
      intent: "ANSWER",
      summary: "Client confirmed the 15% designer discount.",
      assistantMessage: "Got it, I've noted the 15% discount approval.",
      proposals: [
        {
          candidateReference: "candidate-1",
          description: "Interior designers receive a 15% discount after approval.",
          classification: "CONFIRMED",
          evidenceQuotations: ["15% discount"],
          unresolvedDecisions: [],
          changeReason: "Confirmed discount rule.",
        },
      ],
      nextQuestion: null,
      conversationAction: "ACKNOWLEDGE_ONLY",
      answersCurrentQuestion: true,
      requiresHumanReview: false,
    });
    const adapted = adaptProviderInterviewResponse(provider, {
      projectId: "project-1",
      sessionId: "session-1",
      question: "How should designer discounts work?",
      response: "Designers get a 15% discount after approval.",
      responseSourceMessageId: "source-2",
      requirements: [
        { id: "requirement-1", description: "Designer discount.", classification: "UNCLEAR", unresolvedDecisions: [] },
      ],
      previousTurns: [],
      recentSourceMessages: [
        { id: "source-1", channel: "website", content: "Designers get a 15% discount after approval." },
        { id: "source-2", channel: "website", content: "Designers get a 15% discount after approval." },
      ],
    });
    expect(adapted.requirementProposals[0]?.evidence[0]?.sourceMessageId).toBe("source-2");
    expect(adapted.requirementProposals[0]?.evidence[0]?.quotation).toBe("15% discount");
  });

  it("derives exact code-point offsets for Unicode, smart punctuation, emoji, and multilingual quotations", () => {
    const sourceText = "Cliente 🚀 dijo: “Pago con UPI ₹5,000 + rápida” — confirmed!";
    const quotation = "“Pago con UPI ₹5,000 + rápida”";
    const provider = parseProviderInterviewResponse({
      intent: "ANSWER",
      summary: "Client specified UPI payment in INR with multilingual notes.",
      assistantMessage: "Noted UPI payment support.",
      proposals: [
        {
          candidateReference: "candidate-1",
          description: "Support UPI payments up to ₹5,000.",
          classification: "CONFIRMED",
          evidenceQuotations: [quotation],
          unresolvedDecisions: [],
          changeReason: "Confirmed UPI payment option.",
        },
      ],
      nextQuestion: null,
      conversationAction: "ACKNOWLEDGE_ONLY",
      answersCurrentQuestion: true,
      requiresHumanReview: false,
    });
    const adapted = adaptProviderInterviewResponse(provider, {
      projectId: "project-1",
      sessionId: "session-1",
      question: "How should clients pay?",
      response: sourceText,
      responseSourceMessageId: "source-unicode",
      requirements: [
        { id: "requirement-1", description: "Payment method.", classification: "UNCLEAR", unresolvedDecisions: [] },
      ],
      previousTurns: [],
      recentSourceMessages: [{ id: "source-unicode", channel: "telegram", content: sourceText }],
    });
    const ev = adapted.requirementProposals[0]?.evidence[0];
    expect(ev).toBeDefined();
    expect(ev?.sourceMessageId).toBe("source-unicode");
    expect(Array.from(sourceText).slice(ev!.startOffset, ev!.endOffset).join("")).toBe(quotation);
  });

  it("derives exact offsets for ₹80,000 budget quotation in gym intake message", () => {
    const sourceText =
      "Reports should be generated manually on demand. We want to launch within 45 days with a budget of ₹80,000, initially supporting 500 members.";
    const quotation = "budget of ₹80,000";
    const provider = parseProviderInterviewResponse({
      intent: "ANSWER",
      summary: "Confirmed 45-day launch and ₹80,000 budget.",
      assistantMessage: "Got it, noted the ₹80,000 budget and 45-day launch target.",
      proposals: [
        {
          candidateReference: "candidate-1",
          description: "Launch within 45 days with a budget of ₹80,000.",
          classification: "CONFIRMED",
          evidenceQuotations: [quotation],
          unresolvedDecisions: [],
          changeReason: "Confirmed launch timeline and budget.",
        },
      ],
      nextQuestion: null,
      conversationAction: "ACKNOWLEDGE_ONLY",
      answersCurrentQuestion: true,
      requiresHumanReview: false,
    });
    const adapted = adaptProviderInterviewResponse(provider, {
      projectId: "project-1",
      sessionId: "session-1",
      question: "What is your budget and timeline?",
      response: sourceText,
      responseSourceMessageId: "source-inr",
      requirements: [
        {
          id: "requirement-1",
          description: "Timeline and budget.",
          classification: "UNCLEAR",
          unresolvedDecisions: [],
        },
      ],
      previousTurns: [],
      recentSourceMessages: [{ id: "source-inr", channel: "website-intake", content: sourceText }],
    });
    const ev = adapted.requirementProposals[0]?.evidence[0];
    expect(ev).toBeDefined();
    expect(Array.from(sourceText).slice(ev!.startOffset, ev!.endOffset).join("")).toBe(quotation);
  });
});

describe("technical planning schema repair boundary", () => {
  const validPlan = {
    frontend: {
      recommendation: "React",
      reasoning: "Fits the stated web app.",
      alternatives: [],
      unresolvedDecisions: [],
      requirementReferences: ["req-1"],
    },
    backend: {
      recommendation: "Express",
      reasoning: "Supports the requested workflows.",
      alternatives: [],
      unresolvedDecisions: [],
      requirementReferences: ["req-1"],
    },
    database: {
      recommendation: "PostgreSQL",
      reasoning: "Stores project records.",
      alternatives: [],
      unresolvedDecisions: [],
      requirementReferences: ["req-1"],
    },
    integrations: [],
    architecture: {
      recommendation: "Web client and API service.",
      reasoning: "Separates browser and server responsibilities.",
      alternatives: [],
      unresolvedDecisions: [],
      requirementReferences: ["req-1"],
    },
    modules: [],
    technicalDependencies: [],
    unresolvedTechnicalDecisions: [],
  };

  it("makes one bounded repair call, then strictly validates the repaired response", async () => {
    const generateContent = vi
      .fn()
      .mockResolvedValueOnce({ text: JSON.stringify({ frontend: { recommendation: "React" } }) })
      .mockResolvedValueOnce({ text: JSON.stringify(validPlan) });
    const provider = new GeminiProvider({
      GEMINI_API_KEY: "test-key",
      GEMINI_MODEL: "test-model",
      GEMINI_TIMEOUT_MS: 1000,
      GEMINI_MAX_ATTEMPTS: 1,
      GEMINI_MAX_OUTPUT_TOKENS: 1024,
      AI_MAX_INPUT_CHARS: 10000,
    } as never);
    Object.assign(provider, { client: { models: { generateContent } } });
    const plan = await provider.technicalPlan({
      projectId: "project-id",
      objective: "Online booking",
      requirements: [
        {
          reference: "req-1",
          id: "internal-requirement-id",
          version: 1,
          description: "Customers book online.",
          category: "FUNCTIONAL",
          classification: "CONFIRMED",
          approvalStatus: "PENDING",
          dependencyCandidates: [],
        },
      ],
      dependencies: [],
    });
    expect(plan.frontend.recommendation).toBe("React");
    expect(generateContent).toHaveBeenCalledTimes(2);
    expect(String(generateContent.mock.calls[0]?.[0]?.contents)).not.toContain("internal-requirement-id");
  });

  it("fails without inventing omitted required fields when bounded repair cannot recover them", async () => {
    const incomplete = JSON.stringify({ frontend: { recommendation: "React" } });
    const generateContent = vi.fn().mockResolvedValue({ text: incomplete });
    const provider = new GeminiProvider({
      GEMINI_API_KEY: "test-key",
      GEMINI_MODEL: "test-model",
      GEMINI_TIMEOUT_MS: 1000,
      GEMINI_MAX_ATTEMPTS: 1,
      GEMINI_MAX_OUTPUT_TOKENS: 1024,
      AI_MAX_INPUT_CHARS: 10000,
    } as never);
    Object.assign(provider, { client: { models: { generateContent } } });
    await expect(
      provider.technicalPlan({ projectId: "p", objective: null, requirements: [], dependencies: [] }),
    ).rejects.toMatchObject({ code: "INVALID_AI_OUTPUT" });
    expect(generateContent).toHaveBeenCalledTimes(2);
  });
});
