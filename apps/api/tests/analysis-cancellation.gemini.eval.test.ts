import "dotenv/config";
import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadEnv } from "../src/config/env.js";
import { runProjectAnalysis } from "../src/application/analysis.js";
import { evaluateReadiness } from "../src/application/readiness.js";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { GeminiProvider } from "../src/integrations/ai/gemini.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";

assertSafeDestructiveTestDatabase();
const prisma = createPrismaClient();
const env = loadEnv();
const provider = new GeminiProvider(env);

async function createApprovedPolicyFixture(suffix: string) {
  const user = await prisma.user.create({
    data: { email: `bug01-gemini-${suffix}@example.com`, passwordHash: "test-only" },
  });
  const project = await prisma.project.create({
    data: {
      name: `Cancellation policy ${suffix}`,
      members: { create: { userId: user.id, role: "OWNER" } },
    },
  });
  const source = await prisma.sourceMessage.create({
    data: { projectId: project.id, channel: "website", content: "Free cancellation anytime." },
  });
  const run = await prisma.analysisRun.create({
    data: {
      projectId: project.id,
      status: "SUCCEEDED",
      model: "fixture-baseline",
      requestHash: `bug01-baseline-${suffix}`,
      idempotencyKey: `bug01-baseline-${suffix}`,
      completedAt: new Date(),
    },
  });
  const requirement = await prisma.requirement.create({
    data: {
      projectId: project.id,
      analysisRunId: run.id,
      description: "Free cancellation anytime.",
      category: "FUNCTIONAL",
      classification: "CONFIRMED",
      approvalStatus: "APPROVED",
      validationStatus: "VALID",
      clarificationStatus: "DISMISSED",
      unresolvedDecisions: [],
    },
  });
  await prisma.requirementEvidence.create({
    data: {
      requirementId: requirement.id,
      sourceMessageId: source.id,
      quotation: source.content,
      startOffset: 0,
      endOffset: Array.from(source.content).length,
      version: 1,
      validationStatus: "VALID",
      semanticSupport: true,
      sourceContentHash: createHash("sha256").update(source.content).digest("hex"),
    },
  });
  await prisma.requirementVersion.create({
    data: {
      requirementId: requirement.id,
      version: 1,
      description: requirement.description,
      classification: "CONFIRMED",
      validationStatus: "VALID",
      approvalStatus: "APPROVED",
      decision: "APPROVED",
      snapshot: { description: requirement.description, classification: "CONFIRMED" },
    },
  });
  return { user, project, source, requirement };
}

describe("BUG-01 bounded live Gemini cancellation policy evaluation", () => {
  beforeAll(async () => prisma.$connect());
  afterAll(async () => prisma.$disconnect());

  it.skipIf(!env.GEMINI_API_KEY)(
    "persists the exact client correction as a pending revision with approved history",
    async () => {
      const suffix = `${Date.now()}-revision`;
      const fixture = await createApprovedPolicyFixture(suffix);
      try {
        const change = await prisma.sourceMessage.create({
          data: {
            projectId: fixture.project.id,
            channel: "website",
            content: "Actually charge a 50% cancellation fee if cancelled within 12 hours.",
          },
        });
        await runProjectAnalysis(
          { prisma, provider, model: env.GEMINI_MODEL },
          { projectId: fixture.project.id, idempotencyKey: `bug01-live-revision-${suffix}` },
        );

        const current = await prisma.requirement.findUniqueOrThrow({ where: { id: fixture.requirement.id } });
        const versions = await prisma.requirementVersion.findMany({
          where: { requirementId: current.id },
          orderBy: { version: "asc" },
        });
        const evidence = await prisma.requirementEvidence.findMany({
          where: { requirementId: current.id },
          orderBy: { version: "asc" },
        });
        const conflicts = await prisma.requirementConflict.findMany({ where: { projectId: fixture.project.id } });
        const clarifications = await prisma.clarification.findMany({
          where: { projectId: fixture.project.id, status: "OPEN" },
        });
        const readiness = await evaluateReadiness(prisma, { projectId: fixture.project.id, actorId: fixture.user.id });

        expect(current).toMatchObject({ version: 2, classification: "CONFIRMED", approvalStatus: "PENDING" });
        expect(current.description).toMatch(/50%.*12 hours/i);
        expect(
          versions.map(({ version, approvalStatus, decision }) => ({ version, approvalStatus, decision })),
        ).toEqual([
          { version: 1, approvalStatus: "APPROVED", decision: "APPROVED" },
          { version: 2, approvalStatus: "PENDING", decision: "PENDING" },
        ]);
        expect(evidence.map((item) => item.sourceMessageId)).toEqual([fixture.source.id, change.id]);
        expect(conflicts).toHaveLength(0);
        expect(clarifications).toHaveLength(0);
        expect(readiness.status).toBe("BLOCKED");
        expect(readiness.checks.find((check) => check.code === `REQUIREMENT_${current.id}`)?.passed).toBe(false);
        expect(readiness.checks.find((check) => check.code === "CONTRADICTIONS_RESOLVED")?.passed).toBe(true);
      } finally {
        await prisma.requirementEvidence.deleteMany({ where: { requirement: { projectId: fixture.project.id } } });
        await prisma.project.delete({ where: { id: fixture.project.id } });
        await prisma.user.delete({ where: { id: fixture.user.id } });
      }
    },
    120_000,
  );

  it.skipIf(!env.GEMINI_API_KEY)(
    "keeps an unmarked conflicting statement unresolved with a blocking clarification",
    async () => {
      const suffix = `${Date.now()}-conflict`;
      const fixture = await createApprovedPolicyFixture(suffix);
      try {
        const change = await prisma.sourceMessage.create({
          data: {
            projectId: fixture.project.id,
            channel: "website",
            content: "Cancellations should be free, but charge a 50% fee when cancelled within 12 hours.",
          },
        });
        await runProjectAnalysis(
          { prisma, provider, model: env.GEMINI_MODEL },
          { projectId: fixture.project.id, idempotencyKey: `bug01-live-conflict-${suffix}` },
        );

        const conflicts = await prisma.requirementConflict.findMany({
          where: { projectId: fixture.project.id, status: "OPEN" },
        });
        const clarifications = await prisma.clarification.findMany({
          where: { projectId: fixture.project.id, status: "OPEN" },
        });
        const current = await prisma.requirement.findUniqueOrThrow({ where: { id: fixture.requirement.id } });
        const readiness = await evaluateReadiness(prisma, { projectId: fixture.project.id, actorId: fixture.user.id });
        const run = await prisma.analysisRun.findFirstOrThrow({
          where: { projectId: fixture.project.id, status: "SUCCEEDED" },
          orderBy: { createdAt: "desc" },
        });

        expect((run.intelligence as { contradictions: Array<{ kind: string }> }).contradictions[0]?.kind).toBe(
          "CONTRADICTION",
        );
        expect(conflicts).toHaveLength(1);
        expect([conflicts[0]!.firstMessageId, conflicts[0]!.secondMessageId]).toEqual(
          expect.arrayContaining([fixture.source.id, change.id]),
        );
        expect(clarifications).toHaveLength(1);
        expect(clarifications[0]!.priority).toBe("HIGH");
        expect(clarifications[0]!.question).toMatch(/free cancellation|50% fee/i);
        expect(clarifications[0]!.question).toContain("?");
        expect(current.classification).toBe("UNCLEAR");
        expect(current.approvalStatus).toBe("PENDING");
        expect(readiness.status).toBe("BLOCKED");
        expect(readiness.checks.find((check) => check.code === "CONTRADICTIONS_RESOLVED")?.passed).toBe(false);
        expect(readiness.checks.find((check) => check.code === "CRITICAL_CLARIFICATIONS")?.passed).toBe(false);
      } finally {
        await prisma.requirementEvidence.deleteMany({ where: { requirement: { projectId: fixture.project.id } } });
        await prisma.project.delete({ where: { id: fixture.project.id } });
        await prisma.user.delete({ where: { id: fixture.user.id } });
      }
    },
    120_000,
  );
});
