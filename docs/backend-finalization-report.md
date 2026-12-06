# Backend Finalization Checkpoint

Date: 6 December 2026 (Asia/Kolkata)

This checkpoint adds the missing capability-bound website intake path without changing the existing landing page or dashboard visual work.

## Added

- Authenticated owner/collaborator intake-link creation and revocation.
- High-entropy, hashed intake tokens with expiry and server-side revocation.
- Public intake session creation for a new workspace project or an existing project link.
- Hashed session capability tokens for subsequent public interview requests.
- Public interview session retrieval, message submission and explicit completion.
- Idempotency and same-key/different-payload protection for intake initialization.
- Automatic draft-report refresh after each successful interview response and completion.
- PostgreSQL-backed report jobs with bounded retry, duplicate claim protection and stale-worker recovery.
- Developer overview, report-processing and client-safe project read models.
- Shared contracts and an isolated frontend API binding file.

## Security boundary

Public intake requests never receive a project identifier as authorization. They require the intake link and then the session capability token. Developer routes continue to require the existing session cookie and CSRF token. Public sessions expose only the interview view returned by the existing interview service.

## Actual verification

- Prisma schema validation: passed.
- Prisma client generation: passed.
- API typecheck: passed.
- API build: passed.
- Migration consistency check: passed for the existing seven migration pairs.
- Migration consistency check: passed for nine legacy/recovered migration pairs, including intake and report jobs.
- Non-destructive API/contract tests: 24 passed across 6 files.
- Full destructive integration suite: not run because it cleans a database and requires a separately verified local `*_test` database.
- Live Gemini, Neon, Telegram and browser intake journey: not verified in this checkpoint.

## Known limitations

The new migrations have not been applied to any database in this checkpoint because Docker/PostgreSQL was unavailable and the active database is `localhost:5432/clarivo`, which is not a safe destructive-test target. OpenAPI remains incomplete for some older routes. The existing frontend visual work remains unmodified; the new bindings are integration foundations, not completed portal screens. Live Gemini, Neon, Telegram and browser verification remain pending.
