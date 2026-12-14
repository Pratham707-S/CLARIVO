# CLARIVO Backend Integration Notes

## Runtime & CORS

- **Backend API (`@clarivo/api`)**: Runs on `http://localhost:3000` by default (`PORT=3000` in `.env.example`).
- **Frontend Web (`@clarivo/web`)**: Runs on `http://localhost:3001` (`next dev --port 3001`), matching `CORS_ORIGINS=http://localhost:3001` in `.env.example`.
- **Configuration**: `NEXT_PUBLIC_API_BASE_URL` in `apps/web/.env.example` (defaults to `http://localhost:3000`).

## Authentication & Security Model

Inspecting `apps/api/src/http/routes/auth.ts` and `apps/api/src/http/cookies.ts`:

- Sessions use an `HttpOnly` cookie named `clarivo_session` (`SameSite=Lax`, 7-day TTL).
- CSRF protection uses a readable cookie named `clarivo_csrf` paired with the `X-CSRF-Token` request header on mutating authenticated requests.
- `apps/web/src/lib/api/client.ts` automatically sends `credentials: "include"` and attaches `X-CSRF-Token` when `clarivo_csrf` is present in `document.cookie`.
- Mutations supporting idempotency accept an `Idempotency-Key` header.
- The frontend never connects directly to PostgreSQL or Neon.

## Verified Backend Endpoints

From `docs/openapi.yaml`, `docs/api-release-contract.md`, and `apps/api/src/http/routes/auth.ts`:

- `GET /health/live` — Process liveness
- `GET /health/ready` — Dependency readiness
- `POST /api/v1/guest/analysis` — Public stateless analysis (20–20,000 chars, no auth/CSRF required)
- `POST /api/v1/auth/register` — Account registration
- `POST /api/v1/auth/login` — Session login
- `POST /api/v1/auth/logout` — Session revocation (requires auth + CSRF)
- `GET /api/v1/auth/me` — Current authenticated user

## Error Contract

All backend errors follow `ApiErrorSchema` (`packages/contracts/src/index.ts`):

```json
{
  "error": {
    "code": "STRING_CODE",
    "message": "Human readable message",
    "requestId": "req-uuid"
  }
}
```

`ClarivoApiError` in `apps/web/src/lib/api/errors.ts` normalizes these responses for consistent UI error handling.
