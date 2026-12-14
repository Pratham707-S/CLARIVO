import { describe, expect, it } from "vitest";
import { buildPublicSessionActions } from "../use-client-portal";

describe("public intake client actions", () => {
  it("keeps a skipped public-intake question visible for the token-bound project", () => {
    const actions = buildPublicSessionActions({
      id: "gym-session",
      projectId: "gym-project",
      clientUserId: null,
      status: "ACTIVE",
      stateVersion: 7,
      pausedReason: null,
      currentQuestion: null,
      remainingCriticalBlockers: 1,
      questions: [
        {
          id: "refund-question",
          sessionId: "gym-session",
          requirementId: null,
          clarificationId: null,
          sequence: 3,
          question: "What is your cancellation and refund policy?",
          priority: "HIGH",
          status: "SKIPPED",
          skipReason: "I'll decide later",
        },
      ],
    });

    expect(actions).toEqual([
      expect.objectContaining({
        id: "interview:gym-session",
        type: "CONTINUE_INTERVIEW",
      }),
      expect.objectContaining({
        id: "skipped-question:refund-question",
        type: "REVISIT_SKIPPED_QUESTION",
        sessionId: "gym-session",
        questionId: "refund-question",
        expectedStateVersion: 7,
      }),
    ]);
  });

  it("does not invent an action when no public question was skipped", () => {
    const actions = buildPublicSessionActions({
      id: "gym-session",
      projectId: "gym-project",
      clientUserId: null,
      status: "COMPLETED",
      stateVersion: 8,
      pausedReason: null,
      currentQuestion: null,
      remainingCriticalBlockers: 0,
      questions: [],
    });

    expect(actions).toEqual([]);
  });
});
