import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { evaluateReadiness } from "../src/application/readiness.js";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";

const prisma = createPrismaClient();

describe("dependency-analysis readiness evidence", () => {
  beforeAll(async () => {
    assertSafeDestructiveTestDatabase();
    await prisma.$connect();
  });
  afterAll(async () => prisma.$disconnect());

  it("does not report dependency analysis complete until the latest source is covered", async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const user = await prisma.user.create({
      data: { email: `dependency-readiness-${suffix}@test.invalid`, passwordHash: "test" },
    });
    const project = await prisma.project.create({
      data: { name: "Dependency readiness", members: { create: { userId: user.id, role: "OWNER" } } },
    });
    await prisma.sourceMessage.create({ data: { projectId: project.id, content: "Build an online booking website." } });
    const check = async () =>
      (await evaluateReadiness(prisma, { projectId: project.id, actorId: user.id })).checks.find(
        (item) => item.code === "VALIDATED_DEPENDENCIES",
      )!;
    expect(await check()).toMatchObject({ passed: false, blocking: false });
    await prisma.analysisRun.create({
      data: {
        projectId: project.id,
        model: "focused-test",
        requestHash: "evidence-hash",
        idempotencyKey: `analysis-${suffix}`,
        status: "SUCCEEDED",
        completedAt: new Date(),
        intelligence: { contradictions: [], dependencies: [], scopeImpacts: [], facts: [] },
      },
    });
    expect(await check()).toMatchObject({ passed: true, blocking: false });
    await prisma.sourceMessage.create({
      data: {
        projectId: project.id,
        content: "Also allow customers to reschedule.",
        createdAt: new Date(Date.now() + 2000),
      },
    });
    expect(await check()).toMatchObject({ passed: false, blocking: false });
  });
});
