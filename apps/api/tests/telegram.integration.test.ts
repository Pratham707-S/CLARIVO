import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPrismaClient } from "../src/infrastructure/prisma.js";
import { assertSafeDestructiveTestDatabase } from "./test-database-safety.js";
import {
  createTelegramLinkToken,
  processTelegramUpdate,
  revokeTelegramConnection,
  TelegramPollingRunner,
  type TelegramPollingClient,
  type TelegramBotClient,
} from "../src/integrations/telegram.js";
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
});
