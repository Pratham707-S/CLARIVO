import { beforeAll, afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { MockAIProvider } from "../src/integrations/ai/mock.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";
import { createHash, randomUUID } from "node:crypto";

const prisma = createPrismaClient();
const app = createApp({
  prisma,
  aiProvider: new MockAIProvider({
    projectObjective: "A project",
    requirements: [],
    clarificationQuestions: [],
    clientResponsibilities: [],
    scopeAmbiguities: [],
    briefDraft: {
      objective: "A project",
      scope: [],
      deliverables: [],
      nonFunctionalRequirements: [],
      clientResponsibilities: [],
      unresolvedDecisions: [],
    },
  }),
});

function cookies(response: request.Response) {
  return (response.headers["set-cookie"] ?? []).join("; ");
}

function csrf(cookie: string) {
  return cookie.match(/clarivo_csrf=([^;]+)/)?.[1] ?? "";
}

async function register(email: string) {
  const response = await request(app).post("/api/v1/auth/register").send({ email, password: "portal-access-password" });
  expect(response.status).toBe(201);
  const cookie = cookies(response);
  return { cookie, csrf: csrf(cookie) };
}

describe("project portal role isolation", () => {
  beforeAll(async () => {
    assertSafeDestructiveTestDatabase();
    await prisma.$connect();
  });

  afterAll(async () => prisma.$disconnect());

  it("separates developer and client project lists and blocks cross-portal access", async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const developer = await register(`portal-developer-${suffix}@test.invalid`);
    const client = await register(`portal-client-${suffix}@test.invalid`);

    const developerProject = await request(app)
      .post("/api/v1/projects")
      .set("Cookie", developer.cookie)
      .set("X-CSRF-Token", developer.csrf)
      .set("Idempotency-Key", `portal-developer-project-${suffix}`)
      .send({ name: "Developer project" });
    expect(developerProject.status).toBe(201);

    const sharedProject = await request(app)
      .post("/api/v1/projects")
      .set("Cookie", developer.cookie)
      .set("X-CSRF-Token", developer.csrf)
      .set("Idempotency-Key", `portal-shared-project-${suffix}`)
      .send({ name: "Shared client project" });
    expect(sharedProject.status).toBe(201);
    const sharedProjectId = sharedProject.body.project.id as string;

    const member = await request(app)
      .post(`/api/v1/projects/${sharedProjectId}/members`)
      .set("Cookie", developer.cookie)
      .set("X-CSRF-Token", developer.csrf)
      .set("Idempotency-Key", `portal-add-client-${suffix}`)
      .send({ email: `portal-client-${suffix}@test.invalid`, role: "CLIENT" });
    expect(member.status).toBe(201);

    const developerProjects = await request(app)
      .get("/api/v1/projects?portal=developer")
      .set("Cookie", developer.cookie);
    expect(developerProjects.status).toBe(200);
    expect(developerProjects.body.projects.map((project: { id: string }) => project.id)).toEqual(
      expect.arrayContaining([developerProject.body.project.id, sharedProjectId]),
    );

    const clientProjects = await request(app).get("/api/v1/projects?portal=client").set("Cookie", client.cookie);
    expect(clientProjects.status).toBe(200);
    expect(clientProjects.body.projects.map((project: { id: string }) => project.id)).toEqual([sharedProjectId]);

    const clientOnDeveloperPortal = await request(app)
      .get("/api/v1/projects?portal=developer")
      .set("Cookie", client.cookie);
    expect(clientOnDeveloperPortal.status).toBe(403);
    expect(clientOnDeveloperPortal.body.error.code).toBe("DEVELOPER_PORTAL_ROLE_REQUIRED");

    const developerOnClientPortal = await request(app)
      .get("/api/v1/projects?portal=client")
      .set("Cookie", developer.cookie);
    expect(developerOnClientPortal.status).toBe(403);
    expect(developerOnClientPortal.body.error.code).toBe("CLIENT_PORTAL_ROLE_REQUIRED");

    const clientProjectRead = await request(app)
      .get(`/api/v1/projects/${sharedProjectId}`)
      .set("Cookie", client.cookie);
    expect(clientProjectRead.status).toBe(200);
    expect(clientProjectRead.body.project.id).toBe(sharedProjectId);
    expect(
      (await request(app).get(`/api/v1/projects/${sharedProjectId}/overview`).set("Cookie", client.cookie)).status,
    ).toBe(403);
  });

  it("exchanges public intake tokens into short-lived HttpOnly state and rejects tampering or expiry", async () => {
    const suffix = randomUUID();
    const developer = await register(`intake-exchange-${suffix}@test.invalid`);
    const linkResponse = await request(app)
      .post("/api/v1/intake-links")
      .set("Cookie", developer.cookie)
      .set("X-CSRF-Token", developer.csrf)
      .send({ expiresInHours: 1 });
    expect(linkResponse.status).toBe(201);
    const token = linkResponse.body.token as string;
    const exchangeId = randomUUID();
    const exchange = await request(app).post("/api/v1/public/intake/exchange").send({ token, exchangeId });
    expect(exchange.status).toBe(200);
    expect(exchange.headers["cache-control"]).toContain("no-store");
    expect(exchange.headers["referrer-policy"]).toBe("no-referrer");
    expect(exchange.body).not.toHaveProperty("token");
    const cookie = (exchange.headers["set-cookie"] as string[])[0]!;
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Max-Age=900");
    expect(cookie).toContain("Path=/api/v1/public/intake");

    const tampered = await request(app)
      .post("/api/v1/public/intake/exchange")
      .send({ token: `${token}tampered`, exchangeId: randomUUID() });
    expect(tampered.status).toBe(403);

    await prisma.intakeLink.update({
      where: { tokenHash: createHash("sha256").update(token).digest("hex") },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    const expired = await request(app).post("/api/v1/public/intake/exchange").send({ token, exchangeId: randomUUID() });
    expect(expired.status).toBe(403);
  });

  it("claims a public intake session for a registered client while blocking role downgrade and replay hijacking", async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const developer = await register(`claim-developer-${suffix}@test.invalid`);
    const client = await register(`claim-client-${suffix}@test.invalid`);
    const attacker = await register(`claim-attacker-${suffix}@test.invalid`);

    const projectRes = await request(app)
      .post("/api/v1/projects")
      .set("Cookie", developer.cookie)
      .set("X-CSRF-Token", developer.csrf)
      .set("Idempotency-Key", `claim-project-create-${suffix}`)
      .send({ name: "Claimable Intake Project" });
    expect(projectRes.status).toBe(201);
    const projectId = projectRes.body.project.id as string;

    const linkRes = await request(app)
      .post(`/api/v1/projects/${projectId}/intake-links`)
      .set("Cookie", developer.cookie)
      .set("X-CSRF-Token", developer.csrf)
      .send({ expiresInHours: 24 });
    expect(linkRes.status).toBe(201);
    const token = linkRes.body.token as string;

    const exchangeId = randomUUID();
    const exchange = await request(app).post("/api/v1/public/intake/exchange").send({ token, exchangeId });
    expect(exchange.status).toBe(200);
    const exchangeCookie = (exchange.headers["set-cookie"] as string[])[0]!.split(";")[0]!;
    const startRes = await request(app)
      .post("/api/v1/public/intake/start")
      .set("Cookie", exchangeCookie)
      .set("X-Clarivo-Intake-Link-Exchange", exchangeId)
      .set("Idempotency-Key", `claim-intake-start-${suffix}`)
      .send({
        exchangeId,
        projectName: "Claimable Intake Project",
        content: "We need an online store for custom furniture with delivery tracking.",
      });
    expect(startRes.status).toBe(201);
    const sessionId = startRes.body.response.session.id as string;
    const sessionToken = startRes.body.sessionToken as string;
    expect(sessionId).toBeTruthy();
    expect(sessionToken).toBeTruthy();

    // Owner/developer cannot downgrade themselves to CLIENT by claiming their own link
    const ownerClaim = await request(app)
      .post(`/api/v1/public/intake/sessions/${sessionId}/claim`)
      .set("Cookie", developer.cookie)
      .set("X-CSRF-Token", developer.csrf)
      .set("x-clarivo-intake-session", sessionToken);
    expect(ownerClaim.status).toBe(409);

    // Client claims the session -> gets CLIENT membership
    const clientClaim = await request(app)
      .post(`/api/v1/public/intake/sessions/${sessionId}/claim`)
      .set("Cookie", client.cookie)
      .set("X-CSRF-Token", client.csrf)
      .set("x-clarivo-intake-session", sessionToken);
    expect(clientClaim.status).toBe(200);
    expect(clientClaim.body.claimed).toBe(true);
    expect(clientClaim.body.projectId).toBe(projectId);
    expect(clientClaim.body.interviewSessionId).toBe(sessionId);

    // Re-claiming by the same client is idempotent
    const clientReclaim = await request(app)
      .post(`/api/v1/public/intake/sessions/${sessionId}/claim`)
      .set("Cookie", client.cookie)
      .set("X-CSRF-Token", client.csrf)
      .set("x-clarivo-intake-session", sessionToken);
    expect(clientReclaim.status).toBe(200);

    // Another user cannot hijack an already-claimed session
    const attackerClaim = await request(app)
      .post(`/api/v1/public/intake/sessions/${sessionId}/claim`)
      .set("Cookie", attacker.cookie)
      .set("X-CSRF-Token", attacker.csrf)
      .set("x-clarivo-intake-session", sessionToken);
    expect(attackerClaim.status).toBe(409);

    // Client now sees the claimed project in the client portal
    const clientProjects = await request(app).get("/api/v1/projects?portal=client").set("Cookie", client.cookie);
    expect(clientProjects.status).toBe(200);
    expect(clientProjects.body.projects.map((p: { id: string }) => p.id)).toContain(projectId);
  }, 30000);
});
