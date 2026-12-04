# CLARIVO — Sprint 07/08 Backend Completion

This is independent development outside the official hackathon window. The Round 1 PDF remains unavailable. Telegram was added without a second requirement engine: it uses the existing interview, source-message, evidence, EGRR, audit, and project authorization services.

## Telegram setup

Set these API-only variables in the server environment:

```text
TELEGRAM_BOT_TOKEN=<BotFather token>
TELEGRAM_WEBHOOK_SECRET=<random value of at least 16 characters>
TELEGRAM_API_TIMEOUT_MS=10000
TELEGRAM_MAX_ATTEMPTS=2
```

An owner or collaborator creates a link token for an existing `CLIENT` project member. The raw token is returned once and should be sent to that client through a trusted channel. The client opens the bot with `/start <token>`. Tokens expire after 15 minutes, are single-use, and are stored only as SHA-256 hashes.

The webhook requires Telegram's `X-Telegram-Bot-Api-Secret-Token`. Telegram update IDs are deduplicated. Failed updates can be retried; processed updates are acknowledged without repeating the interview response. `/stop` revokes the project connection. Telegram responses become immutable `SourceMessage` records with channel `interview` and flow through the existing adaptive interview and EGRR services.

## API handoff

Existing operations remain available for registration, login, projects, source messages, analysis, requirements, clarifications, interviews, EGRR, readiness, snapshots, agreement, and export. New Telegram operations are:

| Method | Endpoint                                                                | Access                                  |
| ------ | ----------------------------------------------------------------------- | --------------------------------------- |
| POST   | `/api/v1/projects/:projectId/telegram/link-tokens`                      | Owner/collaborator; CSRF                |
| GET    | `/api/v1/projects/:projectId/telegram/connections`                      | Owner/collaborator                      |
| POST   | `/api/v1/projects/:projectId/telegram/connections/:connectionId/revoke` | Owner/collaborator; CSRF                |
| POST   | `/api/v1/telegram/webhook`                                              | Telegram secret header; no user session |

Browser requests use the HTTP-only session cookie, send `credentials: "include"`, and include the CSRF cookie value in `x-csrf-token` for mutations. The frontend never connects directly to PostgreSQL or Neon. The complete machine-readable API foundation is in `docs/openapi.yaml`; response error objects use `{ error: { code, message, requestId } }`.

## Reliability and security

- Login failures are throttled per IP and normalized email with a bounded in-process window; a distributed limiter is intentionally deferred because Redis is out of scope.
- Telegram outbound calls have bounded timeouts and retries and never log the bot token.
- CORS is allow-list based through `CORS_ORIGINS` and credentials are enabled only for listed origins.
- Project membership and role checks remain backend-owned.
- AI output continues to use Zod validation; Telegram client text is untrusted input.
- State-changing operations retain CSRF, idempotency, optimistic version, and audit controls.
- Docker/PostgreSQL remains the ordinary test database.

## Migration recovery note

Migration SQL is byte-identical between `prisma/migrations` and `prisma/migrations-recovered`. Fresh installations use the recovered configuration because the historical Sprint 01 timestamp sorts after Sprint 02 in the legacy directory. Existing local databases use the legacy deployment path. On the authorized Neon development branch, an accidental failed legacy deployment was marked rolled back with Prisma's documented `migrate resolve --rolled-back` command, then the recovered path applied the Telegram migration. Production was not touched.

## Verification record

- Local suite: 16 tests passed across 7 files.
- Local legacy upgrade: Sprint 07 migration applied successfully after the Docker daemon was restarted.
- Fresh recovered replay: 7 migrations applied successfully; repeated deployment was a no-op.
- Migration consistency: legacy/recovered SQL pairs match.
- Neon development branch: recovered migration applied and status is clean after isolated recovery.
- Live Gemini and Telegram API calls: pending until credentials are configured.
- Full Neon workflow: previously timed out; further bounded verification remains an external-network limitation.

AI assistance was used for implementation drafting, test drafting, documentation, and review. Pratham owns backend, AI, database, security, Telegram, and DevOps work. Mann owns frontend and UI integration. No external repository was pushed or deployed.
