import "dotenv/config";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";
import type { AIAnalysisInput, AIInterviewInput, AIProvider } from "../src/integrations/ai/provider.js";
import type { AnalysisOutput, InterviewInterpretation } from "@clarivo/contracts";
import { randomUUID } from "node:crypto";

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

class ReviewThenContinueProvider implements AIProvider {
  async analyze(_input: AIAnalysisInput): Promise<AnalysisOutput> {
    return {
      projectObjective: "Clarify a mobile-friendly website.",
      requirements: [],
      clarificationQuestions: [],
      clientResponsibilities: [],
      scopeAmbiguities: [],
      briefDraft: {
        objective: "Clarify a mobile-friendly website.",
        scope: [],
        deliverables: [],
        nonFunctionalRequirements: [],
        clientResponsibilities: [],
        unresolvedDecisions: [],
      },
    };
  }

  async interpretInterview(input: AIInterviewInput): Promise<InterviewInterpretation> {
    const needsReview = input.response.includes("Android") || input.response.includes("iOS");
    return {
      intent: needsReview ? "CONTRADICTORY" : "ANSWER",
      summary: needsReview ? "The requested scope needs developer review." : "The client clarified the revised scope.",
      assistantMessage: needsReview
        ? "I recorded the feasibility concern. You can still clarify the scope while it is under review."
        : "Thanks — I recorded the revised website scope and timeline.",
      requirementProposals: [],
      nextQuestion: null,
      requiresHumanReview: needsReview,
    };
  }
}

class ConversationExtractionProvider implements AIProvider {
  async analyze(input: AIAnalysisInput): Promise<AnalysisOutput> {
    const source = input.messages[0]!;
    return {
      projectObjective: "Understand an unfamiliar membership service.",
      requirements: [
        {
          description: "The membership service must let customers reserve a recurring session.",
          category: "FUNCTIONAL",
          classification: "CONFIRMED",
          evidence: [
            {
              sourceMessageId: source.id,
              quotation: "Customers can reserve a recurring session.",
              startOffset: source.content.indexOf("Customers can reserve a recurring session."),
              endOffset:
                source.content.indexOf("Customers can reserve a recurring session.") +
                Array.from("Customers can reserve a recurring session.").length,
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
        objective: "Understand an unfamiliar membership service.",
        scope: [],
        deliverables: [],
        nonFunctionalRequirements: [],
        clientResponsibilities: [],
        unresolvedDecisions: [],
      },
    };
  }

  async interpretInterview(): Promise<InterviewInterpretation> {
    return {
      intent: "ANSWER",
      summary: "The client provided more project context.",
      assistantMessage: "Thanks, I recorded that project detail.",
      requirementProposals: [],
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
    assertSafeDestructiveTestDatabase();
    await prisma.$connect();
    await prisma.idempotencyRecord.deleteMany();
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

    const refreshed = await owner.agent.get(`/api/v1/projects/${projectId}/interviews/${sessionId}`);
    expect(refreshed.status).toBe(200);
    const retried = await owner.agent
      .post(`/api/v1/projects/${projectId}/interviews/${sessionId}/responses`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "interview-response-after-refresh")
      .send({
        content: "The form should also show a confirmation message.",
        expectedStateVersion: refreshed.body.session.stateVersion,
      });
    expect(retried.status).toBe(201);
    expect(retried.body.response.status).toBe("PROCESSED");

    const summary = await owner.agent.get(`/api/v1/projects/${projectId}/interviews/${sessionId}/summary`);
    expect(summary.status).toBe(200);
    expect(
      summary.body.turns.some(
        (turn: { role: string; content: string }) => turn.role === "CLIENT" && turn.content === answer,
      ),
    ).toBe(true);
    expect(summary.body.questions[0].status).toBe("ANSWERED");
    expect(summary.body.turns.filter((turn: { role: string }) => turn.role === "CLIENT")).toHaveLength(2);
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

  it("accepts client clarification while a conflict is waiting for human review", async () => {
    const app = createApp({ prisma, aiProvider: new ReviewThenContinueProvider() });
    const reviewKey = `review-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const owner = await register(app, `interview-${reviewKey}@example.com`);
    const project = await owner.agent
      .post("/api/v1/projects")
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${reviewKey}-project`)
      .send({ name: "Conflict clarification" });
    const projectId = project.body.project.id as string;
    const created = await owner.agent
      .post(`/api/v1/projects/${projectId}/interviews`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${reviewKey}-session`)
      .send({});
    const sessionId = created.body.session.id as string;

    const conflict = await owner.agent
      .post(`/api/v1/projects/${projectId}/interviews/${sessionId}/responses`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${reviewKey}-conflict`)
      .send({
        content: "I need a website, Android and iOS apps within INR 50,000 and 15 days.",
        expectedStateVersion: created.body.session.stateVersion,
      });
    expect(conflict.status).toBe(201);
    expect(conflict.body.session.status).toBe("NEEDS_HUMAN_REVIEW");

    const clarification = await owner.agent
      .post(`/api/v1/projects/${projectId}/interviews/${sessionId}/responses`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${reviewKey}-clarification`)
      .send({
        content: "Please continue with a mobile-friendly website and a 45-day deadline.",
        expectedStateVersion: conflict.body.session.stateVersion,
      });
    expect(clarification.status).toBe(201);
    expect(clarification.body.session.status).toBe("ACTIVE");

    const history = await owner.agent.get(`/api/v1/projects/${projectId}/interviews/${sessionId}/history`);
    expect(history.body.turns.some((turn: { content: string }) => turn.content.includes("45-day"))).toBe(true);
    expect(history.body.turns.find((turn: { content: string }) => turn.content.includes("45-day"))).toMatchObject({
      sourceChannel: "interview",
      sourceCreatedAt: expect.any(String),
    });
  });

  it("extracts requirements from conversation-only projects and deduplicates repeated passes", async () => {
    const app = createApp({ prisma, aiProvider: new ConversationExtractionProvider() });
    const owner = await register(app, `interview-extraction-${Date.now()}@example.com`);
    const project = await owner.agent
      .post("/api/v1/projects")
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "conversation-extraction-project")
      .send({ name: "Membership service" });
    expect(project.status).toBe(201);
    const projectId = project.body.project.id as string;
    const sourceContent = "Customers can reserve a recurring session.";
    const source = await owner.agent
      .post(`/api/v1/projects/${projectId}/messages`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "conversation-extraction-source")
      .send({ content: sourceContent, channel: "website" });
    expect(source.status).toBe(201);

    const created = await owner.agent
      .post(`/api/v1/projects/${projectId}/interviews`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "conversation-extraction-session")
      .send({});
    expect(created.status).toBe(201);
    const sessionId = created.body.session.id as string;
    const response = await owner.agent
      .post(`/api/v1/projects/${projectId}/interviews/${sessionId}/responses`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "conversation-extraction-response")
      .send({ content: "The service should support weekly reservations.", expectedStateVersion: 1 });
    expect(response.status).toBe(201);

    const requirements = await prisma.requirement.findMany({
      where: { projectId },
      include: { evidence: true },
    });
    expect(requirements).toHaveLength(1);
    expect(requirements[0]!.classification).toBe("CONFIRMED");
    expect(requirements[0]!.validationStatus).toBe("VALID");
    expect(requirements[0]!.evidence).toHaveLength(1);

    const secondSource = await owner.agent
      .post(`/api/v1/projects/${projectId}/messages`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "conversation-extraction-source-2")
      .send({ content: sourceContent, channel: "website" });
    expect(secondSource.status).toBe(201);
    const rerun = await owner.agent
      .post(`/api/v1/projects/${projectId}/analysis`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "conversation-extraction-rerun")
      .send({});
    expect(rerun.status).toBe(201);
    expect(await prisma.requirement.count({ where: { projectId } })).toBe(1);
  });

  it("commits interview turn even when downstream analysis fails and retries analysis without duplicates", async () => {
    let failAnalysis = true;
    class PartialFailureProvider extends ConversationExtractionProvider {
      override async analyze(input: AIAnalysisInput): Promise<AnalysisOutput> {
        if (failAnalysis) {
          throw new AIProviderError("AI_UNAVAILABLE", "Simulated downstream analysis failure.", true);
        }
        return super.analyze(input);
      }
    }

    const app = createApp({ prisma, aiProvider: new PartialFailureProvider() });
    const owner = await register(app, `interview-partial-${Date.now()}@example.com`);
    const project = await owner.agent
      .post("/api/v1/projects")
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "partial-failure-project")
      .send({ name: "Furniture Store" });
    expect(project.status).toBe(201);
    const projectId = project.body.project.id as string;

    const created = await owner.agent
      .post(`/api/v1/projects/${projectId}/interviews`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "partial-failure-session")
      .send({});
    expect(created.status).toBe(201);
    const sessionId = created.body.session.id as string;

    const response = await owner.agent
      .post(`/api/v1/projects/${projectId}/interviews/${sessionId}/responses`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "partial-failure-response")
      .send({ content: "Customers can reserve a recurring session.", expectedStateVersion: 1 });
    expect(response.status).toBe(201);
    expect(response.body.response.status).toBe("PROCESSED");
    expect(response.body.analysisStatus).toBe("FAILED");
    expect(await prisma.sourceMessage.count({ where: { projectId } })).toBe(1);
    expect(await prisma.interviewTurn.count({ where: { sessionId } })).toBe(3);
    expect(await prisma.requirement.count({ where: { projectId } })).toBe(0);

    // Retry downstream analysis safely without duplicating messages, turns, or requirements
    failAnalysis = false;
    const retryAnalysis = await owner.agent
      .post(`/api/v1/projects/${projectId}/analysis`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", "partial-failure-retry-analysis")
      .send({});
    expect(retryAnalysis.status).toBe(201);
    expect(await prisma.sourceMessage.count({ where: { projectId } })).toBe(1);
    expect(await prisma.interviewTurn.count({ where: { sessionId } })).toBe(3);
    expect(await prisma.requirement.count({ where: { projectId } })).toBe(1);
  });

  it("syncs skipped interview questions to OPEN clarifications without duplicates and extracts requirements from public clarification answers (BUG-41/42)", async () => {
    const suffix = `${Date.now()}-clar`;
    const owner = await register(createApp({ prisma }), `clar-owner-${suffix}@example.com`);
    const projectRes = await owner.agent
      .post("/api/v1/projects")
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-proj`)
      .send({ name: "Clinic Clarification Sync" });
    expect(projectRes.status).toBe(201);
    const projectId = projectRes.body.project.id as string;

    const linkRes = await owner.agent
      .post(`/api/v1/projects/${projectId}/intake-links`)
      .set("x-csrf-token", owner.csrf)
      .send({ expiresInHours: 24 });
    expect(linkRes.status).toBe(201);

    let extractPayment = true;
    const app = createApp({
      prisma,
      aiProvider: {
        async analyze(input) {
          const razorpayMsg = input.messages.find((m) => m.content.includes("Razorpay"));
          if (!extractPayment) throw new Error("Simulated AI extraction failure");
          return {
            projectObjective: "Clinic booking platform",
            requirements: razorpayMsg
              ? [
                  {
                    description: "Integrate Razorpay for online appointment payments supporting UPI and cards.",
                    category: "FUNCTIONAL",
                    classification: "CONFIRMED",
                    evidence: [
                      {
                        sourceMessageId: razorpayMsg.id,
                        quotation: razorpayMsg.content,
                        startOffset: 0,
                        endOffset: Array.from(razorpayMsg.content).length,
                      },
                    ],
                    unresolvedDecisions: [],
                    dependencyCandidates: [],
                    contradictionCandidates: [],
                  },
                ]
              : [],
            clarificationQuestions: [],
            clientResponsibilities: [],
            scopeAmbiguities: [],
            briefDraft: {
              objective: "Clinic booking platform",
              scope: [],
              deliverables: [],
              nonFunctionalRequirements: [],
              clientResponsibilities: [],
              unresolvedDecisions: [],
            },
          };
        },
        async interpretInterview() {
          return {
            intent: "UNCLEAR",
            summary: "Ok",
            requirementProposals: [],
            nextQuestion: null,
            requiresHumanReview: false,
          };
        },
      },
    });

    const intakeExchangeId = randomUUID();
    const intakeExchange = await request(app)
      .post("/api/v1/public/intake/exchange")
      .send({ token: linkRes.body.token, exchangeId: intakeExchangeId });
    expect(intakeExchange.status).toBe(200);
    const intakeCookie = (intakeExchange.headers["set-cookie"] as string[])[0]!.split(";")[0]!;
    const startRes = await request(app)
      .post("/api/v1/public/intake/start")
      .set("Cookie", intakeCookie)
      .set("X-Clarivo-Intake-Link-Exchange", intakeExchangeId)
      .set("idempotency-key", `${suffix}-start`)
      .send({
        exchangeId: intakeExchangeId,
        projectName: "Clinic Clarification Sync",
        content: "We need a clinic booking platform.",
      });
    expect(startRes.status).toBe(201);
    const sessionId = startRes.body.response.session.id as string;
    const sessionToken = startRes.body.sessionToken as string;

    // Create an open interview question about payment gateway and skip it -> must create 1 OPEN Clarification
    await prisma.interviewQuestion.updateMany({ where: { sessionId, status: "OPEN" }, data: { status: "SUPERSEDED" } });
    const q = await prisma.interviewQuestion.create({
      data: {
        sessionId,
        sequence: 99,
        question: "What payment methods or payment gateways should be integrated for online appointment reservations?",
        priority: "HIGH",
      },
    });
    const sessionState = await prisma.interviewSession.findUniqueOrThrow({ where: { id: sessionId } });
    const skipRes = await request(app)
      .post(`/api/v1/public/intake/sessions/${sessionId}/skip`)
      .set("x-clarivo-intake-session", sessionToken)
      .send({ expectedStateVersion: sessionState.stateVersion, reason: "Skipped from Telegram." });
    expect(skipRes.status).toBe(200);

    const openClarifications = await prisma.clarification.findMany({ where: { projectId, status: "OPEN" } });
    expect(openClarifications).toHaveLength(1);
    const paymentClar = openClarifications[0]!;
    expect((await prisma.interviewQuestion.findUniqueOrThrow({ where: { id: q.id } })).clarificationId).toBe(
      paymentClar.id,
    );

    // Also add an unrelated Auth clarification -> submitting Razorpay into it must keep Auth OPEN while extracting Razorpay
    const authClar = await prisma.clarification.create({
      data: {
        project: { connect: { id: projectId } },
        analysisRun: { connect: { id: paymentClar.analysisRunId } },
        question: "Are there specific user authentication or role-based access control requirements?",
        priority: "HIGH",
        status: "OPEN",
      },
    });

    // Simulate AI failure on first clarification answer -> SourceMessage still persisted, Auth remains OPEN
    extractPayment = false;
    const ansFail = await request(app)
      .post(`/api/v1/public/intake/sessions/${sessionId}/clarifications/${authClar.id}`)
      .set("x-clarivo-intake-session", sessionToken)
      .send({ answer: "Use Razorpay for online appointment payments supporting UPI and cards." });
    expect(ansFail.status).toBe(200);
    expect(ansFail.body.resolved).toBe(false);
    expect(ansFail.body.analysisStatus).toBe("FAILED");
    expect((await prisma.clarification.findUniqueOrThrow({ where: { id: authClar.id } })).status).toBe("OPEN");

    // Now answer payment clarification with AI enabled -> resolves paymentClar AND extracts Razorpay requirement
    extractPayment = true;
    const ansPay = await request(app)
      .post(`/api/v1/public/intake/sessions/${sessionId}/clarifications/${paymentClar.id}`)
      .set("x-clarivo-intake-session", sessionToken)
      .send({ answer: "Use Razorpay for online appointment payments supporting UPI and cards." });
    expect(ansPay.status).toBe(200);
    expect(ansPay.body.resolved).toBe(true);
    expect(ansPay.body.analysisStatus).toBe("SUCCEEDED");
    expect((await prisma.clarification.findUniqueOrThrow({ where: { id: paymentClar.id } })).status).toBe("RESOLVED");
    expect((await prisma.clarification.findUniqueOrThrow({ where: { id: authClar.id } })).status).toBe("OPEN");
    const extracted = await prisma.requirement.findMany({
      where: { projectId },
      include: { evidence: true },
    });
    expect(extracted).toHaveLength(1);
    expect(extracted[0]?.description).toContain("Razorpay");
    expect(extracted[0]?.evidence[0]?.quotation).toContain("Razorpay");
  });

  it("creates independent RBAC requirements and materially revises extended requirements with version history instead of discarding details (BUG-42)", async () => {
    const suffix = `${Date.now()}-rbac`;
    let pass = 1;
    const app = createApp({
      prisma,
      aiProvider: {
        async analyze(input) {
          const initialMsg = input.messages.find((m) => m.content.includes("manage doctor profiles"));
          const rbacMsg = input.messages.find((m) => m.content.includes("Super-admins"));
          if (pass === 1 && initialMsg) {
            return {
              projectObjective: "Clinic platform",
              requirements: [
                {
                  description: "Clinic administrators must be able to manage doctor profiles and schedules.",
                  category: "FUNCTIONAL",
                  classification: "CONFIRMED",
                  evidence: [
                    {
                      sourceMessageId: initialMsg.id,
                      quotation: initialMsg.content,
                      startOffset: 0,
                      endOffset: Array.from(initialMsg.content).length,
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
                objective: "Clinic platform",
                scope: [],
                deliverables: [],
                nonFunctionalRequirements: [],
                clientResponsibilities: [],
                unresolvedDecisions: [],
              },
            };
          }
          if (rbacMsg) {
            return {
              projectObjective: "Clinic platform",
              requirements: [
                {
                  description:
                    "Clinic administrators must be able to manage only their own clinic, doctor profiles, schedules, and appointments.",
                  category: "FUNCTIONAL",
                  classification: "CONFIRMED",
                  evidence: [
                    {
                      sourceMessageId: rbacMsg.id,
                      quotation:
                        "Clinic administrators can manage only their own clinic, doctor profiles, schedules and appointments.",
                      startOffset: 0,
                      endOffset: 97,
                    },
                  ],
                  unresolvedDecisions: [],
                  dependencyCandidates: [],
                  contradictionCandidates: [],
                },
                {
                  description:
                    "Super-admins must be able to manage all clinics, administrators, and platform settings; doctors access only their own schedules and appointments; patients access only their own bookings.",
                  category: "FUNCTIONAL",
                  classification: "CONFIRMED",
                  evidence: [
                    {
                      sourceMessageId: rbacMsg.id,
                      quotation:
                        "Super-admins can manage all clinics, administrators and platform settings. Doctors can access only their own schedules and appointments. Patients can access only their own bookings.",
                      startOffset: 98,
                      endOffset: Array.from(rbacMsg.content).length,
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
                objective: "Clinic platform",
                scope: [],
                deliverables: [],
                nonFunctionalRequirements: [],
                clientResponsibilities: [],
                unresolvedDecisions: [],
              },
            };
          }
          return {
            projectObjective: "Clinic platform",
            requirements: [],
            clarificationQuestions: [],
            clientResponsibilities: [],
            scopeAmbiguities: [],
            briefDraft: {
              objective: "Clinic platform",
              scope: [],
              deliverables: [],
              nonFunctionalRequirements: [],
              clientResponsibilities: [],
              unresolvedDecisions: [],
            },
          };
        },
        async interpretInterview() {
          return {
            intent: "UNCLEAR",
            summary: "Ok",
            requirementProposals: [],
            nextQuestion: null,
            requiresHumanReview: false,
          };
        },
      },
    });
    const owner = await register(app, `rbac-owner-${suffix}@example.com`);
    const projectRes = await owner.agent
      .post("/api/v1/projects")
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-proj`)
      .send({ name: "RBAC Extension Project" });
    expect(projectRes.status).toBe(201);
    const projectId = projectRes.body.project.id as string;

    await owner.agent
      .post(`/api/v1/projects/${projectId}/messages`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-m1`)
      .send({ content: "Clinic administrators will manage doctor profiles and schedules.", channel: "website" });

    await owner.agent
      .post(`/api/v1/projects/${projectId}/analysis`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-a1`)
      .send({});

    pass = 2;
    await owner.agent
      .post(`/api/v1/projects/${projectId}/messages`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-m2`)
      .send({
        content:
          "Clinic administrators can manage only their own clinic, doctor profiles, schedules and appointments. Super-admins can manage all clinics, administrators and platform settings. Doctors can access only their own schedules and appointments. Patients can access only their own bookings.",
        channel: "website-intake",
      });

    await owner.agent
      .post(`/api/v1/projects/${projectId}/analysis`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-a2`)
      .send({});

    const reqs = await prisma.requirement.findMany({
      where: { projectId },
      orderBy: { createdAt: "asc" },
      include: { evidence: true, versions: true },
    });
    expect(reqs.length).toBeGreaterThanOrEqual(2);
    expect(reqs.some((r) => r.description.includes("Super-admins"))).toBe(true);
    expect(reqs.some((r) => r.description.includes("only their own clinic"))).toBe(true);
    expect(reqs.every((r) => r.evidence.length > 0)).toBe(true);
    const clinicAdminRequirement = reqs.find((r) => r.description.includes("only their own clinic"))!;
    expect(clinicAdminRequirement.versions.some((version) => version.version === 1)).toBe(true);
    expect(
      clinicAdminRequirement.versions.some((version) => version.description.includes("doctor profiles and schedules")),
    ).toBe(true);
    expect(new Set(reqs.map((requirement) => requirement.id)).size).toBe(reqs.length);
  });

  it("skips compound restatement candidates when independent requirements already cover them from the same source", async () => {
    const suffix = `${Date.now()}-compound`;
    let pass = 1;
    const app = createApp({
      prisma,
      aiProvider: {
        async analyze(input) {
          const msg = input.messages[0]!;
          if (pass === 1) {
            return {
              projectObjective: "Clinic booking",
              requirements: [
                {
                  description: "Patients must be able to book appointments online.",
                  category: "FUNCTIONAL",
                  classification: "CONFIRMED",
                  evidence: [
                    {
                      sourceMessageId: msg.id,
                      quotation: msg.content,
                      startOffset: 0,
                      endOffset: Array.from(msg.content).length,
                    },
                  ],
                  unresolvedDecisions: [],
                  dependencyCandidates: [],
                  contradictionCandidates: [],
                },
                {
                  description: "Patients must be able to view doctor availability.",
                  category: "FUNCTIONAL",
                  classification: "CONFIRMED",
                  evidence: [
                    {
                      sourceMessageId: msg.id,
                      quotation: msg.content,
                      startOffset: 0,
                      endOffset: Array.from(msg.content).length,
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
                objective: "Clinic booking",
                scope: [],
                deliverables: [],
                nonFunctionalRequirements: [],
                clientResponsibilities: [],
                unresolvedDecisions: [],
              },
            };
          }
          return {
            projectObjective: "Clinic booking",
            requirements: [
              {
                description: "Patients must be able to book appointments online and check available doctor time slots.",
                category: "FUNCTIONAL",
                classification: "CONFIRMED",
                evidence: [
                  {
                    sourceMessageId: msg.id,
                    quotation: msg.content,
                    startOffset: 0,
                    endOffset: Array.from(msg.content).length,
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
              objective: "Clinic booking",
              scope: [],
              deliverables: [],
              nonFunctionalRequirements: [],
              clientResponsibilities: [],
              unresolvedDecisions: [],
            },
          };
        },
        async interpretInterview() {
          return {
            intent: "UNCLEAR",
            summary: "Ok",
            requirementProposals: [],
            nextQuestion: null,
            requiresHumanReview: false,
          };
        },
      },
    });
    const owner = await register(app, `compound-owner-${suffix}@example.com`);
    const proj = await owner.agent
      .post("/api/v1/projects")
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-p`)
      .send({ name: "Compound Dedup Project" });
    const projectId = proj.body.project.id as string;
    await owner.agent
      .post(`/api/v1/projects/${projectId}/messages`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-m`)
      .send({
        content: "Patients should book appointments online and check available doctor time slots.",
        channel: "website",
      });
    await owner.agent
      .post(`/api/v1/projects/${projectId}/analysis`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-a1`)
      .send({});
    pass = 2;
    await owner.agent
      .post(`/api/v1/projects/${projectId}/analysis`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-a2`)
      .send({});

    const reqs = await prisma.requirement.findMany({ where: { projectId } });
    expect(reqs).toHaveLength(2);
  });

  it("returns conversational interview responses without blocking on slow downstream analysis and recovers failed turns idempotently", async () => {
    const { submitInterviewResponse } = await import("../src/application/interview.js");
    const { AIProviderError } = await import("../src/integrations/ai/provider.js");
    const suffix = `nonblock-${Date.now()}`;
    const app = createApp({ prisma, aiProvider: new ConversationExtractionProvider() });
    const owner = await register(app, `nonblock-owner-${suffix}@example.com`);
    const me = await owner.agent.get("/api/v1/auth/me");
    const ownerUserId = me.body.user.id as string;
    const proj = await owner.agent
      .post("/api/v1/projects")
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-p`)
      .send({ name: "Gym Nonblocking Project" });
    const projectId = proj.body.project.id as string;
    const created = await owner.agent
      .post(`/api/v1/projects/${projectId}/interviews`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-s`)
      .send({});
    const sessionId = created.body.session.id as string;

    let failFirst = true;
    const slowProvider: AIProvider = {
      async analyze(input) {
        await new Promise((resolve) => setTimeout(resolve, 600));
        return {
          projectObjective: "Gym management platform",
          requirements: [
            {
              description: "Launch within 45 days with a budget of ₹80,000 for 500 members.",
              category: "FUNCTIONAL",
              classification: "CONFIRMED",
              evidence: [
                {
                  sourceMessageId: input.messages[0]!.id,
                  quotation: "budget of ₹80,000",
                  startOffset: Array.from(
                    input.messages[0]!.content.slice(0, input.messages[0]!.content.indexOf("budget of ₹80,000")),
                  ).length,
                  endOffset:
                    Array.from(
                      input.messages[0]!.content.slice(0, input.messages[0]!.content.indexOf("budget of ₹80,000")),
                    ).length + Array.from("budget of ₹80,000").length,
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
            objective: "Gym management platform",
            scope: ["Membership & bookings"],
            deliverables: ["Web app"],
            nonFunctionalRequirements: [],
            clientResponsibilities: [],
            unresolvedDecisions: [],
          },
        };
      },
      async interpretInterview() {
        if (failFirst) {
          failFirst = false;
          throw new AIProviderError("AI_UNAVAILABLE", "Transient 503", true);
        }
        return {
          intent: "ANSWER",
          summary: "Captured 45-day timeline and ₹80,000 budget.",
          assistantMessage: "Got it — 45 days and a ₹80,000 budget for 500 members.",
          requirementProposals: [],
          nextQuestion: null,
          conversationAction: "ACKNOWLEDGE_ONLY",
          answersCurrentQuestion: true,
          requiresHumanReview: false,
        };
      },
    };

    const msgContent = "We want to launch within 45 days with a budget of ₹80,000, supporting 500 members.";
    await expect(
      submitInterviewResponse(
        { prisma, provider: slowProvider, model: "gemini-3.5-flash-lite", backgroundAnalysis: true },
        {
          sessionId,
          userId: ownerUserId,
          content: msgContent,
          expectedStateVersion: 1,
          idempotencyKey: `${suffix}-idem`,
        },
      ),
    ).rejects.toMatchObject({ code: "AI_UNAVAILABLE" });

    const t0 = Date.now();
    const recovered = await submitInterviewResponse(
      { prisma, provider: slowProvider, model: "gemini-3.5-flash-lite", backgroundAnalysis: true },
      {
        sessionId,
        userId: ownerUserId,
        content: msgContent,
        expectedStateVersion: 1,
        idempotencyKey: `${suffix}-idem-retried`,
      },
    );
    const elapsedMs = Date.now() - t0;
    expect(elapsedMs).toBeLessThan(450);
    expect((recovered as { analysisStatus?: string }).analysisStatus).toBe("IN_PROGRESS");

    await new Promise((resolve) => setTimeout(resolve, 1800));
    const sources = await prisma.sourceMessage.findMany({ where: { projectId } });
    const reqs = await prisma.requirement.findMany({ where: { projectId } });
    expect(sources).toHaveLength(1);
    expect(reqs).toHaveLength(1);
  });

  it("quarantines invalid AI CONFIRMED proposals instead of failing valid multi-role client turns (QA-LIVE-01)", async () => {
    const { submitInterviewResponse } = await import("../src/application/interview.js");
    const suffix = `${Date.now()}-qa-live-01`;
    const owner = await register(createApp({ prisma }), `qa-live-01-${suffix}@example.com`);
    const projectRes = await owner.agent
      .post("/api/v1/projects")
      .set("x-csrf-token", owner.csrf)
      .set("Idempotency-Key", `${suffix}-proj`)
      .send({ name: "QA-LIVE-01 Regression" });
    const projectId = projectRes.body.project.id as string;
    const ownerUserId = (await prisma.user.findUniqueOrThrow({ where: { email: `qa-live-01-${suffix}@example.com` } }))
      .id;

    await prisma.sourceMessage.create({
      data: {
        projectId,
        channel: "website-intake",
        content:
          "CLARIVO successfully received your initial request. Provide only your next natural response as the workshop owner.",
      },
    });
    const existingReq = await prisma.requirement.create({
      data: {
        project: { connect: { id: projectId } },
        analysisRun: {
          create: {
            project: { connect: { id: projectId } },
            status: "SUCCEEDED",
            model: "mock",
            idempotencyKey: suffix,
            requestHash: suffix,
          },
        },
        description: "Customer management functionality",
        category: "FUNCTIONAL",
        classification: "UNCLEAR",
        validationStatus: "INVALID",
      },
    });
    const session = await prisma.interviewSession.create({
      data: {
        project: { connect: { id: projectId } },
        status: "ACTIVE",
        stateVersion: 1,
      },
    });
    await prisma.interviewQuestion.create({
      data: {
        sessionId: session.id,
        sequence: 1,
        question: "Who will be the primary users of this website?",
        priority: "HIGH",
        status: "OPEN",
      },
    });

    const multiRoleMessage =
      "There will be four types of users: customers, reception staff, mechanics, and workshop owners. Customers should be able to book servicing and track their vehicles. Reception staff will manage bookings and payments, mechanics will manage their assigned service jobs, and the owners will oversee both workshops.";

    const provider: AIProvider = {
      async analyze() {
        return {
          projectObjective: "Automobile service management platform",
          requirements: [],
          clarificationQuestions: [],
          clientResponsibilities: [],
          scopeAmbiguities: [],
          briefDraft: {
            objective: "Automobile service management platform",
            scope: [],
            deliverables: [],
            nonFunctionalRequirements: [],
            clientResponsibilities: [],
            unresolvedDecisions: [],
          },
        };
      },
      async interpretInterview() {
        return {
          intent: "ANSWER",
          summary: "Defined four user roles across two workshops.",
          assistantMessage:
            "Got it — customers, reception staff, mechanics, and workshop owners. What payment methods should reception support?",
          requirementProposals: [
            {
              requirementId: existingReq.id,
              description: "Customer management functionality",
              classification: "CONFIRMED",
              evidence: [],
              unresolvedDecisions: [],
              changeReason: "Client described customer role.",
            },
          ],
          nextQuestion: {
            question: "What payment methods should reception support?",
            priority: "MEDIUM",
            requirementIds: [],
          },
          conversationAction: "ASK_QUESTION",
          answersCurrentQuestion: true,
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

    const result = await submitInterviewResponse(
      { prisma, provider, model: "mock", backgroundAnalysis: false },
      {
        sessionId: session.id,
        userId: ownerUserId,
        content: multiRoleMessage,
        expectedStateVersion: 1,
        idempotencyKey: `${suffix}-msg-1`,
      },
    );
    expect(result).toBeTruthy();

    // Retry with identical idempotency key must not duplicate records
    await submitInterviewResponse(
      { prisma, provider, model: "mock", backgroundAnalysis: false },
      {
        sessionId: session.id,
        userId: ownerUserId,
        content: multiRoleMessage,
        expectedStateVersion: 1,
        idempotencyKey: `${suffix}-msg-1`,
      },
    );

    const updatedReq = await prisma.requirement.findUniqueOrThrow({ where: { id: existingReq.id } });
    expect(updatedReq.classification).toBe("UNCLEAR");
    const quarantinedAudit = await prisma.auditEvent.findFirst({
      where: { projectId, action: "AI_PROPOSAL_QUARANTINED" },
    });
    expect(quarantinedAudit).not.toBeNull();

    const matchingSources = await prisma.sourceMessage.findMany({
      where: { projectId, content: multiRoleMessage },
    });
    expect(matchingSources).toHaveLength(1);

    const clientTurns = await prisma.interviewTurn.findMany({
      where: { sessionId: session.id, role: "CLIENT" },
    });
    expect(clientTurns).toHaveLength(1);
  });
});
