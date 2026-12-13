# CLARIVO Deployment Checklist

The repository includes a Docker image definition for the Express API. It builds with the existing lockfile and does not run migrations automatically during application startup.

## Required server configuration

Provide secrets through the hosting provider's environment configuration, never through the image or Git:

```text
NODE_ENV=production
PORT=3000
DATABASE_URL=<pooled Neon runtime URL>
DATABASE_URL_UNPOOLED=<direct Neon migration URL>
TRUST_PROXY=true
CORS_ORIGINS=<exact frontend origin, comma-separated when required>
GEMINI_API_KEY=<Gemini key>
GEMINI_MODEL=gemini-3.5-flash-lite
TELEGRAM_BOT_TOKEN=<optional>
TELEGRAM_WEBHOOK_SECRET=<optional, minimum 16 characters>
```

## Release sequence

1. Build the image from the reviewed commit.
2. Apply Prisma migrations separately with the direct database URL, using the guarded migration runner:

   ```bash
   DATABASE_URL="$DATABASE_URL_UNPOOLED" pnpm --filter @clarivo/api db:migrate
   ```

   Do not run `prisma migrate deploy` directly against `prisma/migrations` on an empty database. The historical migration directory contains an earlier baseline and a later duplicate foundation migration; `apps/api/scripts/migrate-deploy.ts` safely resolves that duplicate on fresh installs and marks the compatible foundation as applied when upgrading an existing Round 2 schema. It then runs Prisma deploy for all remaining migrations. Never use this runner against a production target until the target and recovery point have been verified through the approved release procedure.

3. Start the image and verify `/health/live`, `/health/ready`, and `/api/v1/version`.
4. Exercise `POST /api/v1/guest/analysis` with synthetic data.
5. Confirm CORS allows only the configured frontend origin.
6. Configure Telegram webhook only after bot credentials and a public HTTPS URL are available.

Do not run destructive database operations, use the production Neon branch for migration experiments, or place secrets in Docker build arguments. The health endpoint proves process/dependency availability; it is not a substitute for the synthetic end-to-end workflow.
