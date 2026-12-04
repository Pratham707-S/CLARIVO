# Sprint 02 — Authentication and Project Management

Implemented independently outside the official hackathon window on 2026-12-04. The final Round 1 PDF remains unavailable and was not used for product-specific assumptions.

## Frontend handoff

Authentication uses an HTTP-only `clarivo_session` cookie and a readable `clarivo_csrf` cookie. Mann should send the CSRF cookie value in `x-csrf-token` for authenticated `POST` requests. Browsers send the session cookie automatically.

All state-changing project requests require a unique `Idempotency-Key` header. Reusing the same key returns the original successful response and does not create a duplicate record.

### Endpoints

| Method | Endpoint                               | Success                | Main errors                                            |
| ------ | -------------------------------------- | ---------------------- | ------------------------------------------------------ |
| POST   | `/api/v1/auth/register`                | `201 { user }`         | `400 VALIDATION_ERROR`, `409 EMAIL_ALREADY_REGISTERED` |
| POST   | `/api/v1/auth/login`                   | `200 { user }`         | `400 VALIDATION_ERROR`, `401 INVALID_CREDENTIALS`      |
| POST   | `/api/v1/auth/logout`                  | `204`                  | `401 UNAUTHENTICATED`, `403 CSRF_TOKEN_INVALID`        |
| GET    | `/api/v1/auth/me`                      | `200 { user }`         | `401 UNAUTHENTICATED`                                  |
| POST   | `/api/v1/projects`                     | `201 { project }`      | `400`, `401`, `403`, `409 IDEMPOTENCY_IN_PROGRESS`     |
| GET    | `/api/v1/projects`                     | `200 { projects: [] }` | `401`                                                  |
| GET    | `/api/v1/projects/:projectId`          | `200 { project }`      | `401`, `404 PROJECT_NOT_FOUND`                         |
| POST   | `/api/v1/projects/:projectId/members`  | `201 { member }`       | `403 FORBIDDEN`, `404 USER_NOT_FOUND`                  |
| POST   | `/api/v1/projects/:projectId/messages` | `201 { message }`      | `403`, `404`, `409`                                    |

Example project response:

```json
{ "project": { "id": "cm...", "name": "Website redesign", "role": "OWNER" } }
```

Example safe error:

```json
{
  "error": {
    "code": "PROJECT_NOT_FOUND",
    "message": "The requested project could not be found.",
    "requestId": "..."
  }
}
```

## UI states

- Registration/login: loading, success redirect, validation error, invalid credentials, duplicate email, and retryable error.
- Project list: loading skeleton, populated list, empty state with “Create project”, and authorization/error state.
- Project detail: loading, project with members/messages, not-found state, and retryable error.
- Mutations: disable submit while pending, preserve form values on validation errors, and show idempotency/conflict errors without duplicating records.

## Execution flow

```text
Browser request
  -> session cookie authentication
  -> CSRF validation for writes
  -> shared Zod contract validation
  -> project membership and role check
  -> Prisma transaction
  -> audit event and idempotency response
  -> JSON response with request ID
```
