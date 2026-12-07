import { describe, expect, it } from "vitest";
import { isSemanticallyDuplicateQuestion, questionTopic, withAssistantMessage } from "../src/application/interview.js";

describe("adaptive interview pacing", () => {
  it("groups deadline questions by semantic topic", () => {
    expect(questionTopic("When should the first version be ready?")).toBe("timeline");
    expect(
      isSemanticallyDuplicateQuestion("When should the first version be ready?", "What is your launch deadline?"),
    ).toBe(true);
    expect(
      isSemanticallyDuplicateQuestion("When should the first version be ready?", "Who will use the product?"),
    ).toBe(false);
  });

  it("does not append a deferred question to an answer-only reply", () => {
    const result = withAssistantMessage({
      intent: "QUESTION",
      summary: "The client asked about the suggested scope.",
      requirementProposals: [],
      nextQuestion: { question: "When should it launch?", priority: "MEDIUM", requirementIds: [] },
      conversationAction: "ANSWER_ONLY",
      answersCurrentQuestion: false,
      requiresHumanReview: false,
    });
    expect(result.assistantMessage).not.toContain("When should it launch?");
  });
});
