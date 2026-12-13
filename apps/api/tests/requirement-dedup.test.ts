import { describe, expect, it } from "vitest";
import { isSemanticallySimilar } from "../src/application/analysis.js";

describe("cross-channel requirement reconciliation", () => {
  it("recognizes overlapping descriptions of the same concrete capability", () => {
    expect(
      isSemanticallySimilar(
        "Interactive cake catalog with flavor and size customization.",
        "Interactive cake catalog allowing customers to browse daily cakes.",
      ),
    ).toBe(true);
    expect(
      isSemanticallySimilar("Online checkout with scheduled local delivery.", "Scheduled local delivery capability."),
    ).toBe(true);
  });

  it("keeps distinct capabilities and opposite scope boundaries separate", () => {
    expect(isSemanticallySimilar("Online checkout with scheduled local delivery.", "Online payment processing.")).toBe(
      false,
    );
    expect(isSemanticallySimilar("Cash on Delivery is supported.", "Cash on Delivery is not supported.")).toBe(false);
    expect(
      isSemanticallySimilar(
        "Customers can browse products and checkout orders online.",
        "Online payment processing for customer orders.",
      ),
    ).toBe(false);
  });
});
