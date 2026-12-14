# Client-to-Telegram handoff

This note documents the existing client flow so it can be reconciled with Mann's
Client Portal work. It does not change the client UI.

## Client entry

- Route: `/client/dashboard`
- The client must already be authenticated and have a `CLIENT` membership for the
  selected project. The API remains the authorization boundary.
- The Client Entry page calls `POST /api/v1/projects/:projectId/telegram/client-link`
  with an `Idempotency-Key` and the normal same-origin CSRF cookie/header flow.
- The response contains `{ project, session, telegram: { token, expiresAt } }`.
  Open `https://t.me/{botUsername}?start={token}` after resolving
  `GET /api/v1/telegram/status`.
- The endpoint resumes an active client interview when one exists; it does not
  create a second interview for the same project/client pair.

## Developer monitoring

The developer portal is read-only for conversation monitoring and polls existing
project APIs without replacing the persisted history:

- `GET /api/v1/projects/:projectId/overview` — project activity, requirement
  counts, report job and interview summaries. Interview summaries include
  `channel: "website" | "telegram"`.
- `GET /api/v1/projects/:projectId/telegram/connections` — connected Telegram
  clients for the project.
- `GET /api/v1/projects/:projectId/interviews/active` — active session.
- `GET /api/v1/projects/:projectId/interviews/:sessionId/history` — ordered turns,
  questions and blocker summary.
- `GET /api/v1/projects/:projectId/requirements` and
  `GET /api/v1/projects/:projectId/clarifications` — persisted discovery data.
- `GET /api/v1/projects/:projectId/report` — report job and completed brief.

The Telegram dashboard keeps manual link creation as an optional secondary action.
Normal clients should use Client Entry. A manual developer link requires an
authorized `CLIENT` member and uses `POST /api/v1/projects/:projectId/telegram/link-tokens`
with `{ clientUserId }`.

## UI states and reconciliation notes

- Empty monitoring state: no client has connected yet; show the Client Entry
  action rather than a fake conversation or progress value.
- Loading: retain the current data while polling to avoid flicker.
- Error: show the API's safe message and a retry action; never expose provider or
  database errors.
- Channel filters must be derived from persisted `channel` metadata, not guessed
  from a session ID.
- Keep each session's history scoped by project and session ID. Do not merge
  website and Telegram turns in the client UI unless the backend returns them in
  the same authorized interview session.

The existing client entry implementation is in
`apps/web/src/components/client/ClientEntryClient.tsx`; reconcile shared styling
and navigation there without copying the developer monitoring workspace into the
client portal.
