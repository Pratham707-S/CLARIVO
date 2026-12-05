import { describe, expect, it } from "vitest";
import {
  adaptProviderInterviewResponse,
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

  it("rejects provider evidence with missing source offsets", () => {
    expect(() =>
      parseProviderInterviewResponse({
        intent: "ANSWER",
        summary: "Synthetic invalid evidence.",
        assistantMessage: "I’ll keep this unresolved.",
        proposals: [
          {
            requirementDescription: "Known requirement.",
            description: "Known requirement.",
            classification: "CONFIRMED",
            evidence: [{ sourceMessageId: "source-1", quotation: "known text" }],
            unresolvedDecisions: [],
            changeReason: "Synthetic invalid evidence.",
          },
        ],
        nextQuestion: null,
        conversationAction: "ANSWER_ONLY",
        answersCurrentQuestion: true,
        requiresHumanReview: false,
      }),
    ).toThrowError("provider structure");
  });

  it("resolves a provider proposal to an authorized backend requirement", () => {
    const provider = parseProviderInterviewResponse({
      intent: "ANSWER",
      summary: "The client confirmed the store scope.",
      assistantMessage: "Got it — I’ve captured that.",
      proposals: [
        {
          requirementDescription: "The store sells the owner's products only.",
          description: "The store is single-vendor.",
          classification: "CONFIRMED",
          evidence: [{ sourceMessageId: "source-1", quotation: "only my own products", startOffset: 0, endOffset: 22 }],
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
          requirementDescription: "A requirement not in the authorized context.",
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
    ).toThrowError("unsupported or ambiguous");
  });
});
