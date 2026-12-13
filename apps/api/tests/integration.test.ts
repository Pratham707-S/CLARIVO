import "dotenv/config";
import request, { type Agent } from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";

assertSafeDestructiveTestDatabase();

const prisma = createPrismaClient();
const app = createApp({ prisma });

type TestUser = { agent: Agent; id: string; email: string; csrf: string };

async function register(email: string): Promise<TestUser> {
  const agent = request.agent(app);
  const response = await agent.post("/api/v1/auth/register").send({ email, password: "correct horse battery staple" });
  expect(response.status).toBe(201);
  return { agent, id: response.body.user.id, email, csrf: csrfFrom(response.headers["set-cookie"]) };
}

function csrfFrom(cookies: string[] | undefined): string {
  const cookie = cookies?.find((value) => value.startsWith("clarivo_csrf="));
  const token = cookie?.split(";")[0]?.slice("clarivo_csrf=".length);
  if (!token) throw new Error("CSRF cookie was not set");
  return decodeURIComponent(token);
}

function csrf(agent: Agent, token: string) {
  return agent.set("x-csrf-token", token);
}

beforeAll(async () => {
  await prisma.$connect();
  await prisma.idempotencyRecord.deleteMany();
  await prisma.projectBlocker.deleteMany();
  await prisma.requirementDependency.deleteMany();
  await prisma.requirementConflict.deleteMany();
  await prisma.requirementVersion.deleteMany();
  await prisma.requirementEvidence.deleteMany();
  await prisma.executionTaskDependency.deleteMany();
  await prisma.executionMilestoneRequirement.deleteMany();
  await prisma.executionTaskRequirement.deleteMany();
  await prisma.executionPlanRequirement.deleteMany();
  await prisma.requirement.deleteMany();
  await prisma.clarification.deleteMany();
  await prisma.briefDraft.deleteMany();
  await prisma.analysisRun.deleteMany();
  await prisma.auditEvent.deleteMany();
  await prisma.interviewResponse.deleteMany();
  await prisma.interviewTurn.deleteMany();
  await prisma.interviewQuestion.deleteMany();
  await prisma.interviewSession.deleteMany();
  await prisma.sourceMessage.deleteMany();
  await prisma.projectMember.deleteMany();
  await prisma.session.deleteMany();
  await prisma.project.deleteMany();
  await prisma.user.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("authentication and project management", () => {
  it("registers, logs in, reads the current user, and rejects duplicate registration", async () => {
    const email = `owner-${Date.now()}@example.com`;
    const owner = await register(email);
    expect((await owner.agent.get("/api/v1/auth/me")).body.user.email).toBe(email);

    const duplicate = await request(app)
      .post("/api/v1/auth/register")
      .send({ email, password: "correct horse battery staple" });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("EMAIL_ALREADY_REGISTERED");

    const loginAgent = request.agent(app);
    const login = await loginAgent.post("/api/v1/auth/login").send({ email, password: "correct horse battery staple" });
    expect(login.status).toBe(200);
    const loginCsrf = csrfFrom(login.headers["set-cookie"]);
    expect((await loginAgent.get("/api/v1/auth/me")).body.user.id).toBe(owner.id);
    expect((await csrf(loginAgent, loginCsrf).post("/api/v1/auth/logout")).status).toBe(204);
    expect((await loginAgent.get("/api/v1/auth/me")).status).toBe(401);
  });

  it("enforces CSRF, project isolation, RBAC, immutable messages, and idempotency", async () => {
    const owner = await register(`project-owner-${Date.now()}@example.com`);
    const collaborator = await register(`collaborator-${Date.now()}@example.com`);
    const outsider = await register(`outsider-${Date.now()}@example.com`);

    const missingCsrf = await owner.agent
      .post("/api/v1/projects")
      .set("idempotency-key", "missing-csrf")
      .send({ name: "Blocked" });
    expect(missingCsrf.status).toBe(403);

    const create = await csrf(owner.agent, owner.csrf)
      .post("/api/v1/projects")
      .set("idempotency-key", "project-create-1")
      .send({ name: "Website redesign" });
    expect(create.status).toBe(201);
    const projectId = create.body.project.id as string;

    const duplicate = await csrf(owner.agent, owner.csrf)
      .post("/api/v1/projects")
      .set("idempotency-key", "project-create-1")
      .send({ name: "Different name ignored" });
    expect(duplicate.status).toBe(201);
    expect(duplicate.body.project.id).toBe(projectId);

    const addMember = await csrf(owner.agent, owner.csrf)
      .post(`/api/v1/projects/${projectId}/members`)
      .set("idempotency-key", "member-add-1")
      .send({ email: collaborator.email, role: "COLLABORATOR" });
    expect(addMember.status).toBe(201);

    const memberProject = await collaborator.agent.get(`/api/v1/projects/${projectId}`);
    expect(memberProject.status).toBe(200);
    expect(memberProject.body.project.members).toHaveLength(2);

    const message = await csrf(collaborator.agent, collaborator.csrf)
      .post(`/api/v1/projects/${projectId}/messages`)
      .set("idempotency-key", "message-1")
      .send({ content: "The client needs a responsive website.", channel: "website" });
    expect(message.status).toBe(201);
    const duplicateMessage = await csrf(collaborator.agent, collaborator.csrf)
      .post(`/api/v1/projects/${projectId}/messages`)
      .set("idempotency-key", "message-1")
      .send({ content: "This duplicate must not be stored.", channel: "website" });
    expect(duplicateMessage.status).toBe(201);
    expect(duplicateMessage.body.message.id).toBe(message.body.message.id);

    const outsiderRead = await outsider.agent.get(`/api/v1/projects/${projectId}`);
    expect(outsiderRead.status).toBe(404);
    const collaboratorCannotInvite = await csrf(collaborator.agent, collaborator.csrf)
      .post(`/api/v1/projects/${projectId}/members`)
      .set("idempotency-key", "member-add-forbidden")
      .send({ email: outsider.email, role: "CLIENT" });
    expect(collaboratorCannotInvite.status).toBe(403);
  });

  it("rejects expired sessions", async () => {
    const user = await register(`expired-${Date.now()}@example.com`);
    await prisma.session.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const response = await user.agent.get("/api/v1/auth/me");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });
});
