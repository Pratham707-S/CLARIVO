import { describe, expect, it } from "vitest";
import { objectiveGroundedInEvidence } from "../src/application/project-facts.js";

describe("evidence-grounded project objectives", () => {
  it("replaces generic requirement-count objectives with the client's actual objective", () => {
    expect(
      objectiveGroundedInEvidence("Deliver Smart Bakery Storefront according to the 3 captured project requirements.", [
        { content: "I want a bakery website where customers can browse cakes and place pickup orders." },
      ]),
    ).toBe("I want a bakery website where customers can browse cakes and place pickup orders.");
  });

  it("does not invent or retain a generic objective when no client evidence exists", () => {
    expect(
      objectiveGroundedInEvidence("Deliver a project according to the 2 captured project requirements.", []),
    ).toBeNull();
  });

  it("keeps a candidate objective only when it is directly supported by client evidence", () => {
    const evidence = "Help local customers browse and order bakery products.";
    expect(objectiveGroundedInEvidence(evidence, [{ content: `Our goal is this: ${evidence}` }])).toBe(evidence);
    expect(objectiveGroundedInEvidence(evidence, [])).toBeNull();
  });
});
