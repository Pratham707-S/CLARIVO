# Safe database migration procedure

The API's supported migration entry point is `pnpm --filter @clarivo/api db:migrate` (or the workspace equivalent `pnpm --filter @clarivo/api db:migrate`). It invokes `apps/api/scripts/migrate-deploy.ts` before Prisma deploy.

## Fresh database

The historical migration directory contains two foundation migrations that create overlapping schema objects, including `ProjectRole`. A direct `prisma migrate deploy` against that directory can fail on an empty database with a duplicate type error. The guarded runner detects an empty database and resolves the duplicate foundation migration before applying the full ordered history.

## Existing Round 2 database

The guarded runner checks for the complete existing foundation and migration history. It marks only the compatible foundation baseline as applied when needed, then applies pending migrations. It stops if it finds a partial foundation or non-empty migration history without the expected baseline objects. It does not reset data or rewrite completed migration records.

## Operator checklist

1. Confirm the database hostname, database name, and intended isolated branch from a trusted dashboard. Do not paste connection strings into logs or chat.
2. Confirm a recoverable backup/restore point.
3. For Prisma commands, set `DATABASE_URL` to the verified direct connection for that same target for the duration of the command.
4. Run `pnpm --filter @clarivo/api db:migrate`.
5. Run `pnpm --filter @clarivo/api exec prisma migrate status` against the same target.
6. Stop on any partial-schema, unexpected-history, or target mismatch. Never use `migrate reset` as a recovery step.

Migration experiments and tests must use disposable isolated databases. Do not test the migration runner against production.
