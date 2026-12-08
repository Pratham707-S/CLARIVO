import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { runProjectAnalysis } from "../src/application/analysis.js";
import { extractStructuredProjectFacts } from "../src/application/project-facts.js";
import type { AIProvider } from "../src/integrations/ai/provider.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";

describe("P0 backend fixes: dedup, scope classification, clarification consistency, structured facts", () => {
  assertSafeDestructiveTestDatabase();
  const prisma = createPrismaClient();

  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("extracts deterministic structured project facts from source messages", () => {
    const facts = extractStructuredProjectFacts([
      {
        content:
          "We want to launch within 45 days with a budget of ₹80,000, initially supporting one gym branch and approximately 500 members.",
      },
      {
        content:
          "No WhatsApp, SMS, biometric attendance devices, or external fitness tracking integrations are required in the first release. All other integrations can be considered in Phase 2.",
      },
    ]);

    expect(facts.budget).toBe("₹80,000");
    expect(facts.timeline).toBe("45 days");
    expect(facts.scale).toEqual(expect.arrayContaining(["one gym branch", "approximately 500 members"]));
    expect(facts.exclusions.length).toBeGreaterThanOrEqual(1);
  });

  it("deduplicates cross-category requirements, normalizes exclusion/Phase-2 scope, sets clarificationStatus, and persists structuredFacts", async () => {
    const project = await prisma.project.create({
      data: {
        name: "Gym P0 Test",
      },
    });

    const msg1Text =
      "Manual on-demand report generation without automatic email delivery. We want to launch within 45 days with a budget of ₹80,000, initially supporting one gym branch and approximately 500 members. No separate mobile application required in the first release. Phase 2 integrations such as WhatsApp and SMS can be added later.";
    const msg1 = await prisma.sourceMessage.create({
      data: { projectId: project.id, channel: "website-intake", content: msg1Text },
    });

    const provider: AIProvider = {
      async analyze() {
        return {
          projectObjective: "Build an online gym management platform.",
          requirements: [
            {
              description: "Manual on-demand report generation without automatic email delivery.",
              category: "NON_FUNCTIONAL",
              classification: "CONFIRMED",
              evidence: [
                {
                  sourceMessageId: msg1.id,
                  quotation: "Manual on-demand report generation without automatic email delivery.",
                  startOffset: 0,
                  endOffset: 69,
                },
              ],
              unresolvedDecisions: [],
              dependencyCandidates: [],
              contradictionCandidates: [],
            },
            {
              description: "Manual report generation on demand with no automatic email delivery required.",
              category: "FUNCTIONAL",
              classification: "CONFIRMED",
              evidence: [
                {
                  sourceMessageId: msg1.id,
                  quotation: "Manual on-demand report generation without automatic email delivery.",
                  startOffset: 0,
                  endOffset: 69,
                },
              ],
              unresolvedDecisions: [],
              dependencyCandidates: [],
              contradictionCandidates: [],
            },
            {
              description: "No separate mobile application required in the first release.",
              category: "DELIVERABLE",
              classification: "CONFIRMED",
              evidence: [
                {
                  sourceMessageId: msg1.id,
                  quotation: "No separate mobile application required in the first release.",
                  startOffset: msg1Text.indexOf("No separate mobile"),
                  endOffset: msg1Text.indexOf("No separate mobile") + 59,
                },
              ],
              unresolvedDecisions: [],
              dependencyCandidates: [],
              contradictionCandidates: [],
            },
            {
              description: "Phase 2 integrations such as WhatsApp and SMS.",
              category: "FUNCTIONAL",
              classification: "CONFIRMED",
              evidence: [
                {
                  sourceMessageId: msg1.id,
                  quotation: "Phase 2 integrations such as WhatsApp and SMS can be added later.",
                  startOffset: msg1Text.indexOf("Phase 2 integrations"),
                  endOffset: msg1Text.length,
                },
              ],
              unresolvedDecisions: ["Which messaging provider for Phase 2?"],
              dependencyCandidates: [],
              contradictionCandidates: [],
            },
          ],
          clarificationQuestions: [],
          clientResponsibilities: [],
          scopeAmbiguities: [],
          briefDraft: {
            objective: "Build an online gym management platform.",
            scope: ["Manual on-demand report generation"],
            deliverables: ["Web application"],
            nonFunctionalRequirements: ["On-demand reporting"],
            clientResponsibilities: [],
            unresolvedDecisions: [],
          },
        };
      },
      async interpretInterviewResponse() {
        throw new Error("not used");
      },
      async generateTechnicalPlan() {
        throw new Error("not used");
      },
      async answerDeveloperAnalyst() {
        throw new Error("not used");
      },
    };

    const result = await runProjectAnalysis(
      { prisma, provider, model: "mock" },
      { projectId: project.id, idempotencyKey: `p0-analysis-${Date.now()}` },
    );

    expect(result.status).toBe("SUCCEEDED");

    const reqs = await prisma.requirement.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: "asc" },
    });
    // Cross-category duplicate must be merged into 1 requirement (total 3 instead of 4)
    expect(reqs).toHaveLength(3);

    const reportReq = reqs.find((r) => r.description.includes("Manual on-demand"));
    expect(reportReq?.classification).toBe("CONFIRMED");
    expect(reportReq?.clarificationStatus).toBe("DISMISSED");

    const mobileExclusionReq = reqs.find((r) => r.description.includes("No separate mobile"));
    expect(mobileExclusionReq?.classification).toBe("SUGGESTED");
    expect(mobileExclusionReq?.clarificationStatus).toBe("DISMISSED");

    const phase2Req = reqs.find((r) => r.description.includes("Phase 2"));
    expect(phase2Req?.classification).toBe("SUGGESTED");
    expect(phase2Req?.clarificationStatus).toBe("OPEN");

    const brief = await prisma.briefDraft.findUniqueOrThrow({ where: { projectId: project.id } });
    const content = brief.content as Record<string, unknown>;
    expect(content.structuredFacts).toMatchObject({
      budget: "₹80,000",
      timeline: "45 days",
    });
  });
});
