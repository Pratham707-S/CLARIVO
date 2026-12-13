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
    const source = input.messages.at(-1)!;
    const isScopeChange = source.channel === "scope-change";
    const requestedRequirement = "Appointment booking supports groups of up to 20 people.";
    const hasTwoCapabilities = /staff can review/i.test(source.content);
    const requirements = isScopeChange
      ? [requestedRequirement]
      : hasTwoCapabilities
        ? ["Visitors can book appointments.", "Staff can review the appointment schedule."]
        : ["Visitors can book an appointment."];
    return AnalysisOutputSchema.parse({
      projectObjective: "Create a booking website.",
      requirements: requirements.map((description) => ({
        description,
        category: "FUNCTIONAL",
        classification: "CONFIRMED",
        evidence: [
          {
            sourceMessageId: source.id,
            quotation: source.content,
            startOffset: 0,
            endOffset: source.content.length,
          },
        ],
        unresolvedDecisions: [],
        dependencyCandidates: [],
        contradictionCandidates: [],
      })),
      clarificationQuestions: [],
      clientResponsibilities: [],
      scopeAmbiguities: [],
      intelligence: {
        contradictions:
          isScopeChange && input.existingRequirements?.[0]
            ? [
                {
                  kind: "REVISION",
                  requirementId: input.existingRequirements[0].id,
                  proposedDescription: requestedRequirement,
                  sourceMessageId: source.id,
                  evidenceQuotation: source.content,
                  rationale: "The client explicitly expanded the existing appointment booking scope.",
                },
              ]
            : [],
        dependencies: [],
        scopeImpacts: isScopeChange
          ? [
              {
                sourceMessageId: source.id,
                evidenceQuotation: source.content,
                summary: "Expand appointment booking to include group bookings.",
                affectedRequirementIds: input.existingRequirements?.[0] ? [input.existingRequirements[0].id] : [],
                affectedModules: ["Appointment booking"],
                proposedModules: ["Group booking"],
                proposedRequirements: [],
                affectedTechnicalPlanIds: [],
                deliveryConstraints: [],
              },
            ]
          : [],
        facts: [],
      },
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
  async technicalPlan(input: AITechnicalPlanningInput): Promise<TechnicalPlanOutput> {
    const requirementReferences = input.requirements.map((requirement) => requirement.reference);
    return TechnicalPlanOutputSchema.parse({
      frontend: {
        recommendation: "Next.js",
        reasoning: "Supports the approved booking interface.",
        alternatives: [],
        unresolvedDecisions: [],
        requirementReferences,
      },
      backend: {
        recommendation: "Express",
        reasoning: "Supports the required booking API.",
        alternatives: [],
        unresolvedDecisions: [],
        requirementReferences,
      },
      database: {
        recommendation: "PostgreSQL",
        reasoning: "Persists appointment bookings.",
        alternatives: [],
        unresolvedDecisions: [],
        requirementReferences,
      },
      integrations: [],
      architecture: {
        recommendation: "Web client, API and relational database.",
        reasoning: "Separates booking presentation, validation and persistence.",
        alternatives: [],
        unresolvedDecisions: [],
        requirementReferences,
      },
      modules: [
        {
          name: "Appointment booking",
          description: "Create and retrieve appointments.",
          recommendation: "Use a booking module.",
          reasoning: "Directly implements approved scope.",
          alternatives: [],
          unresolvedDecisions: [],
          requirementReferences,
        },
      ],
      technicalDependencies: [],
      unresolvedTechnicalDecisions: [],
    });
  },
  async executionPlan(input) {
    const requirementReferences = input.requirements.map((requirement) => requirement.reference);
    if (input.priorPlan) {
      const plan = structuredClone(input.priorPlan);
      const milestone = plan.milestones[0]!;
      milestone.requirementReferences = [...new Set([...milestone.requirementReferences, ...requirementReferences])];
      if (input.changedRequirementReferences.length) {
        for (const task of plan.tasks)
          if (task.requirementReferences.some((ref) => input.changedRequirementReferences.includes(ref))) {
            task.description = "Implement appointment booking for individual and group visits up to 20 people.";
            task.acceptanceCriteria = ["Individual bookings and groups up to 20 people can be saved and retrieved."];
            task.rationale = "Updated to implement the accepted, evidence-backed group booking scope.";
          }
      }
      const covered = new Set(plan.tasks.flatMap((task) => task.requirementReferences));
      for (const reference of requirementReferences.filter((ref) => !covered.has(ref))) {
        plan.tasks.push({
          key: `scope-${reference}`,
          milestoneKey: milestone.key,
          title: "Implement newly approved scope",
          description: `Implement the approved capability referenced by ${reference}.`,
          responsibility: "FULL_STACK",
          priority: "MEDIUM",
          requirementReferences: [reference],
          technicalReferences: ["tech-1"],
          dependencies: [],
          acceptanceCriteria: ["The newly approved capability is implemented and verified against its requirement."],
          constraints: ["Follow the current approved technical plan."],
          deliverable: "Newly approved project capability",
          rationale: "This task covers the newly approved requirement.",
        });
      }
      return plan;
    }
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
          requirementReferences: requirementReferences.length > 1 ? [requirementReferences[0]!] : requirementReferences,
          acceptance: ["A visitor can submit a valid appointment and retrieve the saved booking."],
        },
      ],
      tasks: [
        {
          key: "booking-flow",
          milestoneKey: "booking-foundation",
          title: "Developer-approved booking task",
          description: "Implement the appointment booking flow in the approved web application.",
          responsibility: "FULL_STACK",
          priority: "HIGH",
          requirementReferences: [requirementReferences[0]!],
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
          title: "Developer-approved booking task",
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
        {
          key: "booking-verification",
          milestoneKey: "booking-foundation",
          title: "Verify booking persistence",
          description: "Verify that appointment bookings are saved and retrieved correctly.",
          responsibility: "QA",
          priority: "MEDIUM",
          requirementReferences: ["req-1"],
          technicalReferences: ["tech-1"],
          dependencies: [{ taskKey: "booking-flow", rationale: "A booking must exist before it can be verified." }],
          acceptanceCriteria: ["A saved appointment can be retrieved after the booking flow completes."],
          constraints: ["Use the approved persistence design."],
          deliverable: "Verified booking persistence",
          rationale: "Confirms the approved booking flow stores its result.",
        },
      ],
      clientDeliverables: ["Provide approved availability rules."],
      prerequisites: ["The technical plan is approved."],
      assumptions: [],
      risks: [],
      handoverChecklist: ["Review the booking acceptance checks."],
    };
    const cyclicEdit = {
      ...editPayload,
      tasks: editPayload.tasks.map((task) =>
        task.key === "booking-flow"
          ? { ...task, dependencies: [{ taskKey: "booking-flow", rationale: "This must happen first." }] }
          : task,
      ),
    };
    const invalidEdit = await agent
      .put(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}`)
      .set("x-csrf-token", token)
      .send(cyclicEdit);
    expect(invalidEdit.status).toBe(400);
    const edited = await agent
      .put(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}`)
      .set("x-csrf-token", token)
      .send(editPayload);
    expect(edited.status).toBe(200);
    expect(edited.body.plan.revision).toBe(2);
    expect(edited.body.plan.status).toBe("DRAFT");
    expect(edited.body.plan.uncoveredRequirements).toEqual([]);
    const staleEdit = await agent
      .put(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}`)
      .set("x-csrf-token", token)
      .send(editPayload);
    expect(staleEdit.status).toBe(409);

    const races = await Promise.all(
      ["A", "B"].map((suffixLetter) =>
        agent
          .put(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}`)
          .set("x-csrf-token", token)
          .send({ ...editPayload, expectedRevision: 2, summary: `Concurrent draft ${suffixLetter}.` }),
      ),
    );
    expect(races.filter((response) => response.status === 200)).toHaveLength(1);
    expect(races.filter((response) => response.status === 409)).toHaveLength(1);

    const secondEdit = await agent
      .put(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}`)
      .set("x-csrf-token", token)
      .send({ ...editPayload, expectedRevision: 3, summary: "Second reviewed appointment plan." });
    expect(secondEdit.status).toBe(200);
    expect(secondEdit.body.plan.revision).toBe(4);
    const persistedDraft = await prisma.executionPlan.findUniqueOrThrow({ where: { id: generated.body.plan.id } });
    expect(persistedDraft.status).toBe("DRAFT");
    expect(persistedDraft.revision).toBe(4);

    // Exercise stale coverage metadata: persisted requirement links still cover
    // the approved scope, so the server must reconcile the projection from rows.
    await prisma.executionPlan.update({
      where: { id: generated.body.plan.id },
      data: { scopeImpact: { uncoveredRequirements: [{ requirementId: "stale-cache", description: "Old gap" }] } },
    });
    const reconciled = await agent.get(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}`);
    expect(reconciled.body.plan.uncoveredRequirements).toEqual([]);

    const approved = await agent
      .post(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}/review`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-handover-review`)
      .send({ decision: "APPROVE" });
    expect(approved.status).toBe(200);
    expect(approved.body.plan.status).toBe("APPROVED");
    expect(approved.body.plan.summary).toBe("Second reviewed appointment plan.");
    expect(approved.body.plan.scopeImpact.uncoveredRequirements).toEqual([]);
    expect((await prisma.executionPlan.findUniqueOrThrow({ where: { id: generated.body.plan.id } })).status).toBe(
      "APPROVED",
    );
    const approvedExport = await agent.get(
      `/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}/export?format=json`,
    );
    expect(approvedExport.status).toBe(200);
    expect(approvedExport.text).toContain("Second reviewed appointment plan.");
    const approvedMarkdown = await agent.get(
      `/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}/export?format=markdown`,
    );
    expect(approvedMarkdown.status).toBe(200);
    expect(approvedMarkdown.text).toContain("Second reviewed appointment plan.");
    const duplicateReview = await agent
      .post(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}/review`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-handover-review`)
      .send({ decision: "APPROVE" });
    expect(duplicateReview.status).toBe(200);
    expect(duplicateReview.body.plan.status).toBe("APPROVED");
    const clientAgent = request.agent(app);
    const clientRegistered = await clientAgent.post("/api/v1/auth/register").send({
      email: `scope-client-${suffix}@example.com`,
      password: "correct horse battery staple",
      role: "CLIENT",
    });
    expect(clientRegistered.status).toBe(201);
    const clientToken = csrf(clientRegistered.headers["set-cookie"] as string[]);
    await prisma.projectMember.create({ data: { projectId, userId: clientRegistered.body.user.id, role: "CLIENT" } });
    const scopeRequest = await clientAgent
      .post(`/api/v1/projects/${projectId}/scope-changes`)
      .set("x-csrf-token", clientToken)
      .set("idempotency-key", `${suffix}-scope-change`)
      .send({ requestedChange: "Appointment booking supports groups of up to 20 people." });
    expect(scopeRequest.status).toBe(201);
    expect(scopeRequest.body.request.impact.proposedRequirements).toHaveLength(1);
    const acceptedScope = await agent
      .post(`/api/v1/projects/${projectId}/scope-changes/${scopeRequest.body.request.id}/review`)
      .set("x-csrf-token", token)
      .send({ decision: "ACCEPTED" });
    expect(acceptedScope.status).toBe(200);
    expect(acceptedScope.body.status).toBe("ACCEPTED");
    const revisedRequirement = await prisma.requirement.findFirstOrThrow({
      where: { projectId, description: "Appointment booking supports groups of up to 20 people." },
    });
    expect(revisedRequirement.version).toBe(2);
    expect(revisedRequirement.approvalStatus).toBe("PENDING");
    const invalidatedTechnicalPlan = await prisma.technicalPlan.findFirstOrThrow({
      where: { projectId },
      orderBy: { updatedAt: "desc" },
    });
    expect(invalidatedTechnicalPlan.status).toBe("PROPOSED");

    const staleV1 = await agent.get(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}`);
    expect(staleV1.body.plan.status).toBe("STALE");
    expect(staleV1.body.plan.scopeImpact.changedRequirementIds).toContain(requirement.id);
    expect(staleV1.body.plan.scopeImpact.affectedTaskKeys).toContain("booking-flow");
    expect(staleV1.body.plan.scopeImpact.affectedTaskKeys).toContain("booking-verification");
    expect(staleV1.body.plan.summary).toBe("Second reviewed appointment plan.");
    const staleReview = await agent
      .post(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}/review`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-stale-review`)
      .send({ decision: "APPROVE" });
    expect(staleReview.status).toBe(409);
    expect(staleReview.body.error.code).toBe("EXECUTION_PLAN_STALE");
    expect(
      (await agent.get(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}/export?format=markdown`))
        .status,
    ).toBe(409);
    expect(
      (await agent.get(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}/export?format=json`))
        .status,
    ).toBe(409);

    const approvedRevision = await agent
      .post(`/api/v1/projects/${projectId}/requirements/${revisedRequirement.id}/approve`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-approve-revised-requirement`)
      .send({ expectedVersion: revisedRequirement.version });
    expect(approvedRevision.status).toBe(200);
    const blockedV2 = await agent
      .post(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}/revise`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-blocked-v2`)
      .send({});
    expect(blockedV2.status).toBe(409);
    expect(blockedV2.body.error.code).toBe("EXECUTION_PLAN_BLOCKED");
    const regeneratedTechnical = await agent
      .post(`/api/v1/projects/${projectId}/technical-plan`)
      .set("x-csrf-token", token)
      .send({});
    expect(regeneratedTechnical.status).toBe(201);
    expect(regeneratedTechnical.body.plan.status).toBe("PROPOSED");
    const reviewedTechnical = await agent
      .post(`/api/v1/projects/${projectId}/technical-plan/${regeneratedTechnical.body.plan.id}/review`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-approve-revised-technical`)
      .send({ decision: "APPROVE" });
    expect(reviewedTechnical.status).toBe(200);
    expect(reviewedTechnical.body.plan.status).toBe("APPROVED");

    const v2Response = await agent
      .post(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}/revise`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-execution-v2`)
      .send({});
    expect(v2Response.status).toBe(201);
    expect(v2Response.body.plan.version).toBe(2);
    expect(v2Response.body.plan.status).toBe("DRAFT");
    expect(v2Response.body.plan.milestones[0].tasks[0].title).toBe("Developer-approved booking task");
    expect(v2Response.body.plan.milestones[0].tasks[0].description).toContain("group");
    expect(v2Response.body.plan.milestones[0].tasks[1].title).toBe("Verify booking persistence");
    expect(v2Response.body.plan.milestones[0].tasks[1].dependencies[0].taskKey).toBe("booking-flow");
    const approvedV2 = await agent
      .post(`/api/v1/projects/${projectId}/execution-plan/${v2Response.body.plan.id}/review`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-approve-v2`)
      .send({ decision: "APPROVE" });
    expect(approvedV2.status).toBe(200);
    expect(approvedV2.body.plan.status).toBe("APPROVED");
    expect(
      (await agent.get(`/api/v1/projects/${projectId}/execution-plan/${v2Response.body.plan.id}/export?format=json`))
        .status,
    ).toBe(200);
    expect(
      (
        await agent.get(
          `/api/v1/projects/${projectId}/execution-plan/${v2Response.body.plan.id}/export?format=markdown`,
        )
      ).status,
    ).toBe(200);
    const historicalV1 = await agent.get(`/api/v1/projects/${projectId}/execution-plan/${generated.body.plan.id}`);
    expect(historicalV1.body.plan.status).toBe("STALE");
    expect(historicalV1.body.plan.summary).toBe("Second reviewed appointment plan.");
    expect(historicalV1.body.plan.milestones[0].tasks[0].description).toBe(
      "Implement the appointment booking flow in the approved web application.",
    );

    const v3Response = await agent
      .post(`/api/v1/projects/${projectId}/execution-plan/generate`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-execution-v3`)
      .send({});
    expect(v3Response.status).toBe(201);
    expect(v3Response.body.plan.version).toBe(3);
    const editedV3 = await agent
      .put(`/api/v1/projects/${projectId}/execution-plan/${v3Response.body.plan.id}`)
      .set("x-csrf-token", token)
      .send({ ...editPayload, summary: "Draft before a concurrent requirement revision." });
    expect(editedV3.status).toBe(200);
    await prisma.requirement.update({ where: { id: revisedRequirement.id }, data: { version: { increment: 1 } } });
    const concurrentReview = await agent
      .post(`/api/v1/projects/${projectId}/execution-plan/${v3Response.body.plan.id}/review`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-concurrent-source-review`)
      .send({ decision: "APPROVE" });
    expect(concurrentReview.status).toBe(409);
    expect(concurrentReview.body.error.code).toBe("EXECUTION_PLAN_STALE");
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

  it("keeps uncovered approved requirements blocked with an actionable review error", async () => {
    const suffix = `${Date.now()}-exec-incomplete`;
    const app = createApp({ prisma, aiProvider: provider });
    const agent = request.agent(app);
    const registered = await agent
      .post("/api/v1/auth/register")
      .send({ email: `${suffix}@example.com`, password: "correct horse battery staple" });
    expect(registered.status).toBe(201);
    const token = csrf(registered.headers["set-cookie"] as string[]);
    const projectResponse = await agent
      .post("/api/v1/projects")
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-project`)
      .send({ name: "Incomplete handover fixture" });
    expect(projectResponse.status).toBe(201);
    const projectId = projectResponse.body.project.id as string;
    const message = await agent
      .post(`/api/v1/projects/${projectId}/messages`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-message`)
      .send({ content: "Visitors can book appointments and staff can review the schedule.", channel: "website" });
    expect(message.status).toBe(201);
    expect(
      (
        await agent
          .post(`/api/v1/projects/${projectId}/analysis`)
          .set("x-csrf-token", token)
          .set("idempotency-key", `${suffix}-analysis`)
          .send({})
      ).status,
    ).toBe(201);
    const requirements = (await agent.get(`/api/v1/projects/${projectId}/requirements`)).body.requirements;
    expect(requirements).toHaveLength(2);
    for (const requirement of requirements)
      expect(
        (
          await agent
            .post(`/api/v1/projects/${projectId}/requirements/${requirement.id}/approve`)
            .set("x-csrf-token", token)
            .set("idempotency-key", `${suffix}-approve-${requirement.id}`)
            .send({ expectedVersion: requirement.version })
        ).status,
      ).toBe(200);
    const techPlan = await agent
      .post(`/api/v1/projects/${projectId}/technical-plan`)
      .set("x-csrf-token", token)
      .send({});
    expect(techPlan.status).toBe(201);
    const techApproval = await agent
      .post(`/api/v1/projects/${projectId}/technical-plan/${techPlan.body.plan.id}/review`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-tech-review`)
      .send({ decision: "APPROVE" });
    expect(techApproval.status).toBe(200);
    const plan = await agent
      .post(`/api/v1/projects/${projectId}/execution-plan/generate`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-generate`)
      .send({});
    expect(plan.status).toBe(201);
    expect(plan.body.plan.status).toBe("DRAFT_INCOMPLETE");
    expect(plan.body.plan.uncoveredRequirements).toHaveLength(1);
    const review = await agent
      .post(`/api/v1/projects/${projectId}/execution-plan/${plan.body.plan.id}/review`)
      .set("x-csrf-token", token)
      .set("idempotency-key", `${suffix}-review`)
      .send({ decision: "APPROVE" });
    expect(review.status).toBe(409);
    expect(review.body.error.code).toBe("EXECUTION_PLAN_INCOMPLETE");
    expect(review.body.error.details.uncoveredRequirements).toHaveLength(1);
  });
});
const appForClient = createApp({ prisma, aiProvider: provider });
