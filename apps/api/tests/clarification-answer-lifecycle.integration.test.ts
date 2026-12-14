import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runProjectAnalysis } from "../src/application/analysis.js";
import { evaluateReadiness } from "../src/application/readiness.js";
import { updateClarification } from "../src/application/egrr.js";
import { getProjectClientView } from "../src/application/client-view.js";
import { reconcileProjectClarifications } from "../src/application/clarification-reconciliation.js";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { ClientClarificationHistoryEntrySchema, type AnalysisOutput } from "@clarivo/contracts";
import type { AIAnalysisInput, AIProvider } from "../src/integrations/ai/provider.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";

assertSafeDestructiveTestDatabase();
const prisma = createPrismaClient();
const clarificationText = "Please confirm delivery time slots and whether Cash on Delivery is supported.";
const completeAnswer =
  "Customers should be able to choose delivery time slots between 9 AM and 7 PM. We accept online payments only. Cash on Delivery is not supported.";
let testProjectId: string | null = null;
let testUserId: string | null = null;

class ClarificationProvider implements AIProvider {
  requirementId: string | null = null;
  async analyze(input: AIAnalysisInput): Promise<AnalysisOutput> {
    const answer = input.messages.find((message) => message.content === completeAnswer);
    const source = answer ?? input.messages.find((message) => message.content === clarificationText)!;
    const updated = Boolean(answer);
    const description = updated
      ? "Customers can choose delivery time slots between 9 AM and 7 PM; payments are online only and Cash on Delivery is excluded."
      : "Customers can choose delivery time slots and pay online or by Cash on Delivery.";
    return {
      projectObjective: "Appointment and delivery booking",
      requirements: [
        {
          description,
          category: "FUNCTIONAL",
          classification: updated ? "CONFIRMED" : "UNCLEAR",
          evidence: [
            {
              sourceMessageId: source.id,
              quotation: updated ? completeAnswer : clarificationText,
              startOffset: 0,
              endOffset: Array.from(updated ? completeAnswer : clarificationText).length,
            },
          ],
          unresolvedDecisions: updated ? [] : ["Confirm delivery time slots and payment methods."],
          dependencyCandidates: [],
          contradictionCandidates: [],
        },
      ],
      clarificationQuestions: updated
        ? []
        : [
            {
              question: "What delivery time slots and payment methods should customers be able to choose?",
              priority: "HIGH",
            },
          ],
      clientResponsibilities: [],
      scopeAmbiguities: updated ? ["Cash on Delivery is not supported."] : [],
      briefDraft: {
        objective: "Appointment and delivery booking",
        scope: [description],
        deliverables: ["Booking website"],
        nonFunctionalRequirements: [],
        clientResponsibilities: [],
        unresolvedDecisions: updated ? [] : ["Confirm delivery time slots and payment methods."],
      },
      intelligence:
        updated && this.requirementId
          ? {
              contradictions: [
                {
                  kind: "REVISION",
                  requirementId: this.requirementId,
                  proposedDescription: description,
                  sourceMessageId: answer!.id,
                  evidenceQuotation: completeAnswer,
                  rationale: "The client answered the linked delivery and payment clarification.",
                },
              ],
              dependencies: [],
              scopeImpacts: [],
              facts: [],
            }
          : { contradictions: [], dependencies: [], scopeImpacts: [], facts: [] },
    };
  }
  async answerDeveloperAnalyst() {
    return { answer: "Use the supported project context.", citations: [], actions: [], needsHumanReview: false };
  }
}

describe("clarification answer to evidence-backed requirement lifecycle", () => {
  beforeAll(async () => prisma.$connect());
  afterAll(async () => {
    if (testProjectId) {
      await prisma.requirementEvidence.deleteMany({ where: { requirement: { projectId: testProjectId } } });
      await prisma.requirementConflict.deleteMany({ where: { projectId: testProjectId } });
      await prisma.sourceMessage.deleteMany({ where: { projectId: testProjectId } });
      await prisma.project.deleteMany({ where: { id: testProjectId } });
    }
    if (testUserId) await prisma.user.deleteMany({ where: { id: testUserId } });
    await prisma.$disconnect();
  });

  it("keeps incomplete answers open, then versions a complete delivery/payment answer with traceable evidence", async () => {
    const suffix = `${Date.now()}-clarification-lifecycle`;
    const user = await prisma.user.create({
      data: { email: `${suffix}@example.com`, passwordHash: "test-hash" },
    });
    testUserId = user.id;
    const project = await prisma.project.create({
      data: { name: "Delivery clarification lifecycle", members: { create: { userId: user.id, role: "CLIENT" } } },
    });
    testProjectId = project.id;
    const source = await prisma.sourceMessage.create({
      data: { projectId: project.id, channel: "website", content: clarificationText },
    });
    const provider = new ClarificationProvider();

    await runProjectAnalysis(
      { prisma, provider, model: "focused-test" },
      { projectId: project.id, idempotencyKey: `${suffix}-initial` },
    );
    const requirement = await prisma.requirement.findFirstOrThrow({ where: { projectId: project.id } });
    provider.requirementId = requirement.id;
    let clarification = await prisma.clarification.findFirstOrThrow({
      where: { projectId: project.id, status: "OPEN" },
    });

    const legacyAnswer = await prisma.sourceMessage.create({
      data: { projectId: project.id, channel: "client-portal", content: "Customers may choose a delivery slot." },
    });
    await prisma.clarification.update({ where: { id: clarification.id }, data: { status: "RESOLVED" } });
    await prisma.auditEvent.create({
      data: {
        projectId: project.id,
        actorId: user.id,
        action: "CLARIFICATION_RESOLVED",
        metadata: { clarificationId: clarification.id, sourceMessageId: legacyAnswer.id },
      },
    });
    await reconcileProjectClarifications(prisma, { projectId: project.id, actorId: user.id });
    clarification = await prisma.clarification.findUniqueOrThrow({ where: { id: clarification.id } });
    expect(clarification.status).toBe("OPEN");

    const partialAnswer = "Maybe COD could work, but we have not decided yet.";
    const partialProvider: AIProvider = {
      ...provider,
      async analyze(input) {
        return {
          ...(await provider.analyze(input)),
          requirements: [
            {
              description: requirement.description,
              category: requirement.category,
              classification: "UNCLEAR",
              evidence: [
                {
                  sourceMessageId: source.id,
                  quotation: clarificationText,
                  startOffset: 0,
                  endOffset: Array.from(clarificationText).length,
                },
              ],
              unresolvedDecisions: ["Confirm delivery time slots and payment methods."],
              dependencyCandidates: [],
              contradictionCandidates: [],
            },
          ],
          clarificationQuestions: [{ question: clarification.question, priority: clarification.priority }],
          intelligence: { contradictions: [], dependencies: [], scopeImpacts: [], facts: [] },
        };
      },
    };

    const partial = await updateClarification(prisma, {
      projectId: project.id,
      clarificationId: clarification.id,
      userId: user.id,
      status: "RESOLVED",
      answer: partialAnswer,
      provider: partialProvider,
      model: "focused-test",
    });
    expect(partial.status).toBe("OPEN");
    expect(await prisma.sourceMessage.count({ where: { projectId: project.id, content: partialAnswer } })).toBe(1);
    await updateClarification(prisma, {
      projectId: project.id,
      clarificationId: clarification.id,
      userId: user.id,
      status: "RESOLVED",
      answer: partialAnswer,
      provider: partialProvider,
      model: "focused-test",
    });
    expect(await prisma.sourceMessage.count({ where: { projectId: project.id, content: partialAnswer } })).toBe(1);

    const resolved = await updateClarification(prisma, {
      projectId: project.id,
      clarificationId: clarification.id,
      userId: user.id,
      status: "RESOLVED",
      answer: completeAnswer,
      provider,
      model: "focused-test",
    });
    expect(resolved.status).toBe("RESOLVED");

    const current = await prisma.requirement.findUniqueOrThrow({
      where: { id: requirement.id },
      include: { evidence: true, versions: { orderBy: { version: "asc" } } },
    });
    expect(current.version).toBe(2);
    expect(current.classification).toBe("CONFIRMED");
    expect(current.approvalStatus).toBe("PENDING");
    expect(current.description).toContain("9 AM and 7 PM");
    expect(current.description).toContain("Cash on Delivery is excluded");
    expect(
      current.evidence.some((item) => item.sourceMessageId !== source.id && item.quotation === completeAnswer),
    ).toBe(true);
    expect(current.versions.map((version) => version.version)).toEqual([1, 2]);
    expect(current.versions[0]?.description).toBe(requirement.description);
    expect((await evaluateReadiness(prisma, { projectId: project.id, actorId: user.id })).status).toBe("BLOCKED");
    const view = await getProjectClientView(prisma, { projectId: project.id, clientUserId: user.id });
    expect(view.clarifications).toHaveLength(0);
    expect(view.requirements.find((item) => item.id === requirement.id)?.evidence).toEqual(
      expect.arrayContaining([expect.objectContaining({ sourceChannel: "client-portal", quotation: completeAnswer })]),
    );
    expect(view.clarificationHistory).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: clarification.id,
          status: "RESOLVED",
          answer: completeAnswer,
          evidence: expect.objectContaining({ channel: "client-portal" }),
        }),
      ]),
    );
    const resolvedHistory = view.clarificationHistory.find((item) => item.id === clarification.id);
    expect(ClientClarificationHistoryEntrySchema.safeParse(resolvedHistory).success).toBe(true);
  });
});
