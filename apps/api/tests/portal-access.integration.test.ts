import { beforeAll, afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";

const prisma = createPrismaClient();
const app = createApp({ prisma });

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
    await prisma.idempotencyRecord.deleteMany();
    await prisma.projectMember.deleteMany();
    await prisma.project.deleteMany();
    await prisma.session.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => prisma.$disconnect());

  it("separates developer and client project lists and blocks cross-portal access", async () => {
    const developer = await register("portal-developer@test.invalid");
    const client = await register("portal-client@test.invalid");

    const developerProject = await request(app)
      .post("/api/v1/projects")
      .set("Cookie", developer.cookie)
      .set("X-CSRF-Token", developer.csrf)
      .set("Idempotency-Key", "portal-developer-project")
      .send({ name: "Developer project" });
    expect(developerProject.status).toBe(201);

    const sharedProject = await request(app)
      .post("/api/v1/projects")
      .set("Cookie", developer.cookie)
      .set("X-CSRF-Token", developer.csrf)
      .set("Idempotency-Key", "portal-shared-project")
      .send({ name: "Shared client project" });
    expect(sharedProject.status).toBe(201);
    const sharedProjectId = sharedProject.body.project.id as string;

    const member = await request(app)
      .post(`/api/v1/projects/${sharedProjectId}/members`)
      .set("Cookie", developer.cookie)
      .set("X-CSRF-Token", developer.csrf)
      .set("Idempotency-Key", "portal-add-client")
      .send({ email: "portal-client@test.invalid", role: "CLIENT" });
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

    expect((await request(app).get(`/api/v1/projects/${sharedProjectId}`).set("Cookie", client.cookie)).status).toBe(
      403,
    );
    expect(
      (await request(app).get(`/api/v1/projects/${sharedProjectId}/overview`).set("Cookie", client.cookie)).status,
    ).toBe(403);
  });
});
