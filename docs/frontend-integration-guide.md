# Frontend Integration Guide

## Public website intake

1. The developer creates a link with an authenticated POST to `/api/v1/projects/:projectId/intake-links` or `/api/v1/intake-links`.
2. The public client submits the first message to `POST /api/v1/public/intake/:token/start` with an `Idempotency-Key`.
3. Store the returned `sessionToken` only in the current browser session. Do not put it in URLs or logs.
4. Send `X-Clarivo-Intake-Session` on subsequent session requests.
5. Send `expectedStateVersion` on every message and completion request.

The first response contains the current interview view, the assistant interpretation, backend-owned requirements and the automatically refreshed draft report.

## States

- Loading: disable duplicate submission and show that CLARIVO is processing the message.
- Success: render the assistant message, current question, requirement classifications and report status.
- Empty: show the first-question state when no question has been generated yet.
- `409 INTERVIEW_STATE_CONFLICT`: reload the session and ask the client to retry with the latest state version.
- `403 INTAKE_LINK_INVALID` or `INTAKE_SESSION_INVALID`: stop the flow and request a new authorized link.
- `503 AI_*`: preserve the client message locally and show a safe retry action; do not claim that analysis completed.

## Existing authenticated API groups

Use the shared contracts in `packages/contracts` for authentication, projects, analysis, EGRR, interviews, readiness, snapshots, agreements and Telegram. Authenticated mutations require the CSRF header and use `Idempotency-Key` where the route requires it. The frontend must render backend-owned readiness, approval and classification states rather than recomputing them.

## Portal read models

- Developer overview: `GET /api/v1/projects/:projectId/overview`.
- Developer report and processing state: `GET /api/v1/projects/:projectId/report`.
- Failed report retry: `POST /api/v1/projects/:projectId/report/jobs/:jobId/retry` with CSRF and an idempotency key.
- Assigned client view: `GET /api/v1/projects/:projectId/client-view`.
- Client action centre: `GET /api/v1/projects/:projectId/actions`.

The developer overview and report routes require owner or collaborator access. Client routes expose only assigned-project data. Report processing states are `NOT_STARTED`, `PENDING`, `RUNNING`, `SUCCEEDED`, `RETRYABLE_FAILED` and `FAILED`.
