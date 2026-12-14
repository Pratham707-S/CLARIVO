import "dotenv/config";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AnalysisOutput, InterviewInterpretation } from "@clarivo/contracts";
import { createApp } from "../src/app.js";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";
import type { AIAnalysisInput, AIInterviewInput, AIProvider } from "../src/integrations/ai/provider.js";

const prisma = createPrismaClient();
assertSafeDestructiveTestDatabase();
const initialRequest = "Build a clothing website for wholesale and retail customers. Budget is INR 10,000.";
const initialBudget = "Budget is INR 10,000.";

class BudgetRevisionProvider implements AIProvider {
  async analyze(input: AIAnalysisInput): Promise<AnalysisOutput> {
    const source = input.messages[0];
    if (!source) throw new Error("Missing synthetic source");
    return {
      projectObjective: "Build a clothing website.",
      requirements: [
        {
          description: initialBudget,
          category: "FUNCTIONAL",
          classification: "CONFIRMED",
          evidence: [
            {
              sourceMessageId: source.id,
              quotation: initialBudget,
              startOffset: source.content.indexOf(initialBudget),
              endOffset: source.content.indexOf(initialBudget) + initialBudget.length,
            },
          ],
          unresolvedDecisions: [],
          dependencyCandidates: [],
          contradictionCandidates: [],
        },
      ],
      clarificationQuestions: [],
      clientResponsibilities: [],
      scopeAmbiguities: [],
      briefDraft: {
        objective: "Build a clothing website.",
        scope: ["Clothing website"],
        deliverables: ["Clothing website"],
        nonFunctionalRequirements: [],
        clientResponsibilities: [],
        unresolvedDecisions: [],
      },
    };
  }

  async interpretInterview(input: AIInterviewInput): Promise<InterviewInterpretation> {
    const quote = input.response;
    return {
      intent: "ANSWER",
      summary: "The client revised the budget.",
      assistantMessage: "I’ve recorded the budget change for review.",
      requirementProposals: [
        {
          requirementId: input.requirements[0]?.id ?? "missing",
          description: "Budget is INR 20,000.",
          classification: "CONFIRMED",
          evidence: [
            {
              sourceMessageId: input.responseSourceMessageId,
              quotation: quote,
              startOffset: 0,
              endOffset: quote.length,
            },
          ],
          unresolvedDecisions: [],
          changeReason: "The client changed the budget from INR 10,000 to INR 20,000.",
        },
      ],
      nextQuestion: null,
      conversationAction: "ANSWER_ONLY",
      answersCurrentQuestion: true,
      requiresHumanReview: false,
    };
  }
}

function csrfFrom(cookies: string[] | undefined): string {
  const cookie = cookies?.find((value) => value.startsWith("clarivo_csrf="));
  const token = cookie?.split(";")[0]?.slice("clarivo_csrf=".length);
  if (!token) throw new Error("Missing CSRF cookie");
  return decodeURIComponent(token);
}

async function register(app: ReturnType<typeof createApp>, email: string) {
  const agent = request.agent(app);
  const response = await agent.post("/api/v1/auth/register").send({ email, password: "correct horse battery staple" });
  expect(response.status).toBe(201);
  return { agent, csrf: csrfFrom(response.headers["set-cookie"]) };
}

beforeAll(async () => {
  await prisma.$connect();
  await prisma.telegramDelivery.deleteMany();
  await prisma.telegramUpdate.deleteMany();
  await prisma.telegramConnection.deleteMany();
  await prisma.telegramLinkToken.deleteMany();
  await prisma.requirementEvidence.deleteMany();
  await prisma.projectBlocker.deleteMany();
  await prisma.requirementDependency.deleteMany();
  await prisma.requirementConflict.deleteMany();
  await prisma.requirementVersion.deleteMany();
  await prisma.executionTaskDependency.deleteMany();
  await prisma.executionMilestoneRequirement.deleteMany();
  await prisma.executionTaskRequirement.deleteMany();
  await prisma.executionPlanRequirement.deleteMany();
  await prisma.requirement.deleteMany();
  await prisma.clarification.deleteMany();
  await prisma.briefDraft.deleteMany();
  await prisma.analysisRun.deleteMany();
  await prisma.idempotencyRecord.deleteMany();
  await prisma.auditEvent.deleteMany();
  await prisma.interviewResponse.deleteMany();
  await prisma.interviewTurn.deleteMany();
  await prisma.interviewQuestion.deleteMany();
  await prisma.interviewSession.deleteMany();
  await prisma.sourceMessage.deleteMany();
  await prisma.projectMember.deleteMany();
  await prisma.session.deleteMany();
  await prisma.project.deleteMany();
  await prisma.user.deleteMany();
});

afterAll(async () => prisma.$disconnect());

describe("final EGRR persistence verification", () => {
  it("persists, revises, invalidates approval, rejects duplicates, and resumes safely", async () => {
    const provider = new BudgetRevisionProvider();
    const app = createApp({ prisma, aiProvider: provider });
    const owner = await register(app, `final-egrr-${Date.now()}@example.com`);
    const project = await owner.agent
      .post("/api/v1/projects")
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "final-egrr-project")
      .send({ name: "Final EGRR verification" });
    expect(project.status).toBe(201);
    const projectId = project.body.project.id as string;
    const source = await owner.agent
      .post(`/api/v1/projects/${projectId}/messages`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "final-egrr-source")
      .send({ content: initialRequest, channel: "website" });
    expect(source.status).toBe(201);

    const analysis = await owner.agent
      .post(`/api/v1/projects/${projectId}/analysis`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "final-egrr-analysis")
      .send({});
    expect(analysis.status).toBe(201);
    const requirements = await owner.agent.get(`/api/v1/projects/${projectId}/requirements`);
    const requirement = requirements.body.requirements[0];
    expect(requirement.description).toBe(initialBudget);
    expect(requirement.validationStatus).toBe("VALID");
    expect(requirement.evidence[0].quotation).toBe(initialBudget);
    const requirementId = requirement.id as string;

    const approved = await owner.agent
      .post(`/api/v1/projects/${projectId}/requirements/${requirementId}/approve`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "final-egrr-approve-1")
      .send({ expectedVersion: 1 });
    expect(approved.status).toBe(200);
    expect(approved.body.requirement.approvalStatus).toBe("APPROVED");

    const sessionResponse = await owner.agent
      .post(`/api/v1/projects/${projectId}/interviews`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "final-egrr-interview")
      .send({});
    expect(sessionResponse.status).toBe(201);
    const sessionId = sessionResponse.body.session.id as string;
    const responseText = "Actually, the budget is INR 20,000.";
    const response = await owner.agent
      .post(`/api/v1/projects/${projectId}/interviews/${sessionId}/responses`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "final-egrr-budget-revision")
      .send({ content: responseText, expectedStateVersion: sessionResponse.body.session.stateVersion });
    expect(response.status).toBe(201);

    const revised = await owner.agent.get(`/api/v1/projects/${projectId}/requirements`);
    const current = revised.body.requirements.find((item: { id: string }) => item.id === requirementId);
    expect(current.description).toBe("Budget is INR 20,000.");
    expect(current.version).toBe(2);
    expect(current.approvalStatus).toBe("PENDING");
    expect(current.validationStatus).toBe("VALID");
    const revisionEvidence = current.evidence.find((item: { quotation: string }) => item.quotation === responseText);
    expect(revisionEvidence).toBeDefined();
    expect(revisionEvidence?.sourceMessageId).not.toBe(source.body.message.id);

    const duplicateRevision = await owner.agent
      .post(`/api/v1/projects/${projectId}/requirements/${requirementId}/revisions`)
      .set("x-csrf-token", owner.csrf)
      .send({
        description: "Budget is INR 20,000.",
        classification: "CONFIRMED",
        evidence: [
          {
            sourceMessageId: current.evidence[0].sourceMessageId,
            quotation: responseText,
            startOffset: 0,
            endOffset: responseText.length,
          },
        ],
        unresolvedDecisions: [],
        changeReason: "Duplicate revision attempt.",
        expectedVersion: 1,
      });
    expect(duplicateRevision.status).toBe(409);

    const paused = await owner.agent
      .post(`/api/v1/projects/${projectId}/interviews/${sessionId}/pause`)
      .set("x-csrf-token", owner.csrf)
      .send({ reason: "Testing pause persistence", expectedStateVersion: response.body.session.stateVersion });
    expect(paused.body.status).toBe("PAUSED");
    const resumed = await owner.agent
      .post(`/api/v1/projects/${projectId}/interviews/${sessionId}/resume`)
      .set("x-csrf-token", owner.csrf)
      .send({ expectedStateVersion: paused.body.stateVersion });
    expect(resumed.body.status).toBe("ACTIVE");

    const persisted = await prisma.requirement.findUniqueOrThrow({
      where: { id: requirementId },
      include: { versions: { orderBy: { version: "asc" } }, evidence: true },
    });
    expect(persisted.versions.map((version) => version.approvalStatus)).toEqual(["APPROVED", "PENDING"]);
    expect(persisted.versions.at(-1)?.approvalStatus).toBe("PENDING");
    expect(persisted.evidence.some((item) => item.quotation === initialBudget)).toBe(true);
    expect(persisted.evidence.some((item) => item.quotation === responseText)).toBe(true);
  });
});
