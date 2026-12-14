import { describe, expect, it } from "vitest";
import { buildClientActions } from "../src/http/routes/projects.js";

describe("client action read model", () => {
  it("keeps skipped questions from every authorized interview session", () => {
    const actions = buildClientActions(
      [],
      [
        {
          id: "new-session",
          status: "ACTIVE",
          stateVersion: 4,
          questions: [],
        },
        {
          id: "telegram-session",
          status: "NEEDS_HUMAN_REVIEW",
          stateVersion: 9,
          questions: [{ id: "courier-question", question: "Which shipping provider should we use?" }],
        },
      ],
      null,
    );

    expect(actions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "skipped-question:courier-question",
          type: "REVISIT_SKIPPED_QUESTION",
          sessionId: "telegram-session",
          expectedStateVersion: 9,
        }),
      ]),
    );
  });

  it("does not create an action for a session with no skipped questions", () => {
    const actions = buildClientActions(
      [],
      [{ id: "session", status: "COMPLETED", stateVersion: 3, questions: [] }],
      null,
    );

    expect(actions).toEqual([]);
  });
});
