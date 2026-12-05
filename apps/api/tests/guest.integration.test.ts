import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { AIProvider } from "../src/integrations/ai/provider.js";
import { AIProviderError } from "../src/integrations/ai/provider.js";

const source = "Build a website with a contact form for a small business.";
const contactStart = source.indexOf("contact form");

class GuestProvider implements AIProvider {
  async analyze() {
    return {
      projectObjective: "Build a small business website.",
      requirements: [
        {
          description: "The website includes a contact form.",
          category: "FUNCTIONAL" as const,
          classification: "CONFIRMED" as const,
          evidence: [
            {
              sourceMessageId: "guest-request",
              quotation: "contact form",
              startOffset: contactStart,
              endOffset: contactStart + "contact form".length,
            },
          ],
          unresolvedDecisions: [],
          dependencyCandidates: [],
          contradictionCandidates: [],
        },
      ],
      clarificationQuestions: [{ question: "Which fields should the form collect?", priority: "HIGH" as const }],
      clientResponsibilities: [],
      scopeAmbiguities: [],
      briefDraft: {
        objective: "Build a small business website.",
        scope: ["Contact form website"],
        deliverables: ["Responsive website"],
        nonFunctionalRequirements: [],
        clientResponsibilities: [],
        unresolvedDecisions: [],
      },
    };
  }
  async interpretInterview() {
    throw new Error("unused");
  }
}

class TimeoutProvider extends GuestProvider {
  override async analyze() {
    throw new AIProviderError("AI_TIMEOUT", "The AI service timed out.", true);
  }
}

describe("public guest analysis", () => {
  it("returns an isolated evidence-backed brief without creating a project", async () => {
    const prisma = { project: { count: async () => 0 } } as never;
    const response = await request(createApp({ prisma, aiProvider: new GuestProvider() }))
      .post("/api/v1/guest/analysis")
      .send({ request: source });
    expect(response.status).toBe(200);
    expect(response.body.originalRequest).toBe(source);
    expect(response.body.confirmedRequirements[0].evidence[0].validationStatus).toBe("VALID");
    expect(response.body.copyReadyBrief).toContain("# Project Brief");
    expect(response.body.editableBrief.deliverables).toEqual(["Responsive website"]);
  });

  it("validates guest input and returns safe provider errors", async () => {
    const app = createApp({ prisma: {} as never, aiProvider: new TimeoutProvider() });
    const invalid = await request(app).post("/api/v1/guest/analysis").send({ request: "too short" });
    expect(invalid.status).toBe(400);
    const failed = await request(app).post("/api/v1/guest/analysis").send({ request: source });
    expect(failed.status).toBe(503);
    expect(failed.body.error.code).toBe("AI_TIMEOUT");
    expect(failed.body.error.message).not.toContain("stack");
  });
});
