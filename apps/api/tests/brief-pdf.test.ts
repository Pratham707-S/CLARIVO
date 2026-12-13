import { describe, expect, it } from "vitest";
import { buildProjectBriefPdf } from "@clarivo/contracts";

describe("shared project brief PDF", () => {
  it.each([
    ["WORKING_DRAFT", "WORKING DRAFT - NOT APPROVED"],
    ["SHARED_REVIEW", "SHARED REVIEW COPY - NOT FINALIZED"],
    ["FINAL_APPROVED", "FINALIZED - BOTH PARTIES APPROVED"],
  ] as const)("labels %s without implying unsupported approval", (documentStage, label) => {
    const pdf = buildProjectBriefPdf({
      documentStage,
      projectName: "Bakery Storefront",
      objective: "Help customers browse cakes and place pickup orders.",
      requirements: [
        {
          description: "Customers can browse cake sizes and flavors.",
          classification: "CONFIRMED",
          approvalStatus: "APPROVED",
          version: 2,
        },
      ],
      snapshotVersion: 3,
      verificationHash: "a".repeat(64),
      agreementStatus: documentStage === "FINAL_APPROVED" ? "APPROVED" : "PENDING",
      generatedAt: "2026-12-14 10:00 UTC",
    });
    const content = new TextDecoder().decode(pdf);
    expect(content.startsWith("%PDF-1.4")).toBe(true);
    expect(content).toContain(label);
    expect(content).toContain("Technical verification appendix");
    expect(content).toContain("Snapshot version: v3");
    expect(content).toContain("a".repeat(64));
    expect(content).toContain("Page 1 of");
    expect(content).toContain("xref");
    expect(content.endsWith("%%EOF\n")).toBe(true);
  });

  it("wraps long content across pages without creating a blank appendix", () => {
    const pdf = new TextDecoder().decode(
      buildProjectBriefPdf({
        documentStage: "WORKING_DRAFT",
        projectName: "Large project",
        requirements: Array.from({ length: 80 }, (_, index) => ({
          description: `Requirement ${index + 1}: ${"customers can manage product and order details ".repeat(3)}`,
          classification: "UNCLEAR",
        })),
        generatedAt: "2026-12-14",
      }),
    );
    const pageCount = Number(pdf.match(/\/Type \/Pages \/Kids \[[^\]]*\] \/Count (\d+)/)?.[1]);
    expect(pageCount).toBeGreaterThan(2);
    expect(pdf.match(/\/Type \/Page \/Parent/g)).toHaveLength(pageCount);
  });
});
