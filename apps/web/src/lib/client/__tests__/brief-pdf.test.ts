import { describe, expect, it } from "vitest";
import { buildProjectBriefPdf } from "@clarivo/contracts";

describe("buildProjectBriefPdf", () => {
  it("generates a valid %PDF-1.4 document with immutable snapshot metadata and approval timestamps", () => {
    const bytes = buildProjectBriefPdf({
      documentStage: "FINAL_APPROVED",
      projectName: "FitZone Gym Management",
      summary: "Web portal for gym members, staff, and administrators.",
      objective: "Manage memberships, bookings, and staff operations.",
      targetUsers: ["Gym Members", "Staff", "Administrators"],
      requirements: [
        { description: "Members can book classes online", classification: "CONFIRMED", approvalStatus: "APPROVED", version: 2 },
      ],
      includedScope: ["Class scheduling", "Membership tracking"],
      excludedScope: ["Native mobile apps"],
      budget: "INR 80,000",
      timeline: "45 days",
      snapshotVersion: 1,
      verificationHash: "abc123def456",
      agreementStatus: "APPROVED",
      developerApprovalStatus: "APPROVED",
      clientApprovalStatus: "APPROVED",
      decisions: [
        { party: "DEVELOPER", decision: "APPROVED", createdAt: "2026-12-08T10:00:00.000Z" },
        { party: "CLIENT", decision: "APPROVED", createdAt: "2026-12-08T10:05:00.000Z" },
      ],
    });

    const text = new TextDecoder().decode(bytes);
    expect(text.startsWith("%PDF-1.4\n")).toBe(true);
    expect(text.endsWith("%%EOF\n")).toBe(true);
    expect(text).toContain("FINAL APPROVED PROJECT BRIEF");
    expect(text).toContain("FitZone Gym Management");
    expect(text).toContain("Snapshot Version: v1");
    expect(text).toContain("abc123def456");
    expect(text).toContain("INR 80,000");
    expect(text).toContain("45 days");
  });

  it("distinguishes working draft briefs and labels unrecorded fields explicitly", () => {
    const bytes = buildProjectBriefPdf({
      documentStage: "WORKING_DRAFT",
      projectName: "Draft Workspace",
    });

    const text = new TextDecoder().decode(bytes);
    expect(text).toContain("WORKING DRAFT BRIEF \\(UNAPPROVED\\)");
    expect(text).toContain("Not decided yet.");
  });
});
