import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { URL, fileURLToPath } from "node:url";
import { stdout } from "node:process";

const root = fileURLToPath(new URL("..", import.meta.url));
const legacy = join(root, "apps/api/prisma/migrations");
const recovered = join(root, "apps/api/prisma/migrations-recovered");
const pairs = [
  ["20261204060000_sprint01_foundation_recovered", "20261204060000_sprint01_foundation_recovered"],
  ["20261204100000_sprint01_foundation", "20261204060000_sprint01_foundation_recovered"],
  ["20261204060142_sprint02_auth_projects", "20261204060142_sprint02_auth_projects"],
  ["20261204120000_sprint03_ai_requirement_intelligence", "20261204120000_sprint03_ai_requirement_intelligence"],
  ["20261204140000_sprint04_egrr_core", "20261204140000_sprint04_egrr_core"],
  ["20261204160000_sprint05_adaptive_interviews", "20261204160000_sprint05_adaptive_interviews"],
  ["20261204180000_sprint06_readiness_agreements", "20261204180000_sprint06_readiness_agreements"],
  ["20261204220000_sprint07_telegram", "20261204220000_sprint07_telegram"],
  ["20261206100000_client_intake_sessions", "20261206100000_client_intake_sessions"],
  ["20261206103000_durable_report_jobs", "20261206103000_durable_report_jobs"],
  ["20261206120000_technical_planning", "20261206120000_technical_planning"],
  ["20261206130000_ai_analyst", "20261206130000_ai_analyst"],
  [
    "20261211120000_private_default_workspace_discoverability",
    "20261211120000_private_default_workspace_discoverability",
  ],
  ["20261211130000_formal_scope_change", "20261211130000_formal_scope_change"],
];

for (const [legacyName, recoveredName] of pairs) {
  const legacyFile = join(legacy, legacyName, "migration.sql");
  const recoveredFile = join(recovered, recoveredName, "migration.sql");
  if (!existsSync(legacyFile) || !existsSync(recoveredFile)) throw new Error(`Missing migration pair: ${legacyName}`);
  const hash = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
  if (hash(legacyFile) !== hash(recoveredFile)) throw new Error(`Migration SQL differs: ${legacyName}`);
}

stdout.write(`Migration consistency passed: ${pairs.length} legacy/recovered pairs match.\n`);
