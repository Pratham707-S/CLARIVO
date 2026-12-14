import { describe, expect, it } from "vitest";
import { buildProjectBriefPdf } from "@clarivo/contracts";

function pageStreams(pdf: Uint8Array): string[] {
  const source = new TextDecoder().decode(pdf);
  return [...source.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map((match) => match[1] ?? "");
}

function pageEntries(stream: string): Array<{ text: string; y: number }> {
  return [...stream.matchAll(/1 0 0 1 [\d.]+ (-?[\d.]+) Tm \((.*?)\) Tj ET/g)].map((match) => ({
    text: (match[2] ?? "").replace(/\\([()\\])/g, "$1"),
    y: Number(match[1]),
  }));
}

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

  it("leaves readable space after wrapped objectives before the next section", () => {
    const streams = pageStreams(
      buildProjectBriefPdf({
        documentStage: "WORKING_DRAFT",
        projectName: "Short brief",
        objective: "Objective detail for this project. ".repeat(14),
        summary: "A concise overview.",
      }),
    );
    const firstPage = pageEntries(streams[0] ?? "");
    const objectivesHeading = firstPage.findIndex((entry) => entry.text === "1. Project objectives");
    const overviewHeading = firstPage.findIndex((entry) => entry.text === "2. Project overview");
    expect(objectivesHeading).toBeGreaterThanOrEqual(0);
    expect(overviewHeading).toBeGreaterThan(objectivesHeading);
    const objectiveLines = firstPage.slice(objectivesHeading + 1, overviewHeading);
    expect(objectiveLines.length).toBeGreaterThan(1);
    const lastObjectiveY = objectiveLines.at(-1)!.y;
    const overviewY = firstPage[overviewHeading]!.y;
    expect(lastObjectiveY - overviewY).toBeGreaterThan(18);
  });

  it("keeps the Exclusions heading with its first content item at a page boundary", () => {
    const pdf = buildProjectBriefPdf({
      documentStage: "WORKING_DRAFT",
      projectName: "Page-boundary brief",
      requirements: Array.from({ length: 12 }, (_, index) => ({
        description: `Requirement ${index + 1}: ${"customers can manage product and order details ".repeat(2)}`,
      })),
      includedScope: Array.from({ length: 7 }, (_, index) => `Included scope item ${index + 1}.`),
      excludedScope: ["No online payments."],
      generatedAt: "2026-12-14",
    });
    const exclusionPage = pageStreams(pdf).find((stream) =>
      pageEntries(stream).some((entry) => entry.text === "5. Exclusions"),
    );
    expect(exclusionPage).toBeDefined();
    expect(pageEntries(exclusionPage ?? "").map((entry) => entry.text)).toContain("- No online payments.");
  });
});
