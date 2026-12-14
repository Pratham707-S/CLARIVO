# CLARIVO

CLARIVO turns client conversations into evidence-backed requirements, clarifications, readiness checks, project briefs and execution handovers. The API is Express + Prisma + PostgreSQL; the web portal is Next.js. PostgreSQL is the application source of truth.

## Prerequisites

- Node.js 22 or later
- pnpm 11 (`corepack enable` can activate the repository's pinned pnpm version)
- Docker with Docker Compose, or a local PostgreSQL 16 database

## Local environment

```bash
pnpm install --frozen-lockfile
cp .env.example .env
```

The example config uses a local database named `clarivo` on port 5432. Keep `.env` untracked; never paste secret values into source files or logs. For a separate test database, create `clarivo_test` and use its URL only for the destructive API integration suite:

```bash
docker compose up -d postgres
docker compose exec -T postgres createdb -U clarivo clarivo_test
```

For an existing local PostgreSQL installation, create the development and test databases yourself and update the local `DATABASE_URL` accordingly. Do not point destructive tests at Neon or another shared database.

The frontend uses the same-origin Next.js API proxy. Set `NEXT_PUBLIC_API_BASE_URL=http://localhost:4000` in `.env` so the proxy reaches the API. API default port: `4000`; web default port: `3001`.

## Migrations

Use the guarded migration entry point for a fresh or existing supported local database:

```bash
pnpm --filter @clarivo/api db:migrate
```

It checks the database foundation and migration history before running `prisma migrate deploy`. The `db:migrate:recovered` command is reserved for the explicitly recovered migration chain; do not use it against an existing database without following the recovery procedure in `apps/api/prisma.recovery.config.ts` and the migration notes. Never reset a database to resolve migration drift.

## Run the application

Start these in separate terminals from the repository root:

```bash
pnpm --filter @clarivo/api dev
```

```bash
pnpm --filter @clarivo/web dev
```

The API is at [http://localhost:4000](http://localhost:4000); the web portal is at [http://localhost:3001](http://localhost:3001). The web app's `/api/v1/*` requests are proxied to the API using `NEXT_PUBLIC_API_BASE_URL`.

## Optional integrations

- **Gemini analysis:** `GEMINI_API_KEY` (and optional `GEMINI_MODEL`). Required for live AI analysis; deterministic tests use mock providers.
- **Google Sign-in:** `FIREBASE_WEB_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, and server-only `FIREBASE_SERVICE_ACCOUNT_JSON`. Firebase verifies identity only; do not enable Firestore or Realtime Database. Configure authorized domains in Firebase Console. Keep the Admin service-account JSON server-side and rotate credentials through the owner-controlled secret store.
- **Voice transcription:** `GROQ_API_KEY` and optional `GROQ_STT_MODEL` (default `whisper-large-v3-turbo`).
- **Telegram:** configure the bot and webhook variables in `.env` only when testing Telegram locally. Do not reuse production webhook credentials in a local test.
- **Razorpay:** local test checkout is disabled by default. To enable it, set `RAZORPAY_MODE=test`, test-mode `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and the four `RAZORPAY_TEST_{FREELANCER,AGENCY}_{MONTHLY,YEARLY}_AMOUNT_SUBUNITS` values. The API rejects test billing in production; do not use live credentials for local testing.

## Judge Demo

Judge Demo is available in non-production mode from the site's demo entry controls. It uses isolated demo sessions and data. Production mode disables the demo; do not use demo access as a substitute for account authorization.

## Checks

```bash
pnpm typecheck
pnpm lint
pnpm format:check
pnpm --filter @clarivo/api prisma:validate
pnpm migrations:check
pnpm --filter @clarivo/api test
pnpm --filter @clarivo/web test
```

For PostgreSQL-backed integration tests, use a local database whose name ends in `_test`:

```bash
DATABASE_URL=postgresql://clarivo:clarivo@localhost:5432/clarivo_test pnpm --filter @clarivo/api test
```

The API test safety guard refuses non-local or non-test database targets. Build both applications with:

```bash
pnpm build
```

See [docs/final-backend-completion.md](docs/final-backend-completion.md) for additional integration, migration and deployment notes.
