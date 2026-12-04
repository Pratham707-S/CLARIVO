# Sprint 04.1 — Database Recovery and Neon Integration

Implemented independently outside the official hackathon window on 2026-12-04. The final Round 1 PDF is unavailable, so this work follows the existing engineering specification only. No Sprint 05 features were added.

## Migration defect and recovery

The legacy folders were ordered as follows:

```text
20261204060142_sprint02_auth_projects
20261204100000_sprint01_foundation
20261204120000_sprint03_ai_requirement_intelligence
20261204140000_sprint04_egrr_core
```

Prisma sorts migration folders lexicographically. Sprint 02 alters `SourceMessage` and `User`, which are created by Sprint 01, so a fresh deployment failed with PostgreSQL `42P01: relation "SourceMessage" does not exist`. The existing development database is not corrupt: its migration history records Sprint 01 first and Sprint 02 second, with the original checksums intact.

The recovery preserves `prisma/migrations` unchanged for existing databases and adds `prisma/migrations-recovered` for empty databases and CI. It contains byte-identical SQL, but gives Sprint 01 a timestamp that sorts before Sprint 02. `prisma.recovery.config.ts` points Prisma at that corrected directory, and `db:migrate:recovered` is the fresh-install/CI command. Existing databases continue to use `db:migrate`; no `_prisma_migrations` rows were edited, no old SQL was rewritten, and no development data was deleted.

## Neon workflow

The project `sweet-hall-08272481` is in `aws-us-east-2` on the Free plan. The supplied `production` branch was inspected and left untouched. A separate `sprint041-dev` branch was created for migration and application verification.

- `DATABASE_URL`: pooled URL for API runtime.
- `DATABASE_URL_UNPOOLED`: direct URL for Prisma migrations and administrative checks.
- Store generated values only in ignored `.env.local` or `.env` files.
- Never expose either URL to the frontend or logs.
- Prisma remains the schema authority; do not create application tables manually.

Typical commands from `apps/api`:

```bash
neon env pull --project-id sweet-hall-08272481 --branch sprint041-dev
DATABASE_URL="$DATABASE_URL_UNPOOLED" pnpm db:migrate:recovered
DATABASE_URL="$DATABASE_URL_UNPOOLED" pnpm exec prisma migrate status --config=./prisma.recovery.config.ts
```

## Verification performed

- Fresh disposable Docker PostgreSQL replay: passed, all four recovered migrations applied.
- Repeated recovered deployment: passed with no pending migrations.
- Existing local database upgrade/status: passed; four legacy migrations remain applied.
- SQL checksums: original and recovered copies match byte-for-byte.
- Prisma schema validation: passed.
- Neon development branch migration replay and status: passed using the direct URL.
- Neon API health, readiness, version, registration, session authentication, project creation, source-message persistence, and project listing: passed against the pooled runtime URL.
- Neon mock-provider analysis service execution: passed against the direct database URL; one evidence-backed requirement and its brief were persisted.
- Local Sprint 04 automated suite before this sprint: 12 tests passed across 4 files.
- Neon rerun of the full integration suite: not counted as passed. The remote branch exceeded the default 5-second EGRR test timeout; a 30-second rerun hung beyond two minutes and was stopped. This is a follow-up performance/test-harness issue, not evidence of a passing remote suite.
- Live Gemini verification: pending; `GEMINI_API_KEY` is absent. No real client data was submitted.

## Frontend handoff

Mann should call Express only; the browser must never connect directly to Neon. Use the API base URL configured by the deployment. Send cookies with requests (`credentials: "include"`) and copy the readable `clarivo_csrf` cookie into `x-csrf-token` for authenticated writes. Every state-changing request uses a unique `Idempotency-Key`.

The existing shared contracts expose project, requirement, evidence, version, conflict, blocker, dependency, clarification, and activity shapes. Canvas nodes should render backend fields such as `approvalStatus`, `validationStatus`, `clarificationStatus`, `version`, and evidence references. `PROPOSED` dependency edges are hypotheses; only `VALIDATED` edges are confirmed. Do not calculate readiness percentages in the frontend.

Loading, empty, success, and error states should be represented for each API call. Treat `401` as a sign-in state, `403` as an authorization/CSRF state, `404` as a missing project or resource state, `409` as an idempotency or stale-version conflict, `422` as an evidence/business-rule rejection, and `503` as retryable infrastructure/provider unavailability.

## Reliability and security notes

The recovered path removes the fresh-install ordering failure without changing the applied legacy chain. Existing EGRR controls remain backend-owned: approved versions are immutable, revisions use optimistic version checks, evidence is project-scoped and validated, proposed dependencies cannot be used as confirmed edges, and audit events are persisted in the same transaction as state changes. The temporary Neon smoke data is synthetic and exists only on `sprint041-dev`.

## Ownership and disclosure

Pratham performed the database, backend, Prisma, Neon, security, and verification work. Mann owns the frontend integration and canvas implementation. AI assistance was used for command drafting, migration investigation, documentation drafting, and review; all reported results are from commands actually executed in this workspace. No external code was copied into the implementation.

## Remaining blockers

- Final Round 1 PDF remains unavailable.
- Gemini live smoke test requires a valid `GEMINI_API_KEY` and available model quota.
- The Neon integration suite needs a remote-aware timeout/fixture strategy before it can be used as a CI gate; local Docker integration remains the ordinary test path.
- `neon env pull` reports an account-level AI Gateway credit warning; CLARIVO does not use Neon AI Gateway.
