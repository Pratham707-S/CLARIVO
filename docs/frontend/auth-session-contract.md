# Frontend authentication contract — BUG-17

Real accounts use role-specific, HttpOnly session cookies: `clarivo_client_session` and `clarivo_developer_session`. Their matching readable CSRF cookies are `clarivo_client_csrf` and `clarivo_developer_csrf`. The API never accepts a portal header as identity or authorization; it only selects which already-authenticated role session to resolve. Backend role and project membership checks remain authoritative.

For requests made from a Client route (`/client/**`, `/connect-developer`, `/accept-invite`), send `X-Clarivo-Portal: client` and use the Client CSRF cookie on mutations. For Developer routes (`/dashboard/**`), send `X-Clarivo-Portal: developer` and use the Developer CSRF cookie. The shared API client implements this selection. Login and registration responses include the database-verified `user.role`; route to that role's portal after authentication rather than trusting a `next` parameter.

Logout revokes and clears only the role session selected by the request context. It must not clear the other real account session or demo cookies. Refreshing a route retains the matching role session. If a caller has only the opposite role session for a portal-specific request, the API fails closed with 401 instead of returning or substituting an identity. A valid real account takes precedence over demo cookies.

Both account roles can be active in one browser. The current cookie model supports one active account per role per browser profile: signing into a second Client replaces the Client cookie, and signing into a second Developer replaces the Developer cookie. Separate same-role accounts require separate browser profiles. Do not place session tokens in local storage.

## Speech transcription contract — BUG-18

`POST /api/v1/speech/transcriptions` accepts the recorded audio bytes as the raw request body. Set `Content-Type` to the actual audio MIME type and include the normal role header, session cookie and CSRF header. An optional `X-Audio-Duration-Ms` hint rejects long recordings before upload; decoded provider duration remains authoritative. The API supports `audio/webm`, `audio/mp4`, `audio/mpeg`, `audio/wav`, `audio/x-wav`, `audio/ogg`, `audio/m4a`, `audio/x-m4a`, `audio/aac`, and `audio/flac`; maximum upload is 20 MiB, maximum decoded recording duration is 180 seconds, provider timeout is configurable with `GROQ_STT_TIMEOUT_MS` (default 45 seconds), and rate limit is 6 requests per account per 15 minutes. Audio is buffered only for the request and is not persisted.

Success: `{ transcript, language, editable: true, autoSubmitted: false }`. The caller must place `transcript` in an editable draft and wait for a separate user send action. Errors: `STT_NOT_CONFIGURED` (503), `STT_INVALID_AUDIO` (415), `STT_INVALID_DURATION` (400), `STT_AUDIO_TOO_LARGE` (413), `STT_DURATION_EXCEEDED` (413), `STT_EMPTY_AUDIO` (422), `STT_RATE_LIMITED` (429), `STT_TIMEOUT` (504), `STT_PROVIDER_UNAVAILABLE` (503), `STT_PROVIDER_REJECTED` (422), and normal auth/CSRF errors (401/403). Groq receives no forced language or translation parameter, so English, Hindi and Hinglish remain in their spoken language.

## Meaningful automatic project titles — UX-40

For a newly described Client project, call `clarivoApi.projects.createClient(name, idempotencyKey, initialIdea, "AUTO")`. For a user-entered title, pass `"MANUAL"` (the default) and the entered `name`. Public intake start accepts `titleMode: "AUTO" | "MANUAL"` with the same distinction. The server generates an evidence-grounded short title when Gemini is available and uses a deterministic domain-based fallback otherwise. Existing project titles are never rewritten.

The canonical Client project view includes current requirement evidence with the persisted `sourceChannel` and `sourceCreatedAt` fields. Requirement history is returned by `GET /api/v1/projects/:projectId/requirements/:requirementId/history`; `versions` includes the initial version and all revisions, while the client-safe aggregate `requirementChanges` is the changed-version summary.

## Directory hygiene — UX-41

The API supports an exact-ID exclusion list through `DIRECTORY_EXCLUDED_USER_IDS` (comma-separated user IDs). It is empty by default and does not infer test accounts from names or emails. No production QA IDs were configured here because production account records were not accessed; add only owner-verified internal account IDs through the private service environment after review.
