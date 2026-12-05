import { describe, expect, it } from "vitest";
import { parseInterviewInterpretation } from "../src/integrations/ai/gemini.js";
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
});
