# CLARIVO

CLARIVO is a backend-first AI business analyst prototype. It converts client source messages into evidence-gated requirements, adaptive clarification interviews, readiness checks, and reviewable project briefs.

## Local development

```bash
pnpm install --frozen-lockfile
docker compose up -d postgres
pnpm --filter @clarivo/api db:migrate:recovered
pnpm dev
```

Copy `.env.example` to an untracked `.env`. Keep Gemini, Telegram, and Neon credentials out of Git. The API uses local Docker PostgreSQL by default. Use the recovered Prisma configuration for fresh databases and the normal migration deployment for existing legacy databases.

## Quality checks

```bash
pnpm format:check
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm migrations:check
```

See [docs/final-backend-completion.md](docs/final-backend-completion.md) for Telegram, frontend, security, migration, and deployment notes. The final Round 1 proposal PDF was not available during independent development.
