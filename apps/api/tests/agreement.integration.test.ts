import "dotenv/config";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import type { AnalysisOutput } from "@clarivo/contracts";
import type { AIAnalysisInput, AIInterviewInput, AIProvider } from "../src/integrations/ai/provider.js";
import type { InterviewInterpretation } from "@clarivo/contracts";

const prisma = createPrismaClient();

function csrfFrom(cookies: string[] | undefined): string {
  const cookie = cookies?.find((value) => value.startsWith("clarivo_csrf="));
  const token = cookie?.split(";")[0]?.slice("clarivo_csrf=".length);
  if (!token) throw new Error("Missing CSRF cookie");
  return decodeURIComponent(token);
}

class ReadinessProvider implements AIProvider {
  async analyze(input: AIAnalysisInput): Promise<AnalysisOutput> {
    const message = input.messages[0]!;
    return {
      projectObjective: "Create a contact form website.",
      requirements: [
        {
          description: "The website must include a contact form.",
          category: "FUNCTIONAL",
          classification: "CONFIRMED",
          evidence: [
            {
              sourceMessageId: message.id,
              quotation: message.content,
              startOffset: 0,
              endOffset: Array.from(message.content).length,
            },
          ],
          unresolvedDecisions: [],
          dependencyCandidates: [],
          contradictionCandidates: [],
        },
      ],
      clarificationQuestions: [],
      clientResponsibilities: ["Provide contact details for the form"],
      scopeAmbiguities: [],
      briefDraft: {
        objective: "Create a contact form website.",
        scope: ["Contact form website"],
        deliverables: ["Website"],
        nonFunctionalRequirements: [],
        clientResponsibilities: ["Provide contact details for the form"],
        unresolvedDecisions: [],
      },
    };
  }

  async interpretInterview(_input: AIInterviewInput): Promise<InterviewInterpretation> {
    return {
      intent: "UNCLEAR",
      summary: "No interview needed.",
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
  return { agent, csrf: csrfFrom(response.headers["set-cookie"] as string[]) };
}

describe("readiness and agreement engine", () => {
  beforeAll(async () => prisma.$connect());
  afterAll(async () => prisma.$disconnect());

  it("blocks incomplete projects and completes two-party approval for an immutable snapshot", async () => {
    const suffix = Date.now().toString();
    const app = createApp({ prisma, aiProvider: new ReadinessProvider() });
    const owner = await register(app, `readiness-owner-${Date.now()}@example.com`);
    const clientEmail = `readiness-client-${Date.now()}@example.com`;
    const client = await register(app, clientEmail);
    const outsider = await register(app, `readiness-outsider-${Date.now()}@example.com`);
    const emptyProject = await owner.agent
      .post("/api/v1/projects")
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-readiness-empty-project`)
      .send({ name: "Incomplete project" });
    expect(emptyProject.status).toBe(201);
    const emptyReadiness = await owner.agent.get(`/api/v1/projects/${emptyProject.body.project.id}/readiness`);
    expect(emptyReadiness.status).toBe(200);
    expect(emptyReadiness.body.readiness.status).toBe("BLOCKED");

    const project = await owner.agent
      .post("/api/v1/projects")
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-readiness-project`)
      .send({ name: "Agreement project" });
    const projectId = project.body.project.id as string;
    await owner.agent
      .post(`/api/v1/projects/${projectId}/members`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-readiness-member`)
      .send({ email: clientEmail, role: "CLIENT" });
    const source = await owner.agent
      .post(`/api/v1/projects/${projectId}/messages`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-readiness-message`)
      .send({ content: "The website must include a contact form.", channel: "website" });
    expect(source.status).toBe(201);
    expect(
      (
        await owner.agent
          .post(`/api/v1/projects/${projectId}/analysis`)
          .set("x-csrf-token", owner.csrf)
          .set("idempotency-key", `${suffix}-readiness-analysis`)
          .send({})
      ).status,
    ).toBe(201);
    const requirement = (await owner.agent.get(`/api/v1/projects/${projectId}/requirements`)).body.requirements[0];
    expect(
      (
        await owner.agent
          .post(`/api/v1/projects/${projectId}/requirements/${requirement.id}/approve`)
          .set("x-csrf-token", owner.csrf)
          .set("idempotency-key", `${suffix}-readiness-requirement-approval`)
          .send({ expectedVersion: 1 })
      ).status,
    ).toBe(200);
    const brief = await owner.agent.get(`/api/v1/projects/${projectId}/brief`);
    const edited = await owner.agent
      .put(`/api/v1/projects/${projectId}/brief`)
      .set("x-csrf-token", owner.csrf)
      .send({
        version: brief.body.brief.version,
        content: {
          objective: "Create a contact form website.",
          scope: ["Contact form website"],
          acceptanceCriteria: ["A visitor can submit name and email."],
          clientResponsibilities: ["Provide contact details for the form"],
          developerResponsibilities: ["Implement the contact form"],
          deliveryExpectations: ["Review the implemented form"],
        },
      });
    expect(edited.status).toBe(200);
    const readiness = await owner.agent.get(`/api/v1/projects/${projectId}/readiness`);
    expect(readiness.body.readiness.status).toBe("READY");
    const snapshotResponse = await owner.agent
      .post(`/api/v1/projects/${projectId}/brief-snapshots`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-snapshot-1`)
      .send({});
    expect(snapshotResponse.status).toBe(201);
    const snapshot = snapshotResponse.body.snapshot;
    const snapshotAgain = await owner.agent
      .post(`/api/v1/projects/${projectId}/brief-snapshots`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-snapshot-1`)
      .send({});
    expect(snapshotAgain.body.snapshot.id).toBe(snapshot.id);
    expect((await outsider.agent.get(`/api/v1/projects/${projectId}/brief-snapshots/${snapshot.id}`)).status).toBe(404);

    const clientResponse = await client.agent
      .post(`/api/v1/projects/${projectId}/brief-snapshots/${snapshot.id}/approval/client`)
      .set("x-csrf-token", client.csrf)
      .set("idempotency-key", `${suffix}-client-approval-1`)
      .send({ snapshotVersion: snapshot.version, decision: "APPROVED" });
    expect(clientResponse.status).toBe(200);
    const developerResponse = await owner.agent
      .post(`/api/v1/projects/${projectId}/brief-snapshots/${snapshot.id}/approval/developer`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-developer-approval-1`)
      .send({ snapshotVersion: snapshot.version, decision: "APPROVED" });
    expect(developerResponse.status).toBe(200);
    expect(developerResponse.body.agreement.status).toBe("APPROVED");
    expect(
      (await owner.agent.get(`/api/v1/projects/${projectId}/brief-snapshots/${snapshot.id}/export?format=markdown`))
        .text,
    ).toContain("# CLARIVO Project Brief");
    const stale = await owner.agent
      .post(`/api/v1/projects/${projectId}/brief-snapshots/${snapshot.id}/approval/developer`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-developer-stale-approval`)
      .send({ snapshotVersion: snapshot.version + 1, decision: "APPROVED" });
    expect(stale.status).toBe(409);

    const newerBrief = await owner.agent
      .put(`/api/v1/projects/${projectId}/brief`)
      .set("x-csrf-token", owner.csrf)
      .send({
        version: edited.body.brief.version,
        content: { ...edited.body.brief.content, objective: "Create a contact form website for small businesses." },
      });
    expect(newerBrief.status).toBe(200);
    const newScopeEvidence = await owner.agent
      .post(`/api/v1/projects/${projectId}/messages`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-new-scope-evidence`)
      .send({ content: "Create a contact form website for small businesses.", channel: "website" });
    expect(newScopeEvidence.status).toBe(201);
    const secondSnapshot = await owner.agent
      .post(`/api/v1/projects/${projectId}/brief-snapshots`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-snapshot-2`)
      .send({});
    expect(secondSnapshot.status).toBe(201);
    expect((await owner.agent.get(`/api/v1/projects/${projectId}/agreement`)).body.agreement.status).toBe("PENDING");
    expect(await prisma.agreementDecisionRecord.count({ where: { agreementId: snapshot.agreement.id } })).toBe(2);
  });

  it("handles idempotent requirement review, dependency validation, and invalidates approved agreement on material revision", async () => {
    const suffix = `${Date.now()}-rev`;
    const app = createApp({ prisma, aiProvider: new ReadinessProvider() });
    const owner = await register(app, `rev-owner-${suffix}@example.com`);
    const clientEmail = `rev-client-${suffix}@example.com`;
    const client = await register(app, clientEmail);

    const projectRes = await owner.agent
      .post("/api/v1/projects")
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-project`)
      .send({ name: "Revision & Dependency Project" });
    expect(projectRes.status).toBe(201);
    const projectId = projectRes.body.project.id as string;

    await owner.agent
      .post(`/api/v1/projects/${projectId}/members`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-member`)
      .send({ email: clientEmail, role: "CLIENT" });

    const msgRes = await owner.agent
      .post(`/api/v1/projects/${projectId}/messages`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-msg`)
      .send({
        content: "The website must include a contact form and a multi-step quote request form.",
        channel: "website",
      });
    expect(msgRes.status).toBe(201);

    const analysisRes = await owner.agent
      .post(`/api/v1/projects/${projectId}/analysis`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-analysis`)
      .send({});
    expect(analysisRes.status).toBe(201);

    const req = (await owner.agent.get(`/api/v1/projects/${projectId}/requirements`)).body.requirements[0];
    // First approval
    const approve1 = await owner.agent
      .post(`/api/v1/projects/${projectId}/requirements/${req.id}/approve`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-approve-1`)
      .send({ expectedVersion: req.version });
    expect(approve1.status).toBe(200);
    expect(approve1.body.requirement.approvalStatus).toBe("APPROVED");

    // BUG-22: Idempotent repeat approval with a different idempotency key does not error or bump version
    const approve2 = await owner.agent
      .post(`/api/v1/projects/${projectId}/requirements/${req.id}/approve`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-approve-2`)
      .send({ expectedVersion: approve1.body.requirement.version });
    expect(approve2.status).toBe(200);
    expect(approve2.body.requirement.approvalStatus).toBe("APPROVED");

    // BUG-25: Create a PROPOSED dependency (via Prisma or API) and validate/reject it via PATCH
    const existingRun = await prisma.analysisRun.findFirstOrThrow({ where: { projectId } });
    const secondReq = await prisma.requirement.create({
      data: {
        project: { connect: { id: projectId } },
        analysisRun: { connect: { id: existingRun.id } },
        description: "Send confirmation email after contact form submission.",
        category: "FUNCTIONAL",
        classification: "CONFIRMED",
        approvalStatus: "APPROVED",
        version: 1,
        evidence: {
          create: {
            sourceMessage: { connect: { id: msgRes.body.message.id } },
            quotation: "The website must include a contact form and a multi-step quote request form.",
            startOffset: 0,
            endOffset: Array.from("The website must include a contact form and a multi-step quote request form.")
              .length,
            sourceContentHash: "test-hash",
            validationStatus: "VALID",
            semanticSupport: true,
          },
        },
      },
    });
    const proposedDep = await prisma.requirementDependency.create({
      data: {
        project: { connect: { id: projectId } },
        fromRequirement: { connect: { id: secondReq.id } },
        toRequirement: { connect: { id: req.id } },
        description: "Confirmation email depends on contact form submission.",
        source: "AI",
        status: "PROPOSED",
      },
    });

    const validateDep = await owner.agent
      .patch(`/api/v1/projects/${projectId}/dependencies/${proposedDep.id}`)
      .set("x-csrf-token", owner.csrf)
      .send({ status: "VALIDATED" });
    expect(validateDep.status).toBe(200);
    expect(validateDep.body.dependency.status).toBe("VALIDATED");

    const rejectDep = await owner.agent
      .patch(`/api/v1/projects/${projectId}/dependencies/${proposedDep.id}`)
      .set("x-csrf-token", owner.csrf)
      .send({ status: "REJECTED" });
    expect(rejectDep.status).toBe(200);
    expect(rejectDep.body.dependency.status).toBe("REJECTED");

    // Complete brief and approve snapshot by both parties
    const brief = await owner.agent.get(`/api/v1/projects/${projectId}/brief`);
    const edited = await owner.agent
      .put(`/api/v1/projects/${projectId}/brief`)
      .set("x-csrf-token", owner.csrf)
      .send({
        version: brief.body.brief.version,
        content: {
          objective: "Create a contact form website.",
          scope: ["Contact form website"],
          acceptanceCriteria: ["A visitor can submit name and email."],
          clientResponsibilities: ["Provide contact details for the form"],
          developerResponsibilities: ["Implement the contact form"],
          deliveryExpectations: ["Review the implemented form"],
        },
      });
    expect(edited.status).toBe(200);

    const snapshotRes = await owner.agent
      .post(`/api/v1/projects/${projectId}/brief-snapshots`)
      .set("x-csrf-token", owner.csrf)
      .set("idempotency-key", `${suffix}-snap`)
      .send({});
    expect(snapshotRes.status).toBe(201);
    const snapshot = snapshotRes.body.snapshot;

    expect(
      (
        await client.agent
          .post(`/api/v1/projects/${projectId}/brief-snapshots/${snapshot.id}/approval/client`)
          .set("x-csrf-token", client.csrf)
          .set("idempotency-key", `${suffix}-client-app`)
          .send({ snapshotVersion: snapshot.version, decision: "APPROVED" })
      ).status,
    ).toBe(200);
    expect(
      (
        await owner.agent
          .post(`/api/v1/projects/${projectId}/brief-snapshots/${snapshot.id}/approval/developer`)
          .set("x-csrf-token", owner.csrf)
          .set("idempotency-key", `${suffix}-dev-app`)
          .send({ snapshotVersion: snapshot.version, decision: "APPROVED" })
      ).status,
    ).toBe(200);

    // BUG-23: Material revision to requirement invalidates the APPROVED agreement
    const reviseRes = await owner.agent
      .post(`/api/v1/projects/${projectId}/requirements/${req.id}/revisions`)
      .set("x-csrf-token", owner.csrf)
      .send({
        expectedVersion: approve2.body.requirement.version,
        description: "The website must include a contact form and a multi-step quote request form.",
        classification: "CONFIRMED",
        evidence: [
          {
            sourceMessageId: msgRes.body.message.id,
            quotation: "The website must include a contact form and a multi-step quote request form.",
            startOffset: 0,
            endOffset: Array.from("The website must include a contact form and a multi-step quote request form.")
              .length,
          },
        ],
        changeReason: "Expanded scope to include quote request.",
      });
    expect(reviseRes.status).toBe(201);

    const agreementAfter = await owner.agent.get(`/api/v1/projects/${projectId}/agreement`);
    expect(agreementAfter.status).toBe(200);
    expect(agreementAfter.body.agreement.status).toBe("INVALIDATED");
  });
});
