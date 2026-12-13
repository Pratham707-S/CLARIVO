import { loadEnv } from "./config/env.js";
import { createApp } from "./app.js";
import { createPrismaClient } from "./infrastructure/prisma.js";
import { createTelegramClient, createTelegramPollingRunner, recoverTelegramUpdates } from "./integrations/telegram.js";
import { startReportWorker } from "./application/report.js";

const env = loadEnv();
const prisma = createPrismaClient();
const app = createApp({ prisma });
const telegramClient = createTelegramClient(env);
const telegramPolling =
  env.TELEGRAM_MODE === "polling" ? createTelegramPollingRunner(prisma, app.locals.provider, env) : undefined;
const stopReportWorker = startReportWorker(prisma);
const server = app.listen(env.PORT, "0.0.0.0", () => console.log(`CLARIVO API listening on port ${env.PORT}`));
if (telegramPolling) void telegramPolling.start();
if (telegramClient) void recoverTelegramUpdates(prisma, telegramClient, app.locals.provider, env.GEMINI_MODEL);

async function shutdown(signal: string): Promise<void> {
  console.log(`Received ${signal}; shutting down.`);
  telegramPolling?.stop();
  stopReportWorker();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));
