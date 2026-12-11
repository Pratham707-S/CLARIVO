import { beforeAll, afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { MockAIProvider } from "../src/integrations/ai/mock.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";

const prisma = createPrismaClient();
const app = createApp({
  prisma,
  aiProvider: new MockAIProvider({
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
  }),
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
    const searchableWithoutProject = await request(app)
      .get(`/api/v1/client/developers/search?query=${encodeURIComponent(`Searchable Studio ${suffix}`)}`)
      .set("Cookie", client.cookies);
    expect(searchableWithoutProject.body.developers[0].id).toBe(searchOnlyDeveloper.user.id);
    expect(searchableWithoutProject.body.developers[0]).not.toHaveProperty("email");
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
    const developerProjectsAfter = await request(app)
      .get("/api/v1/projects?portal=developer")
      .set("Cookie", developer.cookies);
    expect(developerProjectsAfter.body.projects).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: projectId })]),
    );
    const clientProjects = await request(app).get("/api/v1/projects?portal=client").set("Cookie", client.cookies);
    expect(clientProjects.body.projects).toEqual(expect.arrayContaining([expect.objectContaining({ id: projectId })]));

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

    const message = await request(app)
      .post(`/api/v1/projects/${projectId}/discussion`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `message-${suffix}`)
      .send({ content: "Please include appointment reminders." });
    expect(message.status).toBe(201);
    const duplicate = await request(app)
      .post(`/api/v1/projects/${projectId}/discussion`)
      .set("Cookie", client.cookies)
      .set("X-CSRF-Token", client.csrf)
      .set("Idempotency-Key", `message-${suffix}`)
      .send({ content: "Please include appointment reminders." });
    expect(duplicate.status).toBe(201);
    expect(
      (await request(app).get(`/api/v1/projects/${projectId}/discussion`).set("Cookie", developer.cookies)).body
        .messages,
    ).toHaveLength(1);
  });
});
