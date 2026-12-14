import { beforeAll, afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { DirectProjectDiscussionResponseSchema, DirectProjectMessageResponseSchema } from "@clarivo/contracts";
import { createApp } from "../src/app.js";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { MockAIProvider } from "../src/integrations/ai/mock.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";
import { searchDevelopers } from "../src/application/client-collaboration.js";

const prisma = createPrismaClient();
const baseMockProvider = new MockAIProvider({
  projectObjective: "Private client project",
  requirements: [],
  clarificationQuestions: [],
  clientResponsibilities: [],
  scopeAmbiguities: [],
  briefDraft: {
    objective: "Private client project",
    scope: [],
    deliverables: [],
    nonFunctionalRequirements: [],
    clientResponsibilities: [],
    unresolvedDecisions: [],
  },
});
const app = createApp({
  prisma,
  aiProvider: {
    async analyze(input) {
      const output = await baseMockProvider.analyze(input);
      const scopeMessage = input.messages.find((message) => message.channel === "scope-change");
      return {
        ...output,
        requirements: scopeMessage?.content.includes("wishlist")
          ? [
              {
                description: "Customers can save favorite products to a wishlist.",
                category: "FUNCTIONAL" as const,
                classification: "CONFIRMED" as const,
                evidence: [
                  {
                    sourceMessageId: scopeMessage.id,
                    quotation: scopeMessage.content,
                    startOffset: 0,
                    endOffset: Array.from(scopeMessage.content).length,
                  },
                ],
                unresolvedDecisions: [],
                dependencyCandidates: [],
                contradictionCandidates: [],
              },
            ]
          : output.requirements,
        intelligence: {
          contradictions: [],
          dependencies: [],
          facts: [],
          scopeImpacts: scopeMessage
            ? [
                {
                  sourceMessageId: scopeMessage.id,
                  evidenceQuotation: scopeMessage.content,
                  summary: "Test assessment based on the submitted scope-change evidence.",
                  affectedRequirementIds: input.existingRequirements?.map((item) => item.id) ?? [],
                  affectedModules: [],
                  affectedTechnicalPlanIds: [],
                  deliveryConstraints: [],
                },
              ]
            : [],
        },
      };
    },
  },
});

function cookieHeader(response: request.Response) {
  return (response.headers["set-cookie"] ?? []).join("; ");
}
function csrf(cookie: string) {
  return cookie.match(/clarivo_csrf=([^;]+)/)?.[1] ?? "";
}

async function register(email: string, role: "DEVELOPER" | "CLIENT", name?: string) {
  const response = await request(app)
    .post("/api/v1/auth/register")
    .send({
      email,
      password: "collaboration-test-password",
      role,
      name: name ?? (role === "DEVELOPER" ? "North Star Studio" : "Client A"),
    });
  expect(response.status).toBe(201);
  const cookies = cookieHeader(response);
  return { cookies, csrf: csrf(cookies), user: response.body.user as { id: string } };
}

describe("independent client project collaboration", () => {
  beforeAll(async () => {
    assertSafeDestructiveTestDatabase();
    await prisma.$connect();
  });
  afterAll(async () => prisma.$disconnect());

  it("creates a private client project, requests and accepts sharing, and preserves isolation", async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const developer = await register(`collab-developer-${suffix}@test.invalid`, "DEVELOPER");
    const client = await register(`collab-client-${suffix}@test.invalid`, "CLIENT");
    const searchOnlyDeveloper = await register(
      `search-only-${suffix}@test.invalid`,
      "DEVELOPER",
      `Searchable Studio ${suffix}`,
    );
    expect((await request(app).get("/api/v1/client/connection-requests").set("Cookie", developer.cookies)).status).toBe(
      403,
    );

    const hiddenBeforeOptIn = await request(app)
      .get(`/api/v1/client/developers/search?query=${encodeURIComponent(`Searchable Studio ${suffix}`)}`)
      .set("Cookie", client.cookies);
    expect(hiddenBeforeOptIn.body.developers).toHaveLength(0);
    const optedIn = await request(app)
      .patch("/api/v1/developer/workspace/discoverability")
      .set("Cookie", searchOnlyDeveloper.cookies)
      .set("X-CSRF-Token", searchOnlyDeveloper.csrf)
      .send({ discoverable: true });
    expect(optedIn.status).toBe(200);
    const persistedVisibility = await request(app)
      .get("/api/v1/developer/workspace/discoverability")
      .set("Cookie", searchOnlyDeveloper.cookies);
    expect(persistedVisibility.body.workspace.workspaceDiscoverable).toBe(true);
    expect(
      await prisma.user.findUniqueOrThrow({
        where: { id: searchOnlyDeveloper.user.id },
        select: { workspaceDiscoverable: true },
      }),
    ).toEqual({ workspaceDiscoverable: true });
    await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", searchOnlyDeveloper.cookies)
      .set("X-CSRF-Token", searchOnlyDeveloper.csrf)
      .send();
    const developerLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: `search-only-${suffix}@test.invalid`, password: "collaboration-test-password" });
    expect(developerLogin.status).toBe(200);
    const developerLoginCookies = cookieHeader(developerLogin);
    searchOnlyDeveloper.cookies = developerLoginCookies;
    searchOnlyDeveloper.csrf = csrf(developerLoginCookies);
    const afterLoginVisibility = await request(app)
      .get("/api/v1/developer/workspace/discoverability")
      .set("Cookie", developerLoginCookies);
    expect(afterLoginVisibility.body.workspace.workspaceDiscoverable).toBe(true);
    let directoryPage = 1;
    let directoryMatch = false;
    do {
      const pageResult = await request(app)
        .get(`/api/v1/client/developers/search?page=${directoryPage}&pageSize=1`)
        .set("Cookie", client.cookies);
      expect(pageResult.status).toBe(200);
      expect(pageResult.body.page).toBe(directoryPage);
      expect(pageResult.body.pageSize).toBe(1);
      directoryMatch ||= pageResult.body.developers.some(
        (item: { id: string }) => item.id === searchOnlyDeveloper.user.id,
      );
      directoryPage += 1;
      if (!pageResult.body.hasMore) break;
    } while (directoryPage <= 100);
    expect(directoryMatch).toBe(true);
    const searchableWithoutProject = await request(app)
      .get(`/api/v1/client/developers/search?query=${encodeURIComponent(`sEaRcHaBlE sTuDiO ${suffix}`)}`)
      .set("Cookie", client.cookies);
    expect(searchableWithoutProject.body.developers[0].id).toBe(searchOnlyDeveloper.user.id);
    expect(searchableWithoutProject.body.developers[0]).not.toHaveProperty("email");
    const explicitlyExcluded = await searchDevelopers(prisma, "", 1, 50, client.user.email, [
      searchOnlyDeveloper.user.id,
    ]);
    expect(explicitlyExcluded.developers.some((item) => item.id === searchOnlyDeveloper.user.id)).toBe(false);
    expect(
      (await request(app).get("/api/v1/developer/workspace/discoverability").set("Cookie", client.cookies)).status,
    ).toBe(403);

    const developerProject = await request(app)
      .post("/api/v1/projects")
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .set("Idempotency-Key", `dev-${suffix}`)
      .send({ name: "North Star Workspace" });
    expect(developerProject.status).toBe(201);
    const developerVisibility = await request(app)
      .patch("/api/v1/developer/workspace/discoverability")
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .send({ discoverable: true });
    expect(developerVisibility.status).toBe(200);
    const developers = await request(app)
      .get(`/api/v1/client/developers/search?query=${encodeURIComponent("North Star")}`)
      .set("Cookie", client.cookies);
    expect(developers.status).toBe(200);
    expect(developers.body.developers).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: developer.user.id })]),
    );

    const privateProject = await request(app)
      .post("/api/v1/client/projects")
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `client-${suffix}`)
      .send({ name: "Private booking idea" });
    expect(privateProject.status).toBe(201);
    const projectId = privateProject.body.project.id as string;
    expect((await request(app).get(`/api/v1/projects/${projectId}`).set("Cookie", developer.cookies)).status).toBe(404);
    const developerProjectsBefore = await request(app)
      .get("/api/v1/projects?portal=developer")
      .set("Cookie", developer.cookies);
    expect(developerProjectsBefore.body.projects).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: projectId })]),
    );

    const connection = await request(app)
      .post(`/api/v1/client/projects/${projectId}/connection-requests`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `request-${suffix}`)
      .send({ developerId: developer.user.id, consent: true });
    expect(connection.status).toBe(201);
    const noConsent = await request(app)
      .post(`/api/v1/client/projects/${projectId}/connection-requests`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `no-consent-${suffix}`)
      .send({ developerId: searchOnlyDeveloper.user.id, consent: false });
    expect(noConsent.status).toBe(400);
    const persistedPending = await request(app).get("/api/v1/client/connection-requests").set("Cookie", client.cookies);
    expect(persistedPending.body.requests).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ project: expect.objectContaining({ id: projectId }), status: "PENDING" }),
      ]),
    );
    const duplicateRequest = await request(app)
      .post(`/api/v1/client/projects/${projectId}/connection-requests`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `request-duplicate-${suffix}`)
      .send({ developerId: developer.user.id, consent: true });
    expect(duplicateRequest.status).toBe(409);

    const incoming = await request(app).get("/api/v1/developer/connection-requests").set("Cookie", developer.cookies);
    expect(incoming.status).toBe(200);
    expect(incoming.body.requests[0].project.id).toBe(projectId);
    expect(incoming.body.requests[0].client.id).toBe(client.user.id);
    const unauthorizedDecision = await request(app)
      .post(`/api/v1/developer/connection-requests/${connection.body.request.id}/decision`)
      .set("Cookie", searchOnlyDeveloper.cookies)
      .set("X-CSRF-Token", searchOnlyDeveloper.csrf)
      .set("Idempotency-Key", `unauthorized-${suffix}`)
      .send({ decision: "ACCEPTED" });
    expect(unauthorizedDecision.status).toBe(404);
    const concurrentAccepts = await Promise.all(
      ["a", "b"].map((attempt) =>
        request(app)
          .post(`/api/v1/developer/connection-requests/${connection.body.request.id}/decision`)
          .set("Cookie", developer.cookies)
          .set("X-CSRF-Token", developer.csrf)
          .set("Idempotency-Key", `accept-${attempt}-${suffix}`)
          .send({ decision: "ACCEPTED" }),
      ),
    );
    expect(concurrentAccepts.map((response) => response.status).sort()).toEqual([200, 409]);
    expect((await request(app).get(`/api/v1/projects/${projectId}`).set("Cookie", developer.cookies)).status).toBe(200);
    expect(
      await prisma.developerClientConnection.count({
        where: { developerId: developer.user.id, clientId: client.user.id, status: "ACTIVE" },
      }),
    ).toBe(1);
    expect(
      (await request(app).get("/api/v1/developer/client-connections").set("Cookie", developer.cookies)).body
        .connections,
    ).toEqual(
      expect.arrayContaining([expect.objectContaining({ client: expect.objectContaining({ id: client.user.id }) })]),
    );
    expect(
      (await request(app).get("/api/v1/client/developer-connections").set("Cookie", client.cookies)).body.connections,
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ developer: expect.objectContaining({ id: developer.user.id }) }),
      ]),
    );
    const developerProjectsAfter = await request(app)
      .get("/api/v1/projects?portal=developer")
      .set("Cookie", developer.cookies);
    expect(developerProjectsAfter.body.projects).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: projectId })]),
    );
    const clientProjects = await request(app).get("/api/v1/projects?portal=client").set("Cookie", client.cookies);
    expect(clientProjects.body.projects).toEqual(expect.arrayContaining([expect.objectContaining({ id: projectId })]));
    const futureClientProject = await request(app)
      .post("/api/v1/client/projects")
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `future-client-owned-${suffix}`)
      .send({ name: "Private future project" });
    expect(futureClientProject.status).toBe(201);
    const developerProjectsAfterFutureProject = await request(app)
      .get("/api/v1/projects?portal=developer")
      .set("Cookie", developer.cookies);
    expect(developerProjectsAfterFutureProject.body.projects).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: futureClientProject.body.project.id })]),
    );

    const declineRequest = await request(app)
      .post(`/api/v1/client/projects/${projectId}/connection-requests`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `second-developer-${suffix}`)
      .send({ developerId: searchOnlyDeveloper.user.id, consent: true });
    expect(declineRequest.status).toBe(201);
    const declined = await request(app)
      .post(`/api/v1/developer/connection-requests/${declineRequest.body.request.id}/decision`)
      .set("Cookie", searchOnlyDeveloper.cookies)
      .set("X-CSRF-Token", searchOnlyDeveloper.csrf)
      .set("Idempotency-Key", `decline-${suffix}`)
      .send({ decision: "DECLINED" });
    expect(declined.status).toBe(200);
    const clientStates = await request(app).get("/api/v1/client/connection-requests").set("Cookie", client.cookies);
    expect(clientStates.body.requests).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: declineRequest.body.request.id, status: "DECLINED" })]),
    );

    const cancelCandidate = await request(app)
      .post(`/api/v1/client/projects/${projectId}/connection-requests`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `cancel-candidate-${suffix}`)
      .send({ developerId: searchOnlyDeveloper.user.id, consent: true });
    expect(cancelCandidate.status).toBe(201);
    const canceled = await request(app)
      .delete(`/api/v1/client/connection-requests/${cancelCandidate.body.request.id}`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf);
    expect(canceled.status).toBe(200);
    expect(canceled.body.request.status).toBe("CANCELED");
    const cannotCancelAgain = await request(app)
      .delete(`/api/v1/client/connection-requests/${cancelCandidate.body.request.id}`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf);
    expect(cannotCancelAgain.status).toBe(409);

    const message = await request(app)
      .post(`/api/v1/projects/${projectId}/discussion`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `message-${suffix}`)
      .send({ content: "Please include appointment reminders." });
    expect(message.status).toBe(201);
    expect(DirectProjectMessageResponseSchema.safeParse(message.body).success).toBe(true);
    const duplicate = await request(app)
      .post(`/api/v1/projects/${projectId}/discussion`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `message-${suffix}`)
      .send({ content: "Please include appointment reminders." });
    expect(duplicate.status).toBe(201);
    expect(duplicate.body.message.id).toBe(message.body.message.id);
    const changedRetry = await request(app)
      .post(`/api/v1/projects/${projectId}/discussion`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `message-${suffix}`)
      .send({ content: "Changed text with the same retry key." });
    expect(changedRetry.status).toBe(409);
    expect(changedRetry.body.error.code).toBe("IDEMPOTENCY_KEY_REUSED");

    const developerReply = await request(app)
      .post(`/api/v1/projects/${projectId}/discussion`)
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .set("Idempotency-Key", `developer-message-${suffix}`)
      .send({ content: "I will include appointment reminders in the reviewed scope." });
    expect(developerReply.status).toBe(201);
    const clientConversation = await request(app)
      .get(`/api/v1/projects/${projectId}/discussion`)
      .set("Cookie", client.cookies);
    expect(clientConversation.status).toBe(200);
    expect(DirectProjectDiscussionResponseSchema.safeParse(clientConversation.body).success).toBe(true);
    expect(clientConversation.body.messages).toHaveLength(2);
    expect(clientConversation.body.messages.map((item: { content: string }) => item.content)).toEqual([
      "Please include appointment reminders.",
      "I will include appointment reminders in the reviewed scope.",
    ]);
    expect(clientConversation.body.messages[1].sender).toMatchObject({ id: developer.user.id, role: "DEVELOPER" });
    expect(new Date(clientConversation.body.messages[0].createdAt).getTime()).toBeLessThanOrEqual(
      new Date(clientConversation.body.messages[1].createdAt).getTime(),
    );
    expect(
      (await request(app).get(`/api/v1/projects/${projectId}/discussion`).set("Cookie", developer.cookies)).body
        .messages,
    ).toHaveLength(2);
    expect(
      (await request(app).get(`/api/v1/projects/${projectId}/discussion`).set("Cookie", searchOnlyDeveloper.cookies))
        .status,
    ).toBe(404);

    await prisma.developerClientConnection.update({
      where: { developerId_clientId: { developerId: developer.user.id, clientId: client.user.id } },
      data: { status: "REVOKED" },
    });
    expect(
      (await request(app).get("/api/v1/client/developer-connections").set("Cookie", client.cookies)).body.connections,
    ).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ developer: expect.objectContaining({ id: developer.user.id }) }),
      ]),
    );
    expect((await request(app).get(`/api/v1/projects/${projectId}`).set("Cookie", developer.cookies)).status).toBe(200);
  });

  it("records a formal scope change and routes accepted revisions through EGRR with client evidence", async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const developer = await register(`scope-dev-${suffix}@test.invalid`, "DEVELOPER");
    const client = await register(`scope-client-${suffix}@test.invalid`, "CLIENT");
    await request(app)
      .patch("/api/v1/developer/workspace/discoverability")
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .send({ discoverable: true });
    const project = await request(app)
      .post("/api/v1/client/projects")
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `scope-project-${suffix}`)
      .send({ name: "Scope change project" });
    const projectId = project.body.project.id as string;
    const connection = await request(app)
      .post(`/api/v1/client/projects/${projectId}/connection-requests`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `scope-connect-${suffix}`)
      .send({ developerId: developer.user.id, consent: true });
    const acceptedConnection = await request(app)
      .post(`/api/v1/developer/connection-requests/${connection.body.request.id}/decision`)
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .set("Idempotency-Key", `scope-connect-accept-${suffix}`)
      .send({ decision: "ACCEPTED" });
    expect(acceptedConnection.status).toBe(200);

    const analysis = await prisma.analysisRun.create({
      data: {
        projectId,
        status: "SUCCEEDED",
        model: "test-fixture",
        requestHash: suffix,
        idempotencyKey: `scope-analysis-${suffix}`,
      },
    });
    const requirement = await prisma.requirement.create({
      data: {
        projectId,
        analysisRunId: analysis.id,
        description: "Booking supports one-time appointments.",
        category: "FUNCTIONAL",
        classification: "CONFIRMED",
      },
    });
    const requestedChange = "Booking must support recurring appointments.";
    const scopeRequest = await request(app)
      .post(`/api/v1/projects/${projectId}/scope-changes`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `scope-request-${suffix}`)
      .send({ requestedChange, affectedRequirementId: requirement.id, explanation: "We need weekly bookings." });
    expect(scopeRequest.status, JSON.stringify(scopeRequest.body)).toBe(201);
    expect(scopeRequest.body.request.status).toBe("PENDING");
    expect(scopeRequest.body.request.impact).toMatchObject({
      sourceMessageId: scopeRequest.body.request.sourceMessageId,
      affectedRequirementIds: [requirement.id],
      summary: expect.any(String),
    });
    const pendingHistory = await request(app)
      .get(`/api/v1/projects/${projectId}/scope-changes`)
      .set("Cookie", developer.cookies);
    expect(pendingHistory.body.requests[0].sourceMessage.content).toBe(requestedChange);
    expect((await prisma.requirement.findUniqueOrThrow({ where: { id: requirement.id } })).version).toBe(1);

    const reviewed = await request(app)
      .post(`/api/v1/projects/${projectId}/scope-changes/${scopeRequest.body.request.id}/review`)
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .send({ decision: "ACCEPTED" });
    expect(reviewed.status).toBe(200);
    const updatedRequirement = await prisma.requirement.findUniqueOrThrow({
      where: { id: requirement.id },
      include: { evidence: true },
    });
    expect(updatedRequirement.description).toBe(requestedChange);
    expect(updatedRequirement.version).toBe(2);
    expect(updatedRequirement.approvalStatus).toBe("PENDING");
    expect(updatedRequirement.evidence).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          sourceMessageId: scopeRequest.body.request.sourceMessageId,
          validationStatus: "VALID",
        }),
      ]),
    );
    const duplicateReview = await request(app)
      .post(`/api/v1/projects/${projectId}/scope-changes/${scopeRequest.body.request.id}/review`)
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .send({ decision: "ACCEPTED" });
    expect(duplicateReview.status).toBe(409);
  });

  it("persists evidence-backed new requirements from an accepted general scope change as review-pending", async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const developer = await register(`scope-proposal-dev-${suffix}@test.invalid`, "DEVELOPER");
    const client = await register(`scope-proposal-client-${suffix}@test.invalid`, "CLIENT");
    await request(app)
      .patch("/api/v1/developer/workspace/discoverability")
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .send({ discoverable: true });
    const project = await request(app)
      .post("/api/v1/client/projects")
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `scope-proposal-project-${suffix}`)
      .send({ name: "Scope proposal project" });
    const projectId = project.body.project.id as string;
    const connect = await request(app)
      .post(`/api/v1/client/projects/${projectId}/connection-requests`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `scope-proposal-connect-${suffix}`)
      .send({ developerId: developer.user.id, consent: true });
    await request(app)
      .post(`/api/v1/developer/connection-requests/${connect.body.request.id}/decision`)
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .set("Idempotency-Key", `scope-proposal-accept-${suffix}`)
      .send({ decision: "ACCEPTED" });

    const snapshot = await prisma.briefSnapshot.create({
      data: {
        projectId,
        version: 1,
        content: { objective: "Original agreed scope" },
        contentHash: `scope-proposal-${suffix}`,
        createdByUserId: developer.user.id,
      },
    });
    await prisma.projectAgreement.create({
      data: {
        projectId,
        snapshotId: snapshot.id,
        status: "APPROVED",
        clientUserId: client.user.id,
        developerUserId: developer.user.id,
      },
    });
    const approvedPlan = await prisma.technicalPlan.create({
      data: {
        projectId,
        inputHash: `scope-proposal-${suffix}`,
        model: "test",
        status: "APPROVED",
        recommendations: {},
      },
    });

    const requestedChange = "Add customer wishlist capability for saving favorite products.";
    const scopeChange = await request(app)
      .post(`/api/v1/projects/${projectId}/scope-changes`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `scope-proposal-request-${suffix}`)
      .send({ requestedChange });
    expect(scopeChange.status, JSON.stringify(scopeChange.body)).toBe(201);
    expect(scopeChange.body.request.impact.proposedRequirements).toEqual([
      expect.objectContaining({
        kind: "NEW",
        description: "Customers can save favorite products to a wishlist.",
        evidence: [expect.objectContaining({ sourceMessageId: scopeChange.body.request.sourceMessageId })],
      }),
    ]);

    const accepted = await request(app)
      .post(`/api/v1/projects/${projectId}/scope-changes/${scopeChange.body.request.id}/review`)
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .send({ decision: "ACCEPTED" });
    expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);
    const saved = await prisma.requirement.findFirstOrThrow({
      where: { projectId, description: "Customers can save favorite products to a wishlist." },
      include: { evidence: true, versions: true },
    });
    expect(saved.classification).toBe("CONFIRMED");
    expect(saved.approvalStatus).toBe("PENDING");
    expect(saved.evidence[0]?.sourceMessageId).toBe(scopeChange.body.request.sourceMessageId);
    expect(saved.evidence[0]?.validationStatus).toBe("VALID");
    expect(saved.versions).toHaveLength(1);
    expect((await prisma.projectAgreement.findFirstOrThrow({ where: { snapshotId: snapshot.id } })).status).toBe(
      "INVALIDATED",
    );
    expect((await prisma.technicalPlan.findUniqueOrThrow({ where: { id: approvedPlan.id } })).status).toBe("PROPOSED");
  });

  it("supports authenticated Developer-to-Client project requests without copying project data", async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const developer = await register(`reverse-dev-${suffix}@test.invalid`, "DEVELOPER", "North Star Studio");
    const client = await register(`reverse-client-${suffix}@test.invalid`, "CLIENT", "Client Example");
    const outsider = await register(`reverse-outsider-${suffix}@test.invalid`, "CLIENT", "Other Client");

    const visibility = await request(app)
      .patch("/api/v1/developer/workspace/discoverability")
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .send({ discoverable: true });
    expect(visibility.status).toBe(200);
    expect(
      (await request(app).get("/api/v1/developer/workspace/discoverability").set("Cookie", developer.cookies)).body
        .workspace.workspaceDiscoverable,
    ).toBe(true);

    const clientProject = await request(app)
      .post("/api/v1/client/projects")
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `reverse-client-project-${suffix}`)
      .send({ name: `Client-owned project ${suffix}` });
    const clientProjectId = clientProject.body.project.id as string;
    const clientInitiated = await request(app)
      .post(`/api/v1/client/projects/${clientProjectId}/connection-requests`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `reverse-bootstrap-${suffix}`)
      .send({ developerId: developer.user.id, consent: true });
    expect(clientInitiated.status).toBe(201);
    const firstAccept = await request(app)
      .post(`/api/v1/developer/connection-requests/${clientInitiated.body.request.id}/decision`)
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .send({ decision: "ACCEPTED" });
    expect(firstAccept.status).toBe(200);

    const developerProject = await request(app)
      .post("/api/v1/projects")
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .set("Idempotency-Key", `reverse-developer-project-${suffix}`)
      .send({ name: `Developer-owned project ${suffix}` });
    const developerProjectId = developerProject.body.project.id as string;
    const reverseRequest = await request(app)
      .post(`/api/v1/developer/projects/${developerProjectId}/client-connection-requests`)
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .set("Idempotency-Key", `reverse-request-${suffix}`)
      .send({ clientId: client.user.id });
    expect(reverseRequest.status).toBe(201);
    expect(reverseRequest.body.request.projectId).toBe(developerProjectId);
    expect(
      (await prisma.projectConnectionRequest.findUniqueOrThrow({ where: { id: reverseRequest.body.request.id } }))
        .consentedAt,
    ).toBeNull();

    const incoming = await request(app).get("/api/v1/client/connection-requests").set("Cookie", client.cookies);
    expect(incoming.body.requests).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: reverseRequest.body.request.id,
          status: "PENDING",
          project: expect.objectContaining({ id: developerProjectId, origin: "DEVELOPER" }),
        }),
      ]),
    );
    const unauthorizedDecision = await request(app)
      .post(`/api/v1/client/connection-requests/${reverseRequest.body.request.id}/decision`)
      .set("Cookie", outsider.cookies)
      .set("X-CSRF-Token", outsider.csrf)
      .send({ decision: "ACCEPTED" });
    expect(unauthorizedDecision.status).toBe(404);

    const accepted = await request(app)
      .post(`/api/v1/client/connection-requests/${reverseRequest.body.request.id}/decision`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .send({ decision: "ACCEPTED" });
    expect(accepted.status).toBe(200);
    expect(
      (await prisma.projectConnectionRequest.findUniqueOrThrow({ where: { id: reverseRequest.body.request.id } }))
        .consentedAt,
    ).toBeInstanceOf(Date);
    const [ownerMembership, clientMembership, clientAccess, developerAccess] = await Promise.all([
      prisma.projectMember.findUniqueOrThrow({
        where: { projectId_userId: { projectId: developerProjectId, userId: developer.user.id } },
      }),
      prisma.projectMember.findUniqueOrThrow({
        where: { projectId_userId: { projectId: developerProjectId, userId: client.user.id } },
      }),
      request(app).get(`/api/v1/projects/${developerProjectId}`).set("Cookie", client.cookies),
      request(app).get(`/api/v1/projects/${developerProjectId}`).set("Cookie", developer.cookies),
    ]);
    expect(ownerMembership.role).toBe("OWNER");
    expect(clientMembership.role).toBe("CLIENT");
    expect(clientAccess.status).toBe(200);
    expect(clientAccess.body.project.id).toBe(developerProjectId);
    expect(developerAccess.status).toBe(200);
    expect(developerAccess.body.project.id).toBe(developerProjectId);
    const clientPortalProjects = await request(app).get("/api/v1/projects?portal=client").set("Cookie", client.cookies);
    expect(clientPortalProjects.body.projects).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: developerProjectId })]),
    );

    const analysis = await prisma.analysisRun.create({
      data: {
        projectId: developerProjectId,
        status: "SUCCEEDED",
        model: "test-fixture",
        requestHash: `reverse-analysis-${suffix}`,
        idempotencyKey: `reverse-analysis-${suffix}`,
      },
    });
    const requirement = await prisma.requirement.create({
      data: {
        projectId: developerProjectId,
        analysisRunId: analysis.id,
        description: "The Client and Developer see the same persisted requirement.",
        category: "FUNCTIONAL",
        classification: "CONFIRMED",
      },
    });
    const [clientView, developerRequirements] = await Promise.all([
      request(app).get(`/api/v1/projects/${developerProjectId}/client-view`).set("Cookie", client.cookies),
      request(app).get(`/api/v1/projects/${developerProjectId}/requirements`).set("Cookie", developer.cookies),
    ]);
    expect(clientView.body.requirements).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: requirement.id })]),
    );
    expect(developerRequirements.body.requirements).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: requirement.id })]),
    );

    const scopeChange = await request(app)
      .post(`/api/v1/projects/${developerProjectId}/scope-changes`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `reverse-scope-${suffix}`)
      .send({
        requestedChange: "The client requests a different booking confirmation step.",
        affectedRequirementId: requirement.id,
      });
    expect(scopeChange.status).toBe(201);
    const developerScopeView = await request(app)
      .get(`/api/v1/projects/${developerProjectId}/scope-changes`)
      .set("Cookie", developer.cookies);
    expect(developerScopeView.body.requests).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: scopeChange.body.request.id })]),
    );

    const declineProject = await request(app)
      .post("/api/v1/projects")
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .set("Idempotency-Key", `reverse-decline-project-${suffix}`)
      .send({ name: `Declined project ${suffix}` });
    const declineRequest = await request(app)
      .post(`/api/v1/developer/projects/${declineProject.body.project.id}/client-connection-requests`)
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .send({ clientId: client.user.id });
    const declined = await request(app)
      .post(`/api/v1/client/connection-requests/${declineRequest.body.request.id}/decision`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .send({ decision: "DECLINED" });
    expect(declined.status).toBe(200);
    expect(declined.body.request.status).toBe("DECLINED");

    const cancelProject = await request(app)
      .post("/api/v1/projects")
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .set("Idempotency-Key", `reverse-cancel-project-${suffix}`)
      .send({ name: `Canceled project ${suffix}` });
    const cancelRequest = await request(app)
      .post(`/api/v1/developer/projects/${cancelProject.body.project.id}/client-connection-requests`)
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .send({ clientId: client.user.id });
    const canceled = await request(app)
      .delete(`/api/v1/developer/outgoing-project-requests/${cancelRequest.body.request.id}`)
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf);
    expect(canceled.status).toBe(200);
    expect(canceled.body.request.status).toBe("CANCELED");

    const message = await request(app)
      .post(`/api/v1/projects/${developerProjectId}/discussion`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `reverse-message-${suffix}`)
      .send({ content: "Please preserve the confirmed original project scope." });
    expect(message.status).toBe(201);
    const sameConversation = await request(app)
      .get(`/api/v1/projects/${developerProjectId}/discussion`)
      .set("Cookie", developer.cookies);
    expect(sameConversation.body.messages).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: message.body.message.id })]),
    );
    expect(
      (await request(app).get(`/api/v1/projects/${developerProjectId}`).set("Cookie", outsider.cookies)).status,
    ).toBe(404);
  });

  it("lets a Developer privately find and request an unconnected registered Client", async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const developer = await register(`unconnected-dev-${suffix}@test.invalid`, "DEVELOPER", "Direct Studio");
    const clientEmail = `unconnected-client-${suffix}@test.invalid`;
    const client = await register(clientEmail, "CLIENT", "Private Client");
    const project = await request(app)
      .post("/api/v1/projects")
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .set("Idempotency-Key", `unconnected-project-${suffix}`)
      .send({ name: `Direct request project ${suffix}` });
    expect(project.status).toBe(201);
    const projectId = project.body.project.id as string;

    const lookup = await request(app)
      .post("/api/v1/developer/clients/lookup")
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .send({ email: clientEmail.toUpperCase() });
    expect(lookup.status).toBe(200);
    expect(lookup.body.client).toEqual({ id: client.user.id, displayName: "Private Client" });
    expect(JSON.stringify(lookup.body)).not.toContain(clientEmail);
    const unmatched = await request(app)
      .post("/api/v1/developer/clients/lookup")
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .send({ email: `missing-${suffix}@test.invalid` });
    expect(unmatched.status).toBe(200);
    expect(unmatched.body).toEqual({ client: null });

    const requestResult = await request(app)
      .post(`/api/v1/developer/projects/${projectId}/client-connection-requests`)
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .set("Idempotency-Key", `unconnected-request-${suffix}`)
      .send({ clientId: lookup.body.client.id });
    expect(requestResult.status).toBe(201);
    expect(
      await prisma.developerClientConnection.findUnique({
        where: { developerId_clientId: { developerId: developer.user.id, clientId: client.user.id } },
      }),
    ).toBeNull();
    expect((await request(app).get(`/api/v1/projects/${projectId}`).set("Cookie", client.cookies)).status).toBe(404);

    const accepted = await request(app)
      .post(`/api/v1/client/connection-requests/${requestResult.body.request.id}/decision`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .send({ decision: "ACCEPTED" });
    expect(accepted.status).toBe(200);
    expect(
      (await request(app).get(`/api/v1/projects/${projectId}`).set("Cookie", client.cookies)).body.project.id,
    ).toBe(projectId);
    expect(
      await prisma.developerClientConnection.findUnique({
        where: { developerId_clientId: { developerId: developer.user.id, clientId: client.user.id } },
      }),
    ).toMatchObject({ status: "ACTIVE" });
  });
});
