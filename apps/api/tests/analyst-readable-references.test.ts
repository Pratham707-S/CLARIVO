import { describe, expect, it } from "vitest";
import { askAnalyst, redactAnalystReferences } from "../src/application/analyst.js";
import type { PrismaClient } from "@prisma/client";
import type { AIProvider } from "../src/integrations/ai/provider.js";

describe("AI Analyst user-facing references", () => {
  it("replaces internal requirement IDs and reference aliases with readable titles", () => {
    const requirementId = "cmxrequirementprivate123";
    const titles = new Map([
      [requirementId, "Customers can choose delivery time slots"],
      ["req-1", "Customers can choose delivery time slots"],
    ]);
    const answer = `For ${requirementId} (req-1), I recommend validating available delivery windows.`;
    const readable = redactAnalystReferences(answer, titles);

    expect(readable).toContain("Customers can choose delivery time slots");
    expect(readable).not.toContain(requirementId);
    expect(readable).not.toContain("req-1");
  });

  it("keeps database IDs out of the model context and remaps validated citations internally", async () => {
    const requirementId = "cmxprivateRequirement001";
    const sourceId = "cmxprivateSourceMessage001";
    const quotation = "Customers choose a delivery window.";
    const savedMessages: Array<Record<string, unknown>> = [];
    let modelContext = "";
    const project = {
      id: "cmxprivateProject001",
      name: "Delivery booking",
      messages: [{ id: sourceId, channel: "website", content: quotation }],
      requirements: [
        {
          id: requirementId,
          description: "Customers can choose delivery time slots",
          classification: "CONFIRMED",
          approvalStatus: "PENDING",
          validationStatus: "VALID",
          version: 1,
          evidence: [
            {
              id: "cmxprivateEvidence001",
              sourceMessageId: sourceId,
              quotation,
              validationStatus: "VALID",
            },
          ],
        },
      ],
      clarifications: [],
      conflicts: [],
      dependencies: [],
      blockers: [],
      technicalPlans: [],
    };
    const transaction = {
      analystMessage: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          savedMessages.push(data);
        },
      },
    };
    const prisma = {
      idempotencyRecord: {
        findUnique: async () => null,
        create: async () => undefined,
        update: async () => undefined,
        delete: async () => undefined,
      },
      project: { findFirst: async () => project },
      analystConversation: {
        create: async () => ({ id: "conversation-1" }),
        findFirst: async () => null,
      },
      $transaction: async (work: (tx: typeof transaction) => Promise<unknown>) => work(transaction),
    } as unknown as PrismaClient;
    const provider = {
      async analyst(input: { projectContext: string }) {
        modelContext = input.projectContext;
        return {
          answer: "For req-1, use delivery slots; evidence is in source-1.",
          citations: [{ requirementId: "req-1", sourceMessageId: "source-1", quotation }],
          actions: [{ type: "VIEW_REQUIREMENT", label: "Review requirement", targetId: "req-1" }],
          needsHumanReview: false,
        };
      },
    } as unknown as AIProvider;

    const result = await askAnalyst(
      { prisma, provider, model: "test" },
      {
        projectId: project.id,
        userId: "developer-1",
        message: "Recommend how to handle delivery scheduling.",
        idempotencyKey: "analyst-reference-test",
      },
    );

    expect(modelContext).not.toContain(requirementId);
    expect(modelContext).not.toContain(sourceId);
    expect(modelContext).not.toContain(project.id);
    expect(result.response.answer).toContain("Customers can choose delivery time slots");
    expect(result.response.answer).not.toContain("req-1");
    expect(result.response.citations[0]).toMatchObject({ requirementId, sourceMessageId: sourceId, quotation });
    expect(result.response.actions[0]?.targetId).toBe(requirementId);
    expect(savedMessages[1]?.content).toBe(result.response.answer);
  });
});
