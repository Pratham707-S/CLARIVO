import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnv } from "../src/config/env.js";
import { createPrismaClient } from "../src/infrastructure/prisma.js";

const apiDirectory = resolve(fileURLToPath(new URL("..", import.meta.url)));
const foundationMigration = "20261204060000_sprint01_foundation_recovered";
const duplicateFoundationMigration = "20261204100000_sprint01_foundation";
const prisma = createPrismaClient();

function runPrisma(args: string[]) {
  const result = spawnSync("pnpm", ["exec", "prisma", "migrate", ...args], {
    cwd: apiDirectory,
    env: process.env,
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Prisma migrate ${args.join(" ")} failed.`);
}

async function migrationFinished(name: string): Promise<boolean> {
  const rows = await prisma.$queryRaw<Array<{ finished: boolean }>>`
    SELECT EXISTS (
      SELECT 1 FROM public."_prisma_migrations"
      WHERE migration_name = ${name} AND finished_at IS NOT NULL AND rolled_back_at IS NULL
    ) AS finished
  `;
  return rows[0]?.finished === true;
}

async function markAppliedIfNeeded(name: string) {
  if (!(await migrationFinished(name))) runPrisma(["resolve", "--applied", name]);
}

async function main() {
  loadEnv();
  await prisma.$connect();
  const state = await prisma.$queryRaw<
    Array<{ hasAnyFoundation: boolean; hasCompleteFoundation: boolean; hasMigrationTable: boolean }>
  >`
    SELECT
      (
        to_regclass('public."User"') IS NOT NULL OR
        to_regclass('public."Session"') IS NOT NULL OR
        to_regclass('public."Project"') IS NOT NULL OR
        to_regclass('public."ProjectMember"') IS NOT NULL OR
        to_regclass('public."SourceMessage"') IS NOT NULL OR
        to_regclass('public."AuditEvent"') IS NOT NULL OR
        to_regclass('public."IdempotencyRecord"') IS NOT NULL
      ) AS "hasAnyFoundation",
      (
        to_regclass('public."User"') IS NOT NULL AND
        to_regclass('public."Session"') IS NOT NULL AND
        to_regclass('public."Project"') IS NOT NULL AND
        to_regclass('public."ProjectMember"') IS NOT NULL AND
        to_regclass('public."SourceMessage"') IS NOT NULL AND
        to_regclass('public."AuditEvent"') IS NOT NULL AND
        to_regclass('public."IdempotencyRecord"') IS NOT NULL AND
        EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ProjectRole' AND typtype = 'e')
      ) AS "hasCompleteFoundation",
      to_regclass('public."_prisma_migrations"') IS NOT NULL AS "hasMigrationTable"
  `;
  const current = state[0]!;

  if (!current.hasAnyFoundation) {
    if (current.hasMigrationTable) {
      const history = await prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*)::bigint AS count FROM public."_prisma_migrations"
      `;
      if (history[0]?.count !== 0n)
        throw new Error("Database has migration history but no foundation tables; stopping for manual recovery.");
    }
    // The later Sprint 01 foundation is the exact duplicate of the recovered
    // baseline. Resolve that duplicate first so a clean deploy applies the
    // early baseline, then sprint02, and never attempts CREATE TABLE twice.
    runPrisma(["resolve", "--applied", duplicateFoundationMigration]);
  } else {
    if (!current.hasCompleteFoundation || !current.hasMigrationTable)
      throw new Error("Existing database is missing required Round 2 foundation objects or migration history.");

    // A database upgraded before this ordering correction already has the
    // foundation objects. Record the earlier baseline as applied rather than
    // replaying CREATE TABLE against existing user/project data.
    await markAppliedIfNeeded(foundationMigration);
    await markAppliedIfNeeded(duplicateFoundationMigration);
  }

  runPrisma(["deploy"]);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Database migration failed.");
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
