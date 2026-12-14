import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { runProjectAnalysis } from "../src/application/analysis.js";
import { updateClarification } from "../src/application/egrr.js";
import { submitInterviewResponse } from "../src/application/interview.js";
import { extractStructuredProjectFacts } from "../src/application/project-facts.js";
import { refreshDraftReport } from "../src/application/report.js";
import { AIProviderError, type AIProvider } from "../src/integrations/ai/provider.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";

describe("Final QA critical corrections (FINAL-01..08)", () => {
  assertSafeDestructiveTestDatabase();
  const prisma = createPrismaClient();

  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("extracts latest budget correction, Indian currency grouping, exclusions, and futureScope separately", () => {
    const bakeryFacts = extractStructuredProjectFacts([
      {
        content:
          "We operate three bakery outlets with roughly 1,500 existing customers. Our budget is ₹1,50,000 and we need delivery within 75 days.",
      },
      {
        content:
          "Please explicitly exclude native mobile apps, WhatsApp integration, SMS notifications, and third-party delivery marketplace integrations from the first release. AI-based demand forecasting might be considered in Phase 2 later, not in this release.",
      },
      {
        content: "Quick update: I am revising our budget from ₹1,50,000 to ₹1,65,000 to give a bit more room.",
      },
    ]);
    expect(bakeryFacts.budget).toBe("₹1,65,000");
    expect(bakeryFacts.timeline).toBe("75 days");
    expect(bakeryFacts.exclusions.some((e) => e.includes("WhatsApp integration"))).toBe(true);
    expect(bakeryFacts.futureScope.some((f) => f.includes("Phase 2"))).toBe(true);

    const foodFacts = extractStructuredProjectFacts([
      { content: "We have INR 2,00,000 and 90 days." },
      {
        content:
          "Exclude native mobile applications, international delivery, cryptocurrency payments, and AI food recommendations from current scope. Native mobile applications may be considered in Phase 2 only.",
      },
    ]);
    expect(foodFacts.budget).toBe("INR 2,00,000");
    expect(foodFacts.timeline).toBe("90 days");
    expect(foodFacts.exclusions.some((e) => e.includes("cryptocurrency payments"))).toBe(true);
    expect(foodFacts.futureScope.some((f) => f.includes("Phase 2"))).toBe(true);
  });

  it("creates actionable clarifications and keeps linked requirements open without answer evidence", async () => {
    const suffix = `${Date.now()}-final03`;
    const user = await prisma.user.create({
      data: {
        email: `final03-${suffix}@example.com`,
        passwordHash: "hash",
      },
    });
    const project = await prisma.project.create({
      data: {
        name: "GEMINI-UAT-01 Regression",
        members: { create: { userId: user.id, role: "CLIENT" } },
      },
    });

    const msgText =
      "Authentication implementation is for the developer to decide. Two business decisions are still undecided: our cancellation and refund policy, and the minimum advance notice required for customized cake orders.";
    const msg = await prisma.sourceMessage.create({
      data: { projectId: project.id, channel: "website-intake", content: msgText },
    });

    const provider: AIProvider = {
      async analyze() {
        return {
          projectObjective: "Multi-branch bakery management platform",
          requirements: [
            {
              description: "Advance custom cake ordering with cancellation and notice rules.",
              category: "FUNCTIONAL",
              classification: "CONFIRMED",
              evidence: [
                {
                  sourceMessageId: msg.id,
                  quotation: "cancellation and refund policy",
                  startOffset: msgText.indexOf("cancellation and refund policy"),
                  endOffset: msgText.indexOf("cancellation and refund policy") + 30,
                },
              ],
              unresolvedDecisions: [
                "Cancellation and refund policy",
                "Minimum advance notice for customized cake orders",
                "Authentication implementation is for the developer to decide.",
              ],
              dependencyCandidates: [],
              contradictionCandidates: [],
            },
          ],
          clarificationQuestions: [{ question: "Which hosting provider should the developer use?", priority: "LOW" }],
          clientResponsibilities: [],
          scopeAmbiguities: [],
          briefDraft: {
            objective: "Multi-branch bakery management platform",
            scope: ["Advance cake orders"],
            deliverables: ["Web app"],
            nonFunctionalRequirements: [],
            clientResponsibilities: [],
            unresolvedDecisions: [],
          },
        };
      },
      async interpretInterview() {
        throw new Error("not used");
      },
      async generateTechnicalPlan() {
        throw new Error("not used");
      },
      async answerDeveloperAnalyst() {
        throw new Error("not used");
      },
    };

    await runProjectAnalysis({ prisma, provider, model: "mock" }, { projectId: project.id, idempotencyKey: suffix });

    const clarifications = await prisma.clarification.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: "asc" },
    });
    expect(clarifications).toHaveLength(2);
    expect(clarifications.every((c) => c.status === "OPEN" && c.requirementId !== null)).toBe(true);
    expect(clarifications.some((c) => c.question.toLowerCase().includes("hosting"))).toBe(false);

    for (const c of clarifications) {
      await updateClarification(prisma, {
        projectId: project.id,
        clarificationId: c.id,
        userId: user.id,
        status: "RESOLVED",
        answer: "48 hours advance notice for custom cakes; full refund before 24 hours.",
      });
    }

    const req = await prisma.requirement.findFirstOrThrow({ where: { projectId: project.id } });
    expect(req.clarificationStatus).toBe("OPEN");
    expect(req.unresolvedDecisions).not.toEqual([]);
    expect(await prisma.clarification.count({ where: { projectId: project.id, status: "OPEN" } })).toBe(2);

    const report = await refreshDraftReport(prisma, project.id);
    expect(report.status).toBe("UPDATED");
    const content = report.brief.content as { clarifications: Array<{ status: string }> };
    expect(content.clarifications.every((c) => c.status === "OPEN")).toBe(true);
  });

  it("recovers a 503 AI_UNAVAILABLE interview turn idempotently even after stateVersion increments", async () => {
    const suffix = `${Date.now()}-final05`;
    const user = await prisma.user.create({
      data: { email: `final05-${suffix}@example.com`, passwordHash: "hash" },
    });
    const project = await prisma.project.create({
      data: { name: "Retry Recovery Project", members: { create: { userId: user.id, role: "CLIENT" } } },
    });
    const session = await prisma.interviewSession.create({
      data: { projectId: project.id, status: "ACTIVE", stateVersion: 2 },
    });

    let fail = true;
    const provider: AIProvider = {
      async analyze() {
        return {
          projectObjective: "Test",
          requirements: [],
          clarificationQuestions: [],
          clientResponsibilities: [],
          scopeAmbiguities: [],
          briefDraft: {
            objective: "Test",
            scope: [],
            deliverables: [],
            nonFunctionalRequirements: [],
            clientResponsibilities: [],
            unresolvedDecisions: [],
          },
        };
      },
      async interpretInterview() {
        if (fail) throw new AIProviderError("AI_UNAVAILABLE", "Transient 503", true);
        return {
          intent: "ANSWER",
          summary: "Captured.",
          assistantMessage: "Thank you, noted.",
          requirementProposals: [],
          nextQuestion: null,
          conversationAction: "ACKNOWLEDGE_ONLY",
          answersCurrentQuestion: false,
          requiresHumanReview: false,
        };
      },
      async generateTechnicalPlan() {
        return { summary: "", dependencies: [], alternatives: [], unresolvedDecisions: [] };
      },
      async answerDeveloperAnalyst() {
        return { answer: "", citations: [] };
      },
    };

    await expect(
      submitInterviewResponse(
        { prisma, provider, model: "mock", backgroundAnalysis: false },
        {
          sessionId: session.id,
          userId: user.id,
          content: "We need Razorpay and cash on delivery capped at INR 1,000.",
          expectedStateVersion: 2,
          idempotencyKey: `${suffix}-idem`,
        },
      ),
    ).rejects.toMatchObject({ code: "AI_UNAVAILABLE" });

    fail = false;
    // Retry using the incremented stateVersion=3 and same idempotencyKey
    const recovered = await submitInterviewResponse(
      { prisma, provider, model: "mock", backgroundAnalysis: false },
      {
        sessionId: session.id,
        userId: user.id,
        content: "We need Razorpay and cash on delivery capped at INR 1,000.",
        expectedStateVersion: 3,
        idempotencyKey: `${suffix}-idem`,
      },
    );
    expect(recovered).toBeTruthy();

    const sources = await prisma.sourceMessage.findMany({ where: { projectId: project.id } });
    expect(sources).toHaveLength(1);
    const turns = await prisma.interviewTurn.findMany({ where: { sessionId: session.id, role: "CLIENT" } });
    expect(turns).toHaveLength(1);
  });
});
