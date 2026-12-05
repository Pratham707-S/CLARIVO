import "dotenv/config";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import type { AIAnalysisInput, AIInterviewInput, AIProvider } from "../src/integrations/ai/provider.js";
import type { AnalysisOutput, InterviewInterpretation } from "@clarivo/contracts";

const prisma = createPrismaClient();

function csrfFrom(cookies: string[] | undefined): string {
  const cookie = cookies?.find((value) => value.startsWith("clarivo_csrf="));
  const token = cookie?.split(";")[0]?.slice("clarivo_csrf=".length);
  if (!token) throw new Error("Missing CSRF cookie");
  return decodeURIComponent(token);
}

class InterviewProvider implements AIProvider {
  async analyze(_input: AIAnalysisInput): Promise<AnalysisOutput> {
    return {
      projectObjective: "Clarify a contact form.",
      requirements: [
        {
          description: "The contact form needs defined fields.",
          category: "FUNCTIONAL",
          classification: "UNCLEAR",
          evidence: [],
          unresolvedDecisions: ["Which fields should the contact form collect?"],
          dependencyCandidates: [],
          contradictionCandidates: [],
        },
      ],
      clarificationQuestions: [{ question: "Which fields should the contact form collect?", priority: "HIGH" }],
      clientResponsibilities: [],
      scopeAmbiguities: [],
      briefDraft: {
        objective: "Clarify a contact form.",
        scope: [],
        deliverables: [],
        nonFunctionalRequirements: [],
        clientResponsibilities: [],
        unresolvedDecisions: ["Contact form fields"],
      },
    };
  }

  async interpretInterview(input: AIInterviewInput): Promise<InterviewInterpretation> {
    const quote = input.response;
    return {
      intent: "ANSWER",
      summary: "The client identified the required contact form fields.",
      assistantMessage: "Samajh gaya — name aur email capture karna hai. Payment ya notification bhi chahiye?",
      requirementProposals: [
        {
          requirementId: input.requirements[0]!.id,
          description: "The contact form must collect the client's name and email address.",
          classification: "CONFIRMED",
          evidence: [
            {
              sourceMessageId: input.responseSourceMessageId,
              quotation: quote,
              startOffset: 0,
              endOffset: Array.from(quote).length,
            },
          ],
          unresolvedDecisions: [],
          changeReason: "Client answered the interview question.",
        },
      ],
      nextQuestion: null,
      requiresHumanReview: false,
    };
  }
}

async function register(app: ReturnType<typeof createApp>, email: string) {
  const agent = request.agent(app);
  const response = await agent.post("/api/v1/auth/register").send({ email, password: "correct horse battery staple" });
  expect(response.status).toBe(201);
  return { agent, csrf: csrfFrom(response.headers["set-cookie"]) };
}

describe("adaptive client interview", () => {
  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("persists a response as source evidence, proposes an EGRR revision, and resumes idempotently", async () => {
    const app = createApp({ prisma, aiProvider: new InterviewProvider() });
    const owner = await register(app, `interview-${Date.now()}@example.com`);
    const project = await owner.agent
      .post("/api/v1/projects")
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "interview-project-1")
      .send({ name: "Adaptive interview" });
    expect(project.status).toBe(201);
    const projectId = project.body.project.id as string;
    const source = await owner.agent
      .post(`/api/v1/projects/${projectId}/messages`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "interview-message-1")
      .send({ content: "Build a contact form for the website.", channel: "website" });
    expect(source.status).toBe(201);
    const analysis = await owner.agent
      .post(`/api/v1/projects/${projectId}/analysis`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "interview-analysis-1")
      .send({});
    expect(analysis.status).toBe(201);

    const created = await owner.agent
      .post(`/api/v1/projects/${projectId}/interviews`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "interview-session-1")
      .send({});
    expect(created.status).toBe(201);
    expect(created.body.session.currentQuestion.priority).toBe("HIGH");
    const sessionId = created.body.session.id as string;
    const stateVersion = created.body.session.stateVersion as number;

    const answer = "The contact form should collect name and email.";
    const submitted = await owner.agent
      .post(`/api/v1/projects/${projectId}/interviews/${sessionId}/responses`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "interview-response-1")
      .send({ content: answer, expectedStateVersion: stateVersion });
    expect(submitted.status).toBe(201);
    expect(submitted.body.response.status).toBe("PROCESSED");
    expect(submitted.body.response.interpretation.assistantMessage).toContain("Samajh gaya");

    const requirements = await owner.agent.get(`/api/v1/projects/${projectId}/requirements`);
    expect(requirements.body.requirements[0].classification).toBe("CONFIRMED");
    expect(requirements.body.requirements[0].validationStatus).toBe("VALID");
    expect(requirements.body.requirements[0].version).toBe(2);

    const sourceCount = await prisma.sourceMessage.count({ where: { projectId } });
    const duplicate = await owner.agent
      .post(`/api/v1/projects/${projectId}/interviews/${sessionId}/responses`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "interview-response-1")
      .send({ content: answer, expectedStateVersion: stateVersion });
    expect(duplicate.status).toBe(201);
    expect(await prisma.sourceMessage.count({ where: { projectId } })).toBe(sourceCount);

    const stale = await owner.agent
      .post(`/api/v1/projects/${projectId}/interviews/${sessionId}/responses`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "interview-response-stale")
      .send({ content: "A conflicting answer.", expectedStateVersion: stateVersion });
    expect(stale.status).toBe(409);

    const summary = await owner.agent.get(`/api/v1/projects/${projectId}/interviews/${sessionId}/summary`);
    expect(summary.status).toBe(200);
    expect(
      summary.body.turns.some(
        (turn: { role: string; content: string }) => turn.role === "CLIENT" && turn.content === answer,
      ),
    ).toBe(true);
    expect(summary.body.questions[0].status).toBe("ANSWERED");
    expect(summary.body.questions.some((question: { status: string }) => question.status === "OPEN")).toBe(true);
  });

  it("isolates interview history by project membership", async () => {
    const app = createApp({ prisma, aiProvider: new InterviewProvider() });
    const owner = await register(app, `interview-isolation-owner-${Date.now()}@example.com`);
    const outsider = await register(app, `interview-isolation-outsider-${Date.now()}@example.com`);
    const project = await owner.agent
      .post("/api/v1/projects")
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "interview-isolation-project")
      .send({ name: "Private interview" });
    const created = await owner.agent
      .post(`/api/v1/projects/${project.body.project.id}/interviews`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "interview-isolation-session")
      .send({});
    expect(created.status).toBe(201);
    const response = await outsider.agent.get(
      `/api/v1/projects/${project.body.project.id}/interviews/${created.body.session.id}`,
    );
    expect(response.status).toBe(404);
  });
});
