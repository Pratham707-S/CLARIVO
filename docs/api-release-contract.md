# CLARIVO API Release Contract

The public Round 2 entry point is:

```http
POST /api/v1/guest/analysis
Content-Type: application/json
```

Request:

```json
{ "request": "Build a website for a local bakery with online ordering." }
```

The request must contain 20–20,000 characters. No authentication, cookie, or CSRF token is required. The response preserves `originalRequest` and returns structured requirements, validated evidence, deliverables, clarification questions, `editableBrief`, and `copyReadyBrief`.

Frontend states:

- Loading: disable submit and preserve the source text.
- Empty/invalid: show the 20-character minimum locally; still handle server `400`.
- Success: render the brief and evidence lens; only `validationStatus: VALID` may be styled as supporting evidence.
- Rate limited (`429`): preserve input and show retry guidance.
- Provider failure (`502`/`503`): preserve input and show a temporary-service message.

Authenticated endpoints continue to use the session cookie, CSRF header for mutations, project membership checks, and `Idempotency-Key` where documented in `docs/openapi.yaml`. The frontend never connects directly to PostgreSQL or Neon.
