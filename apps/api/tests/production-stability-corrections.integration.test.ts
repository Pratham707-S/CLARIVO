import "dotenv/config";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { recomputeBlockers, reviewRequirement, reviseRequirement } from "../src/application/egrr.js";
import { evaluateReadiness } from "../src/application/readiness.js";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";
import type { AnalysisOutput } from "@clarivo/contracts";
import type { AIAnalysisInput, AIProvider } from "../src/integrations/ai/provider.js";
import { runProjectAnalysis } from "../src/application/analysis.js";
import { generateTechnicalPlan } from "../src/application/technical-planning.js";
import { getExecutionReadiness } from "../src/application/execution-planning.js";

assertSafeDestructiveTestDatabase();
const prisma = createPrismaClient();
const app = createApp({ prisma });

function outputFor(
  messageId: string,
  text: string,
  revision?: { requirementId: string; description: string },
): AnalysisOutput {
  const evidence = [
    { sourceMessageId: messageId, quotation: text, startOffset: 0, endOffset: Array.from(text).length },
  ];
  return {
    projectObjective: "Create an appointment booking service.",
    requirements: revision
      ? [
          {
            description: revision.description,
            category: "FUNCTIONAL",
            classification: "CONFIRMED",
            evidence,
            unresolvedDecisions: [],
            dependencyCandidates: [],
            contradictionCandidates: [],
          },
        ]
      : [
          {
            description: text,
            category: "FUNCTIONAL",
            classification: "CONFIRMED",
            evidence,
            unresolvedDecisions: [],
            dependencyCandidates: [],
            contradictionCandidates: [],
          },
        ],
    clarificationQuestions: [],
    clientResponsibilities: [],
    scopeAmbiguities: [],
    briefDraft: {
      objective: "Create an appointment booking service.",
      scope: ["Appointment booking"],
      deliverables: ["Web application"],
      nonFunctionalRequirements: [],
      clientResponsibilities: [],
      unresolvedDecisions: [],
    },
    intelligence: revision
      ? {
          contradictions: [
            {
              kind: "REVISION",
              requirementId: revision.requirementId,
              proposedDescription: revision.description,
              sourceMessageId: messageId,
              evidenceQuotation: text,
              rationale: "The client explicitly revised the cancellation policy.",
            },
          ],
          dependencies: [],
          scopeImpacts: [],
          facts: [],
        }
      : { contradictions: [], dependencies: [], scopeImpacts: [], facts: [] },
  };
}

class MutableProvider implements AIProvider {
  constructor(public output: AnalysisOutput) {}
  async analyze(_input: AIAnalysisInput): Promise<AnalysisOutput> {
    return this.output;
  }
}

describe("production stability corrections BUG-01, BUG-02, BUG-08", () => {
  beforeAll(async () => {
    await prisma.$connect();
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("BUG-01: applies an evidence-backed explicit policy revision as a pending EGRR revision", async () => {
    const suffix = `${Date.now()}-bug01`;
    const user = await prisma.user.create({
      data: { email: `bug01-${suffix}@example.com`, passwordHash: "test-hash" },
    });
    const project = await prisma.project.create({
      data: { name: "Cancellation policy", members: { create: { userId: user.id, role: "OWNER" } } },
    });
    const originalText = "Free cancellation anytime.";
    const original = await prisma.sourceMessage.create({
      data: { projectId: project.id, channel: "website", content: originalText },
    });
    const provider = new MutableProvider(outputFor(original.id, originalText));
    const initial = await runProjectAnalysis(
      { prisma, provider, model: "test" },
      {
        projectId: project.id,
        idempotencyKey: `bug01-initial-${suffix}`,
      },
    );
    const requirement = await prisma.requirement.findFirstOrThrow({ where: { projectId: project.id } });
    await reviewRequirement(prisma, {
      projectId: project.id,
      requirementId: requirement.id,
      userId: user.id,
      expectedVersion: 1,
      decision: "APPROVED",
    });
    const approvedTechnicalPlan = await prisma.technicalPlan.create({
      data: {
        projectId: project.id,
        inputHash: `bug01-plan-${suffix}`,
        model: "test",
        status: "APPROVED",
        recommendations: {},
      },
    });
    await prisma.technicalPlanRequirement.create({
      data: { technicalPlanId: approvedTechnicalPlan.id, requirementId: requirement.id, version: 1 },
    });
    const snapshot = await prisma.briefSnapshot.create({
      data: {
        projectId: project.id,
        version: 1,
        content: { objective: "Appointment booking" },
        contentHash: `bug01-brief-${suffix}`,
        createdByUserId: user.id,
      },
    });
    const agreement = await prisma.projectAgreement.create({
      data: { projectId: project.id, snapshotId: snapshot.id, status: "APPROVED" },
    });

    const changeText = "Actually charge a 50% cancellation fee if cancelled within 12 hours.";
    const change = await prisma.sourceMessage.create({
      data: { projectId: project.id, channel: "website", content: changeText },
    });
    const proposed = "Charge a 50% cancellation fee for cancellations within 12 hours.";
    provider.output = outputFor(change.id, changeText, { requirementId: requirement.id, description: proposed });
    provider.output.clarificationQuestions = [
      {
        question: "Does the 50% cancellation fee replace free cancellation anytime?",
        priority: "HIGH",
      },
    ];
    await runProjectAnalysis(
      { prisma, provider, model: "test" },
      {
        projectId: project.id,
        idempotencyKey: `bug01-revision-${suffix}`,
      },
    );

    const current = await prisma.requirement.findUniqueOrThrow({ where: { id: requirement.id } });
    const history = await prisma.requirementVersion.findMany({
      where: { requirementId: requirement.id },
      orderBy: { version: "asc" },
    });
    const readiness = await evaluateReadiness(prisma, { projectId: project.id, actorId: user.id });
    expect(current).toMatchObject({
      description: proposed,
      version: 2,
      approvalStatus: "PENDING",
      classification: "CONFIRMED",
    });
    expect(history.map((item) => item.version)).toEqual([1, 2]);
    expect(history[0]).toMatchObject({ approvalStatus: "APPROVED", decision: "APPROVED" });
    expect(
      await prisma.requirementEvidence.count({
        where: { requirementId: requirement.id, version: 2, sourceMessageId: change.id },
      }),
    ).toBe(1);
    expect(
      await prisma.requirementEvidence.count({
        where: { requirementId: requirement.id, version: 1, sourceMessageId: original.id },
      }),
    ).toBe(1);
    expect(await prisma.clarification.count({ where: { projectId: project.id, status: "OPEN" } })).toBe(0);
    expect(readiness.status).toBe("BLOCKED");
    expect(readiness.checks.some((check) => check.code === `REQUIREMENT_${requirement.id}` && !check.passed)).toBe(
      true,
    );
    expect((await prisma.technicalPlan.findUniqueOrThrow({ where: { id: approvedTechnicalPlan.id } })).status).toBe(
      "PROPOSED",
    );
    expect((await prisma.projectAgreement.findUniqueOrThrow({ where: { id: agreement.id } })).status).toBe(
      "INVALIDATED",
    );
    expect((await getExecutionReadiness(prisma, project.id)).ready).toBe(false);
    expect((await prisma.analysisRun.findUniqueOrThrow({ where: { id: initial.analysisRunId } })).status).toBe(
      "SUCCEEDED",
    );
  });

  it("BUG-01: keeps a genuine conflicting policy unresolved and blocks readiness", async () => {
    const suffix = `${Date.now()}-bug01-conflict`;
    const user = await prisma.user.create({
      data: { email: `bug01-conflict-${suffix}@example.com`, passwordHash: "test-hash" },
    });
    const project = await prisma.project.create({
      data: { name: "Cancellation conflict", members: { create: { userId: user.id, role: "OWNER" } } },
    });
    const first = await prisma.sourceMessage.create({
      data: { projectId: project.id, channel: "website", content: "Free cancellation anytime." },
    });
    const provider = new MutableProvider(outputFor(first.id, "Free cancellation anytime."));
    await runProjectAnalysis(
      { prisma, provider, model: "test" },
      {
        projectId: project.id,
        idempotencyKey: `bug01-conflict-initial-${suffix}`,
      },
    );
    const requirement = await prisma.requirement.findFirstOrThrow({ where: { projectId: project.id } });
    await reviewRequirement(prisma, {
      projectId: project.id,
      requirementId: requirement.id,
      userId: user.id,
      expectedVersion: 1,
      decision: "APPROVED",
    });
    const changedText = "We should charge a 50% cancellation fee if cancelled within 12 hours.";
    await prisma.requirementEvidence.updateMany({
      where: { requirementId: requirement.id, version: 1 },
      data: {
        validationStatus: "INVALID",
        semanticSupport: false,
        validationReason: "Legacy evidence needs revalidation.",
      },
    });
    const changed = await prisma.sourceMessage.create({
      data: { projectId: project.id, channel: "website", content: changedText },
    });
    const output = outputFor(changed.id, changedText, {
      requirementId: requirement.id,
      description: "Charge a 50% cancellation fee for cancellations within 12 hours.",
    });
    output.requirements = [];
    output.clarificationQuestions = [];
    output.intelligence.contradictions[0]!.kind = "REVISION";
    output.intelligence.contradictions[0]!.rationale = "The free-cancellation and cancellation-fee policies conflict.";
    provider.output = output;
    await runProjectAnalysis(
      { prisma, provider, model: "test" },
      {
        projectId: project.id,
        idempotencyKey: `bug01-conflict-change-${suffix}`,
      },
    );

    const current = await prisma.requirement.findUniqueOrThrow({ where: { id: requirement.id } });
    expect(current.classification).toBe("UNCLEAR");
    expect(current.version).toBe(1);
    expect(current.clarificationStatus).toBe("OPEN");
    const conflict = await prisma.requirementConflict.findFirstOrThrow({
      where: { projectId: project.id, requirementId: requirement.id, status: "OPEN" },
    });
    expect([conflict.firstMessageId, conflict.secondMessageId]).toEqual(expect.arrayContaining([first.id, changed.id]));
    const persistedAnalysis = await prisma.analysisRun.findFirstOrThrow({
      where: { projectId: project.id, status: "SUCCEEDED" },
      orderBy: { createdAt: "desc" },
    });
    expect((persistedAnalysis.intelligence as AnalysisOutput["intelligence"]).contradictions[0]?.kind).toBe(
      "CONTRADICTION",
    );
    const fallbackQuestion = await prisma.clarification.findFirstOrThrow({
      where: { projectId: project.id, requirementId: requirement.id, status: "OPEN" },
    });
    expect(fallbackQuestion.priority).toBe("HIGH");
    expect(fallbackQuestion.question).toContain("Which rule should the project follow?");
    expect((await evaluateReadiness(prisma, { projectId: project.id, actorId: user.id })).status).toBe("BLOCKED");
    expect(
      (await evaluateReadiness(prisma, { projectId: project.id, actorId: user.id })).checks.find(
        (check) => check.code === "CONTRADICTIONS_RESOLVED",
      )?.passed,
    ).toBe(false);
    expect(
      await prisma.requirementEvidence.count({
        where: { requirementId: requirement.id, version: 1, sourceMessageId: first.id },
      }),
    ).toBe(1);
    const persistedConflict = await prisma.requirementConflict.findFirstOrThrow({
      where: { projectId: project.id, status: "OPEN" },
    });
    expect([persistedConflict.firstMessageId, persistedConflict.secondMessageId]).toContain(first.id);
    expect([persistedConflict.firstMessageId, persistedConflict.secondMessageId]).toContain(changed.id);
    expect(await prisma.sourceMessage.findUniqueOrThrow({ where: { id: changed.id } })).toMatchObject({
      content: changedText,
    });

    await runProjectAnalysis(
      { prisma, provider, model: "test" },
      { projectId: project.id, idempotencyKey: `bug01-conflict-repeat-${suffix}`, force: true },
    );
    expect(await prisma.requirementConflict.count({ where: { projectId: project.id, status: "OPEN" } })).toBe(1);
    expect(
      await prisma.clarification.count({
        where: { projectId: project.id, requirementId: requirement.id, status: "OPEN" },
      }),
    ).toBe(1);
  });

  it("BUG-02: rejecting an unclear requirement removes its own blocker immediately but preserves an open conflict", async () => {
    const suffix = `${Date.now()}-bug02`;
    const user = await prisma.user.create({
      data: { email: `bug02-${suffix}@example.com`, passwordHash: "test-hash" },
    });
    const project = await prisma.project.create({
      data: { name: "Rejected unclear requirement", members: { create: { userId: user.id, role: "OWNER" } } },
    });
    const sourceA = await prisma.sourceMessage.create({
      data: { projectId: project.id, channel: "website", content: "Customers can cancel an appointment at any time." },
    });
    const sourceB = await prisma.sourceMessage.create({
      data: { projectId: project.id, channel: "website", content: "Customers cannot cancel within 12 hours." },
    });
    const analysis = await prisma.analysisRun.create({
      data: {
        projectId: project.id,
        status: "SUCCEEDED",
        model: "test",
        requestHash: suffix,
        idempotencyKey: suffix,
        completedAt: new Date(),
      },
    });
    const requirement = await prisma.requirement.create({
      data: {
        projectId: project.id,
        analysisRunId: analysis.id,
        description: "Cancellation policy needs clarification.",
        category: "FUNCTIONAL",
        classification: "UNCLEAR",
        validationStatus: "INVALID",
        approvalStatus: "PENDING",
      },
    });
    const separateRequirement = await prisma.requirement.create({
      data: {
        projectId: project.id,
        analysisRunId: analysis.id,
        description: "Refund handling remains unclear.",
        category: "FUNCTIONAL",
        classification: "UNCLEAR",
        validationStatus: "INVALID",
        approvalStatus: "PENDING",
      },
    });
    await prisma.requirementConflict.create({
      data: {
        projectId: project.id,
        requirementId: requirement.id,
        firstMessageId: sourceA.id,
        secondMessageId: sourceB.id,
        description: "Cancellation rules conflict.",
        status: "OPEN",
      },
    });
    await recomputeBlockers(prisma, { projectId: project.id, userId: user.id });
    expect(
      await prisma.projectBlocker.count({ where: { projectId: project.id, kind: "REQUIREMENT", status: "OPEN" } }),
    ).toBe(2);

    await reviewRequirement(prisma, {
      projectId: project.id,
      requirementId: requirement.id,
      userId: user.id,
      expectedVersion: 1,
      decision: "REJECTED",
    });
    expect(
      await prisma.projectBlocker.count({
        where: { projectId: project.id, requirementId: requirement.id, kind: "REQUIREMENT", status: "OPEN" },
      }),
    ).toBe(0);
    expect(
      await prisma.projectBlocker.count({
        where: {
          projectId: project.id,
          requirementId: separateRequirement.id,
          kind: "REQUIREMENT",
          status: "OPEN",
        },
      }),
    ).toBe(1);
    expect(
      await prisma.projectBlocker.count({
        where: { projectId: project.id, conflictId: { not: null }, status: "OPEN" },
      }),
    ).toBe(1);
    expect((await evaluateReadiness(prisma, { projectId: project.id, actorId: user.id })).status).toBe("BLOCKED");

    await reviewRequirement(prisma, {
      projectId: project.id,
      requirementId: requirement.id,
      userId: user.id,
      expectedVersion: 1,
      decision: "REJECTED",
    });
    expect(
      await prisma.projectBlocker.count({
        where: { projectId: project.id, requirementId: requirement.id, kind: "REQUIREMENT", status: "OPEN" },
      }),
    ).toBe(0);
    await reviseRequirement(prisma, {
      projectId: project.id,
      requirementId: requirement.id,
      userId: user.id,
      revision: {
        description: "Cancellation policy needs clarification about the 12-hour cutoff.",
        classification: "UNCLEAR",
        expectedVersion: 1,
        changeReason: "Restore for clarification",
        unresolvedDecisions: ["Confirm the cancellation cutoff."],
        evidence: [
          {
            sourceMessageId: sourceB.id,
            quotation: "Customers cannot cancel within 12 hours.",
            startOffset: 0,
            endOffset: 40,
          },
        ],
      },
    });
    expect(
      await prisma.projectBlocker.count({
        where: { projectId: project.id, requirementId: requirement.id, kind: "REQUIREMENT", status: "OPEN" },
      }),
    ).toBe(1);
    expect(
      await prisma.projectBlocker.count({
        where: { projectId: project.id, conflictId: { not: null }, status: "OPEN" },
      }),
    ).toBe(1);
  });

  it("BUG-08: entering the paired Client demo preserves the Developer demo session and real-account cookies", async () => {
    const real = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: `bug08-real-${Date.now()}@example.com`,
        password: "correct horse battery staple",
        role: "DEVELOPER",
      });
    expect(real.status).toBe(201);
    const realSession = (real.headers["set-cookie"] as string[]).find((cookie) =>
      cookie.startsWith("clarivo_developer_session="),
    )!;
    const demoBesideReal = await request(app)
      .post("/api/v1/demo/developer-session")
      .set("Cookie", realSession.split(";")[0]!);
    expect(demoBesideReal.status).toBe(201);
    expect(
      (demoBesideReal.headers["set-cookie"] as string[]).some((cookie) =>
        cookie.startsWith("clarivo_developer_session=;"),
      ),
    ).toBe(false);
    const realMe = await request(app)
      .get("/api/v1/auth/me")
      .set(
        "Cookie",
        [
          realSession.split(";")[0]!,
          ...(demoBesideReal.headers["set-cookie"] as string[]).map((c) => c.split(";")[0]!),
        ].join("; "),
      )
      .set("x-clarivo-portal", "client");
    expect(realMe.status).toBe(401);

    const developer = await request(app).post("/api/v1/demo/sandbox/enter").send({ role: "DEVELOPER" });
    expect(developer.status).toBe(200);
    const devCookies = (developer.headers["set-cookie"] as string[]).filter(
      (cookie) => cookie.startsWith("clarivo_demo_dev_session=") || cookie.startsWith("clarivo_demo_dev_csrf="),
    );
    const developerProjects = await request(app)
      .get("/api/v1/projects?portal=developer")
      .set("Cookie", devCookies.map((cookie) => cookie.split(";")[0]).join("; "))
      .set("x-clarivo-portal", "developer");
    expect(developerProjects.status).toBe(200);
    expect(developerProjects.body.projects.map((project: { id: string }) => project.id)).toContain(
      developer.body.project.id,
    );
    // Simulate a sandbox created before the paired developer membership was
    // added, then verify authenticated demo entry restores only that pairing.
    await prisma.projectMember.deleteMany({
      where: { projectId: developer.body.project.id, userId: developer.body.user.id },
    });
    const recoveredDeveloper = await request(app)
      .post("/api/v1/demo/sandbox/enter")
      .set("Cookie", devCookies.map((cookie) => cookie.split(";")[0]).join("; "))
      .send({ role: "DEVELOPER" });
    expect(recoveredDeveloper.status).toBe(200);
    expect(recoveredDeveloper.body.project.id).toBe(developer.body.project.id);
    const recoveredCookies = (recoveredDeveloper.headers["set-cookie"] as string[]).filter(
      (cookie) => cookie.startsWith("clarivo_demo_dev_session=") || cookie.startsWith("clarivo_demo_dev_csrf="),
    );
    const recoveredProjects = await request(app)
      .get("/api/v1/projects?portal=developer")
      .set("Cookie", recoveredCookies.map((cookie) => cookie.split(";")[0]).join("; "))
      .set("x-clarivo-portal", "developer");
    expect(recoveredProjects.status).toBe(200);
    expect(recoveredProjects.body.projects.map((project: { id: string }) => project.id)).toContain(
      developer.body.project.id,
    );
    const client = await request(app)
      .post("/api/v1/demo/sandbox/enter")
      .set("Cookie", devCookies.map((cookie) => cookie.split(";")[0]).join("; "))
      .set("x-clarivo-portal", "developer")
      .send({ role: "CLIENT" });
    expect(client.status).toBe(200);
    expect(client.body.project.id).toBe(developer.body.project.id);
    const clientSetCookies = client.headers["set-cookie"] as string[];
    expect(clientSetCookies.some((cookie) => cookie.startsWith("clarivo_demo_dev_session=;"))).toBe(false);
    expect(clientSetCookies.some((cookie) => cookie.startsWith("clarivo_developer_session=;"))).toBe(false);
    const clientCookies = clientSetCookies.filter(
      (cookie) => cookie.startsWith("clarivo_demo_client_session=") || cookie.startsWith("clarivo_demo_client_csrf="),
    );
    const allCookies = [...devCookies, ...clientCookies].map((cookie) => cookie.split(";")[0]).join("; ");
    const devMe = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", allCookies)
      .set("x-clarivo-portal", "developer");
    const clientMe = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", allCookies)
      .set("x-clarivo-portal", "client");
    expect(devMe.body.user.role).toBe("DEVELOPER");
    expect(clientMe.body.user.role).toBe("CLIENT");
    const clientProjects = await request(app)
      .get("/api/v1/projects?portal=client")
      .set("Cookie", allCookies)
      .set("x-clarivo-portal", "client");
    expect(clientProjects.status).toBe(200);
    expect(clientProjects.body.projects.map((project: { id: string }) => project.id)).toContain(
      developer.body.project.id,
    );
  });

  it("BUG-12: stale or invalid clarivo_session cookie falls through to valid demo session cookies", async () => {
    const demo = await request(app).post("/api/v1/demo/sandbox/enter").send({ role: "DEVELOPER" });
    expect(demo.status).toBe(200);
    const devSessionCookie = (demo.headers["set-cookie"] as string[]).find((cookie) =>
      cookie.startsWith("clarivo_demo_dev_session="),
    )!;
    expect(devSessionCookie).toBeTruthy();

    const meRes = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", `clarivo_session=stale-expired-token; ${devSessionCookie.split(";")[0]!}`)
      .set("x-clarivo-portal", "developer");
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.role).toBe("DEVELOPER");
    expect(meRes.body.user.email).toMatch(/^judge-dev-/);
  });

  it("BUG-04: a technical recommendation cannot implement an explicit project exclusion", async () => {
    const suffix = `${Date.now()}-bug04`;
    const user = await prisma.user.create({
      data: { email: `bug04-${suffix}@example.com`, passwordHash: "test-hash" },
    });
    const project = await prisma.project.create({
      data: { name: "Excluded mobile scope", members: { create: { userId: user.id, role: "OWNER" } } },
    });
    await prisma.briefDraft.create({
      data: { projectId: project.id, content: { objective: "Build a website.", exclusions: ["native mobile apps"] } },
    });
    const recommendation = {
      recommendation: "Implement native mobile apps for iOS and Android.",
      reasoning: "This is a proposed approach for the project.",
      alternatives: [],
      unresolvedDecisions: [],
      requirementReferences: [],
    };
    const provider: AIProvider = {
      async analyze(_input) {
        return outputFor("source", "A website.");
      },
      async technicalPlan(input) {
        expect(input.exclusions).toEqual(["native mobile apps"]);
        return {
          frontend: recommendation,
          backend: { ...recommendation, recommendation: "Use a server API." },
          database: { ...recommendation, recommendation: "Use a relational database." },
          integrations: [],
          architecture: { ...recommendation, recommendation: "Browser → server API → database." },
          modules: [],
          technicalDependencies: [],
          unresolvedTechnicalDecisions: [],
        };
      },
    };
    await expect(
      generateTechnicalPlan({ prisma, provider, model: "test" }, { projectId: project.id, actorId: user.id }),
    ).rejects.toMatchObject({ code: "TECHNICAL_PLAN_EXCLUSION_CONFLICT", statusCode: 422 });
    expect(await prisma.technicalPlan.count({ where: { projectId: project.id, status: "FAILED" } })).toBe(1);
  });
});
