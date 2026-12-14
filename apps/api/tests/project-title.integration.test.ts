import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { AIProvider } from "../src/integrations/ai/provider.js";
import { createApp } from "../src/app.js";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";

const prisma = createPrismaClient();
let titleCalls = 0;
const provider = {
  projectTitle: async () => {
    titleCalls += 1;
    return "Tuition Website";
  },
} as AIProvider;
const app = createApp({ prisma, aiProvider: provider });

describe("project-title creation contract", () => {
  beforeAll(async () => {
    assertSafeDestructiveTestDatabase();
    await prisma.$connect();
  });
  afterAll(async () => prisma.$disconnect());

  it("uses generated titles once per idempotent request and keeps manual titles unchanged", async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const auth = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: `title-${suffix}@test.invalid`,
        password: "project-title-test-password",
        role: "CLIENT",
      });
    const cookies = (auth.headers["set-cookie"] as string[]).map((cookie) => cookie.split(";")[0]).join("; ");
    const csrf = (auth.headers["set-cookie"] as string[])
      .find((cookie) => cookie.startsWith("clarivo_client_csrf="))!
      .split(";")[0]!
      .split("=")[1]!;
    const key = `title-auto-${suffix}`;
    const create = () =>
      request(app)
        .post("/api/v1/client/projects")
        .set("Cookie", cookies)
        .set("X-Clarivo-Portal", "client")
        .set("X-CSRF-Token", csrf)
        .set("Idempotency-Key", key)
        .send({ name: "First words from idea", initialIdea: "I need a tuition website", titleMode: "AUTO" });
    const first = await create();
    expect(first.status).toBe(201);
    expect(first.body.project.name).toBe("Tuition Website");
    const callsAfterCreate = titleCalls;
    const retry = await create();
    expect(retry.body.project.id).toBe(first.body.project.id);
    expect(titleCalls).toBe(callsAfterCreate);
    const manual = await request(app)
      .post("/api/v1/client/projects")
      .set("Cookie", cookies)
      .set("X-Clarivo-Portal", "client")
      .set("X-CSRF-Token", csrf)
      .set("Idempotency-Key", `title-manual-${suffix}`)
      .send({ name: "My Exact Project Name", initialIdea: "I need a tuition website", titleMode: "MANUAL" });
    expect(manual.body.project.name).toBe("My Exact Project Name");
  });
});
