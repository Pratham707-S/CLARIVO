import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AnalysisOutputSchema,
  TechnicalPlanOutputSchema,
  type AnalysisOutput,
  type TechnicalPlanOutput,
} from "@clarivo/contracts";
import { createApp } from "../src/app.js";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";
import type { AIAnalysisInput, AIProvider, AITechnicalPlanningInput } from "../src/integrations/ai/provider.js";

const prisma = createPrismaClient();
let createdProjectId = "";
const provider: AIProvider = {
  async analyze(input: AIAnalysisInput): Promise<AnalysisOutput> {
    const source = input.messages[0]!;
    return AnalysisOutputSchema.parse({
      projectObjective: "Create a booking website.",
      requirements: [
        {
          description: "Visitors can book an appointment.",
          category: "FUNCTIONAL",
          classification: "CONFIRMED",
          evidence: [
            { sourceMessageId: source.id, quotation: source.content, startOffset: 0, endOffset: source.content.length },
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
        objective: "Create a booking website.",
        scope: ["Appointment booking"],
        deliverables: ["Booking website"],
        nonFunctionalRequirements: [],
        clientResponsibilities: [],
        unresolvedDecisions: [],
      },
    });
  },
  async technicalPlan(_input: AITechnicalPlanningInput): Promise<TechnicalPlanOutput> {
    return TechnicalPlanOutputSchema.parse({
      frontend: {
        recommendation: "Next.js",
        reasoning: "Supports the approved booking interface.",
        alternatives: [],
        unresolvedDecisions: [],
        requirementReferences: ["req-1"],
      },
      backend: {
        recommendation: "Express",
        reasoning: "Supports the required booking API.",
        alternatives: [],
        unresolvedDecisions: [],
        requirementReferences: ["req-1"],
      },
      database: {
        recommendation: "PostgreSQL",
        reasoning: "Persists appointment bookings.",
        alternatives: [],
        unresolvedDecisions: [],
        requirementReferences: ["req-1"],
      },
      integrations: [],
      architecture: {
        recommendation: "Web client, API and relational database.",
        reasoning: "Separates booking presentation, validation and persistence.",
        alternatives: [],
        unresolvedDecisions: [],
        requirementReferences: ["req-1"],
      },
      modules: [
        {
          name: "Appointment booking",
          description: "Create and retrieve appointments.",
          recommendation: "Use a booking module.",
          reasoning: "Directly implements approved scope.",
          alternatives: [],
          unresolvedDecisions: [],
          requirementReferences: ["req-1"],
        },
      ],
      technicalDependencies: [],
      unresolvedTechnicalDecisions: [],
    });
  },
  async executionPlan() {
    return {
      summary: "Deliver the approved appointment booking website.",
      implementationSummary: "Build, verify and hand over the approved appointment booking flow.",
      milestones: [
        {
          key: "booking-foundation",
          title: "Booking foundation",
          description: "Implement the approved booking capability.",
          objective: "Allow visitors to book appointments.",
          order: 1,
          requirementReferences: ["req-1"],
          acceptance: ["A visitor can submit a valid appointment and retrieve the saved booking."],
        },
      ],
      tasks: [
        {
          key: "booking-flow",
          milestoneKey: "booking-foundation",
          title: "Build appointment booking",
          description: "Implement the appointment booking flow in the approved web application.",
          responsibility: "FULL_STACK",
          priority: "HIGH",
          requirementReferences: ["req-1"],
          technicalReferences: ["tech-1"],
          dependencies: [],
          acceptanceCriteria: ["A visitor can submit a valid appointment and receives a saved booking confirmation."],
          constraints: ["Use the approved API and database design."],
          deliverable: "Appointment booking flow",
          rationale: "This implements the approved visitor booking requirement.",
        },
      ],
      clientDeliverables: ["Provide appointment availability rules."],
      prerequisites: ["Current technical plan is approved."],
      assumptions: [],
      risks: [],
      handoverChecklist: ["Review booking flow and acceptance criteria."],
    };
  },
};
function csrf(cookies: string[] | undefined) {
  const raw = cookies
    ?.find((x) => x.startsWith("clarivo_csrf="))
    ?.split(";")[0]
    ?.slice("clarivo_csrf=".length);
  if (!raw) throw new Error("CSRF cookie missing");
  return decodeURIComponent(raw);
}

describe("execution handover persistence and authorization", () => {
  beforeAll(async () => {
    assertSafeDestructiveTestDatabase();
    await prisma.$connect();
  });
  afterAll(async () => prisma.$disconnect());
  it("persists an idempotent plan, requires developer review and makes it stale after source revision", async () => {
    const suffix = `${Date.now()}-exec`;
    const app = createApp({ prisma, aiProvider: provider });
    const agent = request.agent(app);
    const registered = await agent
      .post("/api/v1/auth/register")
      .send({ email: `${suffix}@example.com`, password: "correct horse battery staple" });
    expect(registered.status).toBe(201);
    const token = csrf(registered.headers["set-cookie"] as string[]);
    const projectRes = await agent
      .post("/api/v1/projects")
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-project`)
      .send({ name: "Appointment Bookings" });
    expect(projectRes.status).toBe(201);
    const projectId = projectRes.body.project.id as string;
    createdProjectId = projectId;
    const message = await agent
      .post(`/api/v1/projects/${projectId}/messages`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-message`)
      .send({ content: "Visitors need to book an appointment online.", channel: "website" });
    expect(message.status).toBe(201);
    const analysis = await agent
      .post(`/api/v1/projects/${projectId}/analysis`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-analysis`)
      .send({});
    expect(analysis.status).toBe(201);
    const requirement = (await agent.get(`/api/v1/projects/${projectId}/requirements`)).body.requirements[0];
    expect(
      (
        await agent
          .post(`/api/v1/projects/${projectId}/requirements/${requirement.id}/approve`)
          .set("x-csrf-token", token)
          .set("idempotency-key", `${suffix}-requirement`)
          .send({ expectedVersion: requirement.version })
      ).status,
    ).toBe(200);
    const brief = (await agent.get(`/api/v1/projects/${projectId}/brief`)).body.brief;
    const updateBrief = await agent
      .put(`/api/v1/projects/${projectId}/brief`)
      .set("x-csrf-token", token)
      .send({
        version: brief.version,
        content: {
          objective: "Create a booking website.",
          scope: ["Appointment booking"],
          acceptanceCriteria: ["A visitor can book an appointment."],
          clientResponsibilities: [],
          developerResponsibilities: [],
          deliveryExpectations: [],
        },
      });
    expect(updateBrief.status).toBe(200);
    expect(
      (await agent.get(`/api/v1/projects/${projectId}/execution-plan/readiness`)).body.readiness.blockers,
    ).toContain("CURRENT_TECHNICAL_PLAN_NOT_APPROVED");
    const generatedTech = await agent
      .post(`/api/v1/projects/${projectId}/technical-plan`)
      .set("x-csrf-token", token)
      .send({});
    expect(generatedTech.status).toBe(201);
    const approvedTech = await agent
      .post(`/api/v1/projects/${projectId}/technical-plan/${generatedTech.body.plan.id}/review`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-tech-review`)
      .send({ decision: "APPROVE" });
    expect(approvedTech.status).toBe(200);
    const generated = await agent
      .post(`/api/v1/projects/${projectId}/execution-plan/generate`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-generate`)
      .send({});
    expect(generated.status).toBe(201);
    expect(generated.body.plan.status).toBe("DRAFT");
    expect(generated.body.plan.milestones[0].tasks[0].requirements[0].id).toBe(requirement.id);
    const requirementSnapshot = generated.body.plan.requirements.find(
      (item: { id: string }) => item.id === requirement.id,
    );
    expect(requirementSnapshot.description).toBe(requirement.description);
    expect(requirementSnapshot.evidence).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sourceMessageId: message.body.message.id,
          quotation: "Visitors need to book an appointment online.",
        }),
      ]),
    );
    const repeated = await agent
      .post(`/api/v1/projects/${projectId}/execution-plan/generate`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-generate`)
      .send({});
    expect(repeated.body.plan.id).toBe(generated.body.plan.id);
    const editPayload = {
      expectedRevision: 1,
      summary: "Deliver the reviewed appointment booking website.",
      implementationSummary: "Implement and verify the reviewed appointment booking flow.",
      milestones: [
        {
          key: "booking-foundation",
          title: "Booking foundation",
          description: "Implement the approved booking capability.",
          objective: "Allow visitors to book appointments.",
          order: 1,
          requirementReferences: ["req-1"],
          acceptance: ["A visitor can submit a valid appointment and retrieve the saved booking."],
        },
      ],
      tasks: [
        {
          key: "booking-flow",
          milestoneKey: "booking-foundation",
          title: "Build appointment booking",
          description: "Implement the appointment booking flow in the approved web application.",
          responsibility: "FULL_STACK",
          priority: "HIGH",
          requirementReferences: ["req-1"],
          technicalReferences: ["tech-1"],
          dependencies: [],
          acceptanceCriteria: ["An authorized user can complete the booking flow and retrieve its persisted result."],
          constraints: ["Use the approved API and database design."],
          deliverable: "Appointment booking flow",
          rationale: "This implements the approved booking requirement.",
        },
      ],
      clientDeliverables: ["Provide approved availability rules."],
      prerequisites: ["The technical plan is approved."],
      assumptions: [],
      risks: [],
      handoverChecklist: ["Review the booking acceptance checks."],
    };
    const edited = await agent
      .put(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}`)
      .set("x-csrf-token", token)
      .send(editPayload);
    expect(edited.status).toBe(200);
    expect(edited.body.plan.revision).toBe(2);
    const staleEdit = await agent
      .put(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}`)
      .set("x-csrf-token", token)
      .send(editPayload);
    expect(staleEdit.status).toBe(409);
    const approved = await agent
      .post(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}/review`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-handover-review`)
      .send({ decision: "APPROVE" });
    expect(approved.status).toBe(200);
    expect(approved.body.plan.status).toBe("APPROVED");
    const approvedExport = await agent.get(
      `/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}/export?format=json`,
    );
    expect(approvedExport.status).toBe(200);
    expect(approvedExport.text).toContain("Deliver the reviewed appointment");
    const duplicateReview = await agent
      .post(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}/review`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-handover-review`)
      .send({ decision: "APPROVE" });
    expect(duplicateReview.status).toBe(200);
    expect(duplicateReview.body.plan.status).toBe("APPROVED");
    const updated = await prisma.requirement.update({
      where: { id: requirement.id },
      data: { version: { increment: 1 } },
    });
    expect(updated.version).toBe(requirement.version + 1);
    const stale = await agent.get(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}`);
    expect(stale.body.plan.status).toBe("STALE");
    expect(stale.body.plan.scopeImpact.changedRequirementIds).toContain(requirement.id);
    expect(
      (await agent.get(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}/export?format=markdown`))
        .status,
    ).toBe(409);
  });
  it("rejects a client role from developer-only execution plan routes", async () => {
    const agent = request.agent(appForClient);
    const registered = await agent
      .post("/api/v1/auth/register")
      .send({ email: `client-${Date.now()}@example.com`, password: "correct horse battery staple", role: "CLIENT" });
    expect(registered.status).toBe(201);
    const response = await agent.get(`/api/v1/projects/${createdProjectId}/execution-plan`);
    expect([401, 403, 404]).toContain(response.status);
  });
});
const appForClient = createApp({ prisma, aiProvider: provider });
