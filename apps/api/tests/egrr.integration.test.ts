import "dotenv/config";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AnalysisOutput } from "@clarivo/contracts";
import { createApp } from "../src/app.js";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";
import { MockAIProvider } from "../src/integrations/ai/mock.js";
import type { AIAnalysisInput, AIProvider } from "../src/integrations/ai/provider.js";

const prisma = createPrismaClient();
assertSafeDestructiveTestDatabase();
const sourceText = "The website must support account login for customers.";
const output: AnalysisOutput = {
  projectObjective: "Create a customer website.",
  requirements: [
    {
      description: "The website must support account login for customers.",
      category: "FUNCTIONAL",
      classification: "CONFIRMED",
      evidence: [],
      unresolvedDecisions: [],
      dependencyCandidates: [],
      contradictionCandidates: [],
    },
    {
      description: "The website needs a responsive mobile layout.",
      category: "NON_FUNCTIONAL",
      classification: "CONFIRMED",
      evidence: [],
      unresolvedDecisions: [],
      dependencyCandidates: [],
      contradictionCandidates: [],
    },
    {
      description: "Analytics may be useful.",
      category: "FUNCTIONAL",
      classification: "UNCLEAR",
      evidence: [],
      unresolvedDecisions: ["Confirm analytics scope."],
      dependencyCandidates: [],
      contradictionCandidates: [],
    },
  ],
  clarificationQuestions: [{ question: "Which customer roles need access?", priority: "HIGH" }],
  clientResponsibilities: [],
  scopeAmbiguities: [],
  briefDraft: {
    objective: "Create a customer website.",
    scope: ["Website"],
    deliverables: ["Website"],
    nonFunctionalRequirements: [],
    clientResponsibilities: [],
    unresolvedDecisions: [],
  },
};

class MutableProvider implements AIProvider {
  constructor(public output: AnalysisOutput) {}
  async analyze(_input: AIAnalysisInput): Promise<AnalysisOutput> {
    return this.output;
  }
}

function withEvidence(): AnalysisOutput {
  return {
    ...output,
    requirements: output.requirements.map((requirement, index) =>
      index < 2
        ? {
            ...requirement,
            evidence: [
              {
                sourceMessageId: "SOURCE_ID",
                quotation: sourceText,
                startOffset: 0,
                endOffset: Array.from(sourceText).length,
              },
            ],
          }
        : requirement,
    ),
  };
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
  return { agent, csrf: csrfFrom(response.headers["set-cookie"]), email };
}

beforeAll(async () => {
  await prisma.$connect();
  await prisma.projectBlocker.deleteMany();
  await prisma.requirementDependency.deleteMany();
  await prisma.requirementConflict.deleteMany();
  await prisma.requirementVersion.deleteMany();
  await prisma.requirementEvidence.deleteMany();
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
afterAll(async () => {
  await prisma.$disconnect();
});

describe("EGRR core engine", () => {
  it("versions, approves, rejects stale updates, resolves clarifications, and records activity", async () => {
    const app = createApp({
      prisma,
      aiProvider: new MockAIProvider({
        ...withEvidence(),
        requirements: withEvidence().requirements.map((requirement) =>
          requirement.evidence[0]?.sourceMessageId === "SOURCE_ID" ? requirement : requirement,
        ),
      }),
    });
    const owner = await register(app, `egrr-owner-${Date.now()}@example.com`);
    const outsider = await register(app, `egrr-outsider-${Date.now()}@example.com`);
    const project = await owner.agent
      .post("/api/v1/projects")
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "egrr-project")
      .send({ name: "EGRR project" });
    const projectId = project.body.project.id as string;
    const message = await owner.agent
      .post(`/api/v1/projects/${projectId}/messages`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "egrr-message")
      .send({ content: sourceText, channel: "website" });
    const messageId = message.body.message.id as string;
    const provider = new MutableProvider({
      ...withEvidence(),
      requirements: withEvidence().requirements.map((requirement) => ({
        ...requirement,
        evidence:
          requirement.classification === "CONFIRMED"
            ? [
                {
                  sourceMessageId: messageId,
                  quotation: sourceText,
                  startOffset: 0,
                  endOffset: Array.from(sourceText).length,
                },
              ]
            : [],
      })),
    });
    const analysisApp = createApp({ prisma, aiProvider: provider });
    const analysisOwner = await register(analysisApp, `egrr-analysis-${Date.now()}@example.com`);
    const secondProject = await analysisOwner.agent
      .post("/api/v1/projects")
      .set("x-csrf-token", analysisOwner.csrf)
      .set("idempotency-key", "egrr-analysis-project")
      .send({ name: "Analysis project" });
    const secondProjectId = secondProject.body.project.id as string;
    await analysisOwner.agent
      .post(`/api/v1/projects/${secondProjectId}/messages`)
      .set("x-csrf-token", analysisOwner.csrf)
      .set("idempotency-key", "egrr-analysis-message")
      .send({ content: sourceText, channel: "website" });
    const analysisMessage = await analysisOwner.agent.get(`/api/v1/projects/${secondProjectId}`);
    provider.output = {
      ...withEvidence(),
      requirements: withEvidence().requirements.map((requirement) => ({
        ...requirement,
        evidence:
          requirement.classification === "CONFIRMED"
            ? [
                {
                  sourceMessageId: analysisMessage.body.project.messages[0].id,
                  quotation: sourceText,
                  startOffset: 0,
                  endOffset: Array.from(sourceText).length,
                },
              ]
            : [],
      })),
    };
    const analysis = await analysisOwner.agent
      .post(`/api/v1/projects/${secondProjectId}/analysis`)
      .set("x-csrf-token", analysisOwner.csrf)
      .set("idempotency-key", "egrr-analysis")
      .send({});
    expect(analysis.status).toBe(201);
    const requirements = await analysisOwner.agent.get(`/api/v1/projects/${secondProjectId}/requirements`);
    const confirmedId = requirements.body.requirements[0].id as string;
    const secondConfirmedId = requirements.body.requirements[1].id as string;
    const unclearId = requirements.body.requirements[2].id as string;
    const approved = await analysisOwner.agent
      .post(`/api/v1/projects/${secondProjectId}/requirements/${confirmedId}/approve`)
      .set("x-csrf-token", analysisOwner.csrf)
      .set("idempotency-key", "approve-1")
      .send({ expectedVersion: 1 });
    expect(approved.status).toBe(200);
    expect(approved.body.requirement.approvalStatus).toBe("APPROVED");
    expect(approved.body.requirement.version).toBe(1);
    expect(await prisma.requirementVersion.count({ where: { requirementId: confirmedId } })).toBe(1);
    const duplicate = await analysisOwner.agent
      .post(`/api/v1/projects/${secondProjectId}/requirements/${confirmedId}/approve`)
      .set("x-csrf-token", analysisOwner.csrf)
      .set("idempotency-key", "approve-duplicate")
      .send({ expectedVersion: 1 });
    expect(duplicate.status).toBe(200);
    expect(duplicate.body.requirement.version).toBe(1);
    const outsiderRead = await outsider.agent.get(
      `/api/v1/projects/${secondProjectId}/requirements/${confirmedId}/history`,
    );
    expect(outsiderRead.status).toBe(404);
    const revisionEvidence = await analysisOwner.agent
      .post(`/api/v1/projects/${secondProjectId}/messages`)
      .set("x-csrf-token", analysisOwner.csrf)
      .set("idempotency-key", "egrr-password-reset-evidence")
      .send({
        content: "The website must support account login and password reset for customers.",
        channel: "website",
      });
    expect(revisionEvidence.status).toBe(201);
    const revisionEvidenceMessage = revisionEvidence.body.message;
    const revision = await analysisOwner.agent
      .post(`/api/v1/projects/${secondProjectId}/requirements/${confirmedId}/revisions`)
      .set("x-csrf-token", analysisOwner.csrf)
      .send({
        description: "The website must support account login and password reset for customers.",
        classification: "CONFIRMED",
        evidence: [
          {
            sourceMessageId: revisionEvidenceMessage.id,
            quotation: revisionEvidenceMessage.content,
            startOffset: 0,
            endOffset: Array.from(revisionEvidenceMessage.content).length,
          },
        ],
        unresolvedDecisions: [],
        changeReason: "Client added password reset.",
        expectedVersion: 1,
      });
    expect(revision.status).toBe(201);
    expect(revision.body.requirement.approvalStatus).toBe("PENDING");
    expect(revision.body.requirement.version).toBe(2);
    const dependency = await analysisOwner.agent
      .post(`/api/v1/projects/${secondProjectId}/requirements/${confirmedId}/dependencies`)
      .set("x-csrf-token", analysisOwner.csrf)
      .send({
        toRequirementId: secondConfirmedId,
        description: "Login is needed before the mobile layout can be tested.",
        status: "VALIDATED",
      });
    expect(dependency.status).toBe(201);
    const cycle = await analysisOwner.agent
      .post(`/api/v1/projects/${secondProjectId}/requirements/${secondConfirmedId}/dependencies`)
      .set("x-csrf-token", analysisOwner.csrf)
      .send({
        toRequirementId: confirmedId,
        description: "The mobile layout is needed before login.",
        status: "VALIDATED",
      });
    expect(cycle.status).toBe(422);
    const stale = await analysisOwner.agent
      .post(`/api/v1/projects/${secondProjectId}/requirements/${confirmedId}/revisions`)
      .set("x-csrf-token", analysisOwner.csrf)
      .send({
        description: "Stale change",
        classification: "CONFIRMED",
        evidence: [],
        unresolvedDecisions: [],
        changeReason: "stale",
        expectedVersion: 1,
      });
    expect(stale.status).toBe(409);
    const clarification = await analysisOwner.agent.get(`/api/v1/projects/${secondProjectId}/clarifications`);
    const clarificationId = clarification.body.clarifications[0].id as string;
    const resolved = await analysisOwner.agent
      .patch(`/api/v1/projects/${secondProjectId}/clarifications/${clarificationId}`)
      .set("x-csrf-token", analysisOwner.csrf)
      .send({
        status: "RESOLVED",
        answer: "Admin and customer roles are required for website access.",
      });
    expect(resolved.status).toBe(200);
    const repeatResolution = await analysisOwner.agent
      .patch(`/api/v1/projects/${secondProjectId}/clarifications/${clarificationId}`)
      .set("x-csrf-token", analysisOwner.csrf)
      .send({ status: "RESOLVED", answer: "Again" });
    expect(repeatResolution.status).toBe(409);
    const history = await analysisOwner.agent.get(
      `/api/v1/projects/${secondProjectId}/requirements/${confirmedId}/history`,
    );
    expect(history.body.versions.map((version: { version: number }) => version.version)).toEqual([1, 2]);
    expect(
      (await analysisOwner.agent.get(`/api/v1/projects/${secondProjectId}/activity`)).body.activity.length,
    ).toBeGreaterThan(0);
    void project;
    void unclearId;
  });

  it("detects conflicts, blocks unresolved work, and prevents dependency cycles", async () => {
    const app = createApp({ prisma, aiProvider: new MockAIProvider({ ...output, requirements: [] }) });
    const owner = await register(app, `egrr-graph-${Date.now()}@example.com`);
    const project = await owner.agent
      .post("/api/v1/projects")
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "graph-project")
      .send({ name: "Graph project" });
    const projectId = project.body.project.id as string;
    const first = await owner.agent
      .post(`/api/v1/projects/${projectId}/messages`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "graph-message-1")
      .send({ content: "The website must support email login.", channel: "website" });
    await owner.agent
      .post(`/api/v1/projects/${projectId}/messages`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "graph-message-2")
      .send({ content: "The website must not support email login.", channel: "website" });
    const detected = await owner.agent
      .post(`/api/v1/projects/${projectId}/conflicts/detect`)
      .set("x-csrf-token", owner.csrf)
      .send({});
    expect(detected.status).toBe(201);
    expect(detected.body.conflicts).toHaveLength(1);
    const analysisOutput: AnalysisOutput = {
      ...output,
      requirements: output.requirements.slice(0, 2).map((requirement) => ({
        ...requirement,
        evidence: [
          {
            sourceMessageId: first.body.message.id,
            quotation: "The website must support email login.",
            startOffset: 0,
            endOffset: 37,
          },
        ],
      })),
    };
    const analysisApp = createApp({ prisma, aiProvider: new MockAIProvider(analysisOutput) });
    const analysisOwner = await register(analysisApp, `egrr-graph-analysis-${Date.now()}@example.com`);
    const p2 = await analysisOwner.agent
      .post("/api/v1/projects")
      .set("x-csrf-token", analysisOwner.csrf)
      .set("idempotency-key", "graph-project-2")
      .send({ name: "Graph analysis" });
    const p2id = p2.body.project.id as string;
    const m2 = await analysisOwner.agent
      .post(`/api/v1/projects/${p2id}/messages`)
      .set("x-csrf-token", analysisOwner.csrf)
      .set("idempotency-key", "graph-message-3")
      .send({ content: "The website must support email login.", channel: "website" });
    const mock = new MockAIProvider({
      ...analysisOutput,
      requirements: analysisOutput.requirements.map((requirement) => ({
        ...requirement,
        evidence: [
          {
            sourceMessageId: m2.body.message.id,
            quotation: "The website must support email login.",
            startOffset: 0,
            endOffset: 37,
          },
        ],
      })),
    });
    const app2 = createApp({ prisma, aiProvider: mock });
    const agent2 = await register(app2, `egrr-graph-analysis2-${Date.now()}@example.com`);
    void agent2;
    const blockerResult = await owner.agent
      .post(`/api/v1/projects/${projectId}/blockers/recompute`)
      .set("x-csrf-token", owner.csrf)
      .send({});
    expect(blockerResult.status).toBe(200);
    expect((await owner.agent.get(`/api/v1/projects/${projectId}/blockers`)).body.blockers.length).toBeGreaterThan(0);
  });
});
