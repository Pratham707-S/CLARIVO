import { describe, expect, it, beforeAll, afterAll } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";

const prisma = createPrismaClient();
const app = createApp({ prisma });

function cookieHeader(response: request.Response) {
  return (response.headers["set-cookie"] ?? []).join("; ");
}

function csrf(cookie: string) {
  return cookie.match(/clarivo_csrf=([^;]+)/)?.[1] ?? "";
}

async function register(email: string, role?: "DEVELOPER" | "CLIENT") {
  const response = await request(app)
    .post("/api/v1/auth/register")
    .send({ email, password: "connection-test-password", ...(role ? { role } : {}) });
  expect(response.status).toBe(201);
  const cookies = cookieHeader(response);
  return { cookies, csrf: csrf(cookies) };
}

describe("persistent developer-client connections", () => {
  beforeAll(async () => {
    assertSafeDestructiveTestDatabase();
    await prisma.$connect();
    await prisma.developerConnectionInvite.deleteMany();
    await prisma.developerClientConnection.deleteMany();
    await prisma.idempotencyRecord.deleteMany();
    await prisma.requirementConflict.deleteMany();
    await prisma.requirementEvidence.deleteMany();
    await prisma.interviewResponse.deleteMany();
    await prisma.interviewTurn.deleteMany();
    await prisma.projectMember.deleteMany();
    await prisma.executionTaskDependency.deleteMany();
    await prisma.executionMilestoneRequirement.deleteMany();
    await prisma.executionTaskRequirement.deleteMany();
    await prisma.executionPlanRequirement.deleteMany();
    await prisma.project.deleteMany();
    await prisma.session.deleteMany();
    await prisma.user.deleteMany();
  });

  afterAll(async () => prisma.$disconnect());

  it("connects an existing client project without replacing ownership or granting client project creation", async () => {
    const developer = await register("developer@connection.test");
    const developerProject = await request(app)
      .post("/api/v1/projects")
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .set("Idempotency-Key", "developer-project")
      .send({ name: "Developer workspace" });
    expect(developerProject.status).toBe(201);

    const linkResponse = await request(app)
      .post("/api/v1/developer/connections/link")
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .send();
    expect(linkResponse.status).toBe(201);
    const token = new URL(`http://localhost${linkResponse.body.url}`).searchParams.get("token");
    expect(token).toBeTruthy();

    await register("client@connection.test", "CLIENT");
    const clientProject = await prisma.project.create({
      data: {
        name: "Restaurant project",
        members: {
          create: [
            {
              userId: (await prisma.user.findUniqueOrThrow({ where: { email: "client@connection.test" } })).id,
              role: "OWNER",
            },
          ],
        },
      },
    });
    const existingProjectId = clientProject.id;

    const accepted = await request(app)
      .post(`/api/v1/developer/connections/${encodeURIComponent(token!)}/accept`)
      .send({
        email: "client@connection.test",
        password: "connection-test-password",
        projectId: existingProjectId,
        consentToShareProject: true,
      });
    expect(accepted.status).toBe(201);

    const existingMemberships = await prisma.projectMember.findMany({ where: { projectId: existingProjectId } });
    expect(existingMemberships).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ userId: accepted.body.user.id, role: "OWNER" }),
        expect.objectContaining({ userId: accepted.body.developer.id, role: "COLLABORATOR" }),
      ]),
    );

    const clientProjectAttempt = await request(app)
      .post("/api/v1/projects")
      .set("Cookie", cookieHeader(accepted))
      .set("X-CSRF-Token", csrf(cookieHeader(accepted)))
      .set("Idempotency-Key", "future-client-project")
      .send({ name: "Future connected project" });
    expect(clientProjectAttempt.status).toBe(403);
    expect(clientProjectAttempt.body.error.code).toBe("DEVELOPER_PORTAL_ROLE_REQUIRED");

    const futureProject = await request(app)
      .post("/api/v1/projects")
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .set("Idempotency-Key", "future-developer-project")
      .send({ name: "Future connected project" });
    expect(futureProject.status).toBe(201);
    const futureMemberships = await prisma.projectMember.findMany({
      where: { projectId: futureProject.body.project.id },
    });
    expect(futureMemberships).toEqual([expect.objectContaining({ userId: accepted.body.developer.id, role: "OWNER" })]);

    const developerProjects = await request(app).get("/api/v1/projects").set("Cookie", developer.cookies);
    expect(developerProjects.body.projects.map((project: { id: string }) => project.id)).toContain(
      futureProject.body.project.id,
    );

    const duplicate = await request(app)
      .post(`/api/v1/developer/connections/${encodeURIComponent(token!)}/accept`)
      .send({ email: "client@connection.test", password: "connection-test-password" });
    expect(duplicate.status).toBe(201);
    expect(
      await prisma.developerClientConnection.count({
        where: { developerId: accepted.body.developer.id, clientId: accepted.body.user.id },
      }),
    ).toBe(1);

    const revoked = await request(app)
      .post("/api/v1/developer/connections/link/revoke")
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .send();
    expect(revoked.status).toBe(204);
    const inspectRevoked = await request(app).get(`/api/v1/developer/connections/${encodeURIComponent(token!)}`);
    expect(inspectRevoked.status).toBe(410);
  });

  it("creates a Client account and durable relationship when a new client accepts a reusable link", async () => {
    const developer = await register("new-client-link-developer@connection.test");
    const project = await request(app)
      .post("/api/v1/projects")
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .set("Idempotency-Key", "new-link-project")
      .send({ name: "Workspace for client onboarding" });
    expect(project.status).toBe(201);
    const link = await request(app)
      .post("/api/v1/developer/connections/link")
      .set("Cookie", developer.cookies)
      .set("X-CSRF-Token", developer.csrf)
      .send();
    expect(link.status).toBe(201);
    const token = new URL(`http://localhost${link.body.url}`).searchParams.get("token");
    const accepted = await request(app)
      .post(`/api/v1/developer/connections/${encodeURIComponent(token!)}/accept`)
      .send({ email: "brand-new-client@connection.test", password: "connection-test-password" });
    expect(accepted.status).toBe(201);
    expect((await prisma.user.findUniqueOrThrow({ where: { email: "brand-new-client@connection.test" } })).role).toBe(
      "CLIENT",
    );
    expect(
      await prisma.developerClientConnection.count({
        where: { developerId: accepted.body.developer.id, clientId: accepted.body.user.id, status: "ACTIVE" },
      }),
    ).toBe(1);
    expect(
      (await prisma.projectMember.findMany({ where: { projectId: project.body.project.id } })).map(
        (member) => member.role,
      ),
    ).toEqual(["OWNER"]);
  });

  it("does not expose a connected project to an unrelated developer", async () => {
    const unrelated = await register("unrelated@connection.test");
    const project = await prisma.project.findFirstOrThrow({ where: { name: "Future connected project" } });
    const response = await request(app).get(`/api/v1/projects/${project.id}`).set("Cookie", unrelated.cookies);
    expect(response.status).toBe(404);
  });
});
