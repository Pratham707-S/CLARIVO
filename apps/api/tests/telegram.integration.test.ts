import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";
import {
  createTelegramLinkToken,
  processTelegramUpdate,
  recoverTelegramUpdates,
  revokeTelegramConnection,
  TelegramPollingRunner,
  type TelegramPollingClient,
  type TelegramBotClient,
} from "../src/integrations/telegram.js";
import {
  claimPublicIntakeSession,
  createIntakeLink,
  createPublicIntakeTelegramLinkFromSession,
  createPublicIntakeTelegramLinkFromToken,
} from "../src/application/intake.js";
import { MockAIProvider } from "../src/integrations/ai/mock.js";

const prisma = createPrismaClient();
assertSafeDestructiveTestDatabase();

class FakeTelegramBot implements TelegramBotClient {
  messages: Array<{ chatId: string; text: string }> = [];
  async sendMessage(chatId: string, text: string) {
    this.messages.push({ chatId, text });
  }
}

class FakePollingClient implements TelegramPollingClient {
  calls = 0;
  async sendMessage() {}
  async getUpdates() {
    this.calls += 1;
    return this.calls === 1 ? [{ update_id: 9901 }] : [];
  }
}

describe("Telegram interview integration", () => {
  beforeAll(async () => {
    await prisma.$connect();
    await prisma.idempotencyRecord.deleteMany();
    await prisma.telegramDelivery.deleteMany();
    await prisma.telegramUpdate.deleteMany();
    await prisma.telegramConnection.deleteMany();
    await prisma.telegramLinkToken.deleteMany();
    await prisma.requirementEvidence.deleteMany();
    await prisma.projectBlocker.deleteMany();
    await prisma.requirementDependency.deleteMany();
    await prisma.requirementConflict.deleteMany();
    await prisma.requirementVersion.deleteMany();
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
    await prisma.project.deleteMany();
    await prisma.session.deleteMany();
    await prisma.user.deleteMany();
  });

  it("polls each update once and stops cleanly", async () => {
    const client = new FakePollingClient();
    const processed: number[] = [];
    const runner = new TelegramPollingRunner(
      client,
      async (update) => {
        processed.push(update.update_id);
        runner.stop();
      },
      1,
      100,
      { info: () => undefined, warn: () => undefined },
    );
    await runner.start();
    expect(processed).toEqual([9901]);
    expect(client.calls).toBe(1);
  });

  it("recovers a stale accepted update after a simulated restart and stops at the retry limit", async () => {
    const provider = new MockAIProvider({
      projectObjective: "Recovery test",
      requirements: [],
      clarificationQuestions: [],
      clientResponsibilities: [],
      scopeAmbiguities: [],
      briefDraft: {
        objective: "Recovery test",
        scope: [],
        deliverables: [],
        nonFunctionalRequirements: [],
        clientResponsibilities: [],
        unresolvedDecisions: [],
      },
    });
    const bot = new FakeTelegramBot();
    await prisma.telegramUpdate.create({
      data: {
        updateId: 9903,
        payload: { update_id: 9903, message: { message_id: 3, text: "/start", chat: { id: 9904 } } },
        status: "PROCESSING",
        attempts: 1,
        receivedAt: new Date(Date.now() - 120_000),
      },
    });
    const recovered = await recoverTelegramUpdates(prisma, bot, provider, "test-model", {
      warn: () => undefined,
      info: () => undefined,
    });
    expect(recovered).toBe(1);
    expect(await prisma.telegramUpdate.findUnique({ where: { updateId: 9903 } })).toMatchObject({
      status: "PROCESSED",
      attempts: 2,
    });
    expect(bot.messages.at(-1)?.text).toContain("not linked");

    await prisma.telegramUpdate.create({
      data: {
        updateId: 9905,
        payload: { update_id: 9905, message: { message_id: 5, text: "/start", chat: { id: 9906 } } },
        status: "FAILED",
        attempts: 3,
        errorCode: "AI_UNAVAILABLE",
      },
    });
    expect(await recoverTelegramUpdates(prisma, bot, provider, "test-model")).toBe(0);
    expect(await prisma.telegramUpdate.findUnique({ where: { updateId: 9905 } })).toMatchObject({
      status: "FAILED",
      attempts: 3,
    });
  });

  it("keeps an authorized Telegram connection after a fresh Prisma client", async () => {
    const owner = await prisma.user.create({
      data: { email: `telegram-persistence-owner-${Date.now()}@example.com`, passwordHash: "test" },
    });
    const client = await prisma.user.create({
      data: { email: `telegram-persistence-client-${Date.now()}@example.com`, passwordHash: "test" },
    });
    const project = await prisma.project.create({
      data: {
        name: "Telegram persistence project",
        members: {
          create: [
            { userId: owner.id, role: "OWNER" },
            { userId: client.id, role: "CLIENT" },
          ],
        },
      },
    });
    const link = await createTelegramLinkToken(prisma, {
      projectId: project.id,
      actorId: owner.id,
      clientUserId: client.id,
    });
    await processTelegramUpdate(
      prisma,
      new FakeTelegramBot(),
      new MockAIProvider({
        projectObjective: "Persistence test",
        requirements: [],
        clarificationQuestions: [],
        clientResponsibilities: [],
        scopeAmbiguities: [],
        briefDraft: {
          objective: "Persistence test",
          scope: [],
          deliverables: [],
          nonFunctionalRequirements: [],
          clientResponsibilities: [],
          unresolvedDecisions: [],
        },
      }),
      {
        update_id: 9902,
        message: { message_id: 1, text: `/start ${link.token}`, chat: { id: 9902 }, from: { id: 9903 } },
      },
    );
    const firstClient = prisma;
    await firstClient.$disconnect();
    const restartedClient = createPrismaClient();
    const connection = await restartedClient.telegramConnection.findUnique({
      where: { projectId_clientUserId: { projectId: project.id, clientUserId: client.id } },
    });
    expect(connection?.status).toBe("ACTIVE");
    expect(connection?.telegramChatId).toBe("9902");
    await restartedClient.$disconnect();
    await prisma.$connect();
  });
  afterAll(async () => prisma.$disconnect());

  it("links an authorized client, deduplicates updates, and persists Telegram responses as source messages", async () => {
    const owner = await prisma.user.create({
      data: { email: `telegram-owner-${Date.now()}@example.com`, passwordHash: "test" },
    });
    const client = await prisma.user.create({
      data: { email: `telegram-client-${Date.now()}@example.com`, passwordHash: "test" },
    });
    const project = await prisma.project.create({
      data: {
        name: "Telegram project",
        members: {
          create: [
            { userId: owner.id, role: "OWNER" },
            { userId: client.id, role: "CLIENT" },
          ],
        },
      },
    });
    const link = await createTelegramLinkToken(prisma, {
      projectId: project.id,
      actorId: owner.id,
      clientUserId: client.id,
    });
    const bot = new FakeTelegramBot();
    const provider = new MockAIProvider({
      projectObjective: "A contact form",
      requirements: [],
      clarificationQuestions: [],
      clientResponsibilities: [],
      scopeAmbiguities: [],
      briefDraft: {
        objective: "A contact form",
        scope: [],
        deliverables: [],
        nonFunctionalRequirements: [],
        clientResponsibilities: [],
        unresolvedDecisions: [],
      },
    });
    const first = await processTelegramUpdate(prisma, bot, provider, {
      update_id: 701,
      message: { message_id: 1, text: `/start ${link.token}`, chat: { id: 8844 }, from: { id: 99 } },
    });
    expect(first.duplicate).toBe(false);
    expect(bot.messages).toHaveLength(1);
    expect(bot.messages[0]?.text).toContain("AI Business Analyst");
    const session = await prisma.interviewSession.findFirstOrThrow({ where: { projectId: project.id } });
    if (!(await prisma.interviewQuestion.findFirst({ where: { sessionId: session.id, status: "OPEN" } })))
      await prisma.interviewQuestion.create({
        data: {
          sessionId: session.id,
          sequence: 1,
          question: "Which fields should the form collect?",
          priority: "HIGH",
        },
      });
    const duplicate = await processTelegramUpdate(prisma, bot, provider, {
      update_id: 701,
      message: { message_id: 1, text: `/start ${link.token}`, chat: { id: 8844 }, from: { id: 99 } },
    });
    expect(duplicate.duplicate).toBe(true);
    const response = await processTelegramUpdate(prisma, bot, provider, {
      update_id: 702,
      message: { message_id: 2, text: "The form should collect name and email.", chat: { id: 8844 }, from: { id: 99 } },
    });
    expect(response.duplicate).toBe(false);
    expect(
      await prisma.sourceMessage.findFirst({
        where: { projectId: project.id, channel: "telegram", content: "The form should collect name and email." },
      }),
    ).not.toBeNull();
    expect(bot.messages.at(-1)?.text).toContain("Thanks");
    expect(await prisma.telegramUpdate.count({ where: { updateId: { in: [701, 702] }, status: "PROCESSED" } })).toBe(2);
    const connection = await prisma.telegramConnection.findFirstOrThrow({ where: { projectId: project.id } });
    await revokeTelegramConnection(prisma, { projectId: project.id, connectionId: connection.id, actorId: owner.id });
    expect((await prisma.telegramConnection.findUniqueOrThrow({ where: { id: connection.id } })).status).toBe(
      "REVOKED",
    );
    expect(session.stateVersion).toBeGreaterThan(0);
  });

  it("handles invalid/reused links, /start, /status, /skip, /complete, and multi-project continuity", async () => {
    const suffix = Date.now().toString();
    const owner = await prisma.user.create({
      data: { email: `tg-flow-owner-${suffix}@example.com`, passwordHash: "test" },
    });
    const client = await prisma.user.create({
      data: { email: `tg-flow-client-${suffix}@example.com`, passwordHash: "test" },
    });
    const projectA = await prisma.project.create({
      data: {
        name: "Project Alpha",
        members: {
          create: [
            { userId: owner.id, role: "OWNER" },
            { userId: client.id, role: "CLIENT" },
          ],
        },
      },
    });
    const projectB = await prisma.project.create({
      data: {
        name: "Project Beta",
        members: {
          create: [
            { userId: owner.id, role: "OWNER" },
            { userId: client.id, role: "CLIENT" },
          ],
        },
      },
    });

    const bot = new FakeTelegramBot();
    const provider = new MockAIProvider({
      projectObjective: "Booking portal",
      requirements: [],
      clarificationQuestions: [],
      clientResponsibilities: [],
      scopeAmbiguities: [],
      briefDraft: {
        objective: "Booking portal",
        scope: [],
        deliverables: [],
        nonFunctionalRequirements: [],
        clientResponsibilities: [],
        unresolvedDecisions: [],
      },
    });

    // Invalid token -> friendly message, does not link
    await processTelegramUpdate(prisma, bot, provider, {
      update_id: 8001,
      message: { message_id: 1, text: "/start invalid-token-xyz", chat: { id: 77001 }, from: { id: 55 } },
    });
    expect(bot.messages.at(-1)?.text).toContain("invalid, already used, or expired");

    // Valid token for Project A
    const linkA = await createTelegramLinkToken(prisma, {
      projectId: projectA.id,
      actorId: owner.id,
      clientUserId: client.id,
    });
    await processTelegramUpdate(prisma, bot, provider, {
      update_id: 8002,
      message: { message_id: 2, text: `/start ${linkA.token}`, chat: { id: 77001 }, from: { id: 55 } },
    });
    expect(bot.messages.at(-1)?.text).toContain("Project Alpha");

    // Reused token -> rejected with friendly message
    await processTelegramUpdate(prisma, bot, provider, {
      update_id: 8003,
      message: { message_id: 3, text: `/start ${linkA.token}`, chat: { id: 77001 }, from: { id: 55 } },
    });
    expect(bot.messages.at(-1)?.text).toContain("invalid, already used, or expired");

    // Bare /start does not submit as a SourceMessage
    await processTelegramUpdate(prisma, bot, provider, {
      update_id: 8004,
      message: { message_id: 4, text: "/start", chat: { id: 77001 }, from: { id: 55 } },
    });
    expect(await prisma.sourceMessage.count({ where: { projectId: projectA.id, content: "/start" } })).toBe(0);

    // /status reports active project
    await processTelegramUpdate(prisma, bot, provider, {
      update_id: 8005,
      message: { message_id: 5, text: "/status", chat: { id: 77001 }, from: { id: 55 } },
    });
    expect(bot.messages.at(-1)?.text).toContain("Project: Project Alpha");

    // /skip skips open question without treating "/skip" as an answer
    const sessionA = await prisma.interviewSession.findFirstOrThrow({ where: { projectId: projectA.id } });
    if (!(await prisma.interviewQuestion.findFirst({ where: { sessionId: sessionA.id, status: "OPEN" } }))) {
      await prisma.interviewQuestion.create({
        data: { sessionId: sessionA.id, sequence: 1, question: "Which payment provider?", priority: "HIGH" },
      });
    }
    await processTelegramUpdate(prisma, bot, provider, {
      update_id: 8006,
      message: { message_id: 6, text: "/skip", chat: { id: 77001 }, from: { id: 55 } },
    });
    expect(bot.messages.at(-1)?.text).toContain("pending clarification");
    expect(await prisma.sourceMessage.count({ where: { projectId: projectA.id, content: "/skip" } })).toBe(0);

    // /complete marks session COMPLETED
    await processTelegramUpdate(prisma, bot, provider, {
      update_id: 8007,
      message: { message_id: 7, text: "/complete", chat: { id: 77001 }, from: { id: 55 } },
    });
    expect(bot.messages.at(-1)?.text).toContain("now complete");
    expect((await prisma.interviewSession.findUniqueOrThrow({ where: { id: sessionA.id } })).status).toBe("COMPLETED");

    // Link Project B from the same chatId -> switches active project to Project Beta
    const linkB = await createTelegramLinkToken(prisma, {
      projectId: projectB.id,
      actorId: owner.id,
      clientUserId: client.id,
    });
    await processTelegramUpdate(prisma, bot, provider, {
      update_id: 8008,
      message: { message_id: 8, text: `/start ${linkB.token}`, chat: { id: 77001 }, from: { id: 55 } },
    });
    expect(bot.messages.at(-1)?.text).toContain("Project Beta");

    await processTelegramUpdate(prisma, bot, provider, {
      update_id: 8009,
      message: { message_id: 9, text: "Project Beta needs staff scheduling.", chat: { id: 77001 }, from: { id: 55 } },
    });
    expect(
      await prisma.sourceMessage.findFirst({
        where: { projectId: projectB.id, channel: "telegram", content: "Project Beta needs staff scheduling." },
      }),
    ).not.toBeNull();
    expect(
      await prisma.sourceMessage.findFirst({
        where: { projectId: projectA.id, content: "Project Beta needs staff scheduling." },
      }),
    ).toBeNull();
  });

  it("supports public intake-to-Telegram linking without granting CLIENT membership or allowing post-claim hijacking", async () => {
    const suffix = Date.now().toString();
    const owner = await prisma.user.create({
      data: { email: `tg-pub-owner-${suffix}@example.com`, passwordHash: "test" },
    });
    const registeredClient = await prisma.user.create({
      data: { email: `tg-pub-client-${suffix}@example.com`, passwordHash: "test" },
    });

    const intakeLink = await createIntakeLink(prisma, {
      ownerUserId: owner.id,
      expiresInHours: 24,
    });

    // 1. Generate Telegram link directly from fresh public intake token
    const started = await createPublicIntakeTelegramLinkFromToken(prisma, {
      token: intakeLink.token,
      projectName: "Public Intake Telegram Project",
      idempotencyKey: `pub-tg-start-${suffix}`,
    });
    expect(started.sessionToken).toBeTruthy();
    expect(started.telegram.token).toBeTruthy();

    // Public Telegram flow MUST NOT grant CLIENT membership
    expect(await prisma.projectMember.count({ where: { projectId: started.project.id, role: "CLIENT" } })).toBe(0);

    // 2. Connect Telegram chat using the public intake Telegram token
    const bot = new FakeTelegramBot();
    const provider = new MockAIProvider({
      projectObjective: "Public intake Telegram project",
      requirements: [],
      clarificationQuestions: [],
      clientResponsibilities: [],
      scopeAmbiguities: [],
      briefDraft: {
        objective: "Public intake Telegram project",
        scope: [],
        deliverables: [],
        nonFunctionalRequirements: [],
        clientResponsibilities: [],
        unresolvedDecisions: [],
      },
    });
    await processTelegramUpdate(prisma, bot, provider, {
      update_id: 9101,
      message: { message_id: 1, text: `/start ${started.telegram.token}`, chat: { id: 99101 }, from: { id: 881 } },
    });
    expect(bot.messages.at(-1)?.text).toContain("Public Intake Telegram Project");

    // 3. Send a discovery message on Telegram -> persisted to the same IntakeSession's project
    await processTelegramUpdate(prisma, bot, provider, {
      update_id: 9102,
      message: {
        message_id: 2,
        text: "Clients should book appointments and pay a deposit.",
        chat: { id: 99101 },
        from: { id: 881 },
      },
    });
    expect(
      await prisma.sourceMessage.findFirst({
        where: {
          projectId: started.project.id,
          channel: "telegram",
          content: "Clients should book appointments and pay a deposit.",
        },
      }),
    ).not.toBeNull();

    // 4. Generate another Telegram link from the active public session
    const refreshedLink = await createPublicIntakeTelegramLinkFromSession(prisma, {
      sessionId: started.session.id,
      sessionToken: started.sessionToken,
    });
    expect(refreshedLink.telegram.token).toBeTruthy();

    // 5. Once a registered client claims the public session, public session cannot generate new Telegram links
    await claimPublicIntakeSession(prisma, {
      sessionId: started.session.id,
      sessionToken: started.sessionToken,
      userId: registeredClient.id,
    });
    await expect(
      createPublicIntakeTelegramLinkFromSession(prisma, {
        sessionId: started.session.id,
        sessionToken: started.sessionToken,
      }),
    ).rejects.toThrow(/already linked to a registered client/i);
  });
});
