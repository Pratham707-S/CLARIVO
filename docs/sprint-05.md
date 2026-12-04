# Sprint 05 — Adaptive AI Client Interview Agent

Implemented independently outside the official hackathon window. The final Round 1 PDF remains unavailable. Telegram, email automation, and final project-level approval remain out of scope.

## Execution flow

```text
Client response
  -> authenticated project/session access check
  -> short transaction: immutable SourceMessage + client InterviewTurn + pending InterviewResponse
  -> AI interpretation outside the transaction
  -> shared Zod validation
  -> existing EGRR revision/evidence validation
  -> conflict detection and blocker recomputation
  -> short transaction: response status, question lifecycle, audit event, idempotency result
  -> next backend-owned question or human-review pause
```

AI never approves requirements. Confirmed proposals still require valid evidence and remain pending human approval through the existing EGRR APIs.

## API handoff

All routes require authentication and project membership. State-changing routes require the existing `clarivo_csrf` cookie value in `x-csrf-token`; all creates/responses require a unique `Idempotency-Key`. Send browser cookies with `credentials: "include"`.

| Method | Endpoint                                                         | Purpose                                            |
| ------ | ---------------------------------------------------------------- | -------------------------------------------------- |
| POST   | `/api/v1/projects/:projectId/interviews`                         | Create or retrieve an idempotent interview session |
| GET    | `/api/v1/projects/:projectId/interviews/active`                  | Get the active assigned session                    |
| GET    | `/api/v1/projects/:projectId/interviews/:sessionId`              | Get session and current question                   |
| GET    | `/api/v1/projects/:projectId/interviews/:sessionId/history`      | Get turns and question lifecycle                   |
| GET    | `/api/v1/projects/:projectId/interviews/:sessionId/question`     | Get current question only                          |
| POST   | `/api/v1/projects/:projectId/interviews/:sessionId/responses`    | Submit a client response                           |
| POST   | `/api/v1/projects/:projectId/interviews/:sessionId/skip`         | Skip the current question with a reason            |
| POST   | `/api/v1/projects/:projectId/interviews/:sessionId/pause`        | Pause the interview                                |
| POST   | `/api/v1/projects/:projectId/interviews/:sessionId/resume`       | Resume a paused interview                          |
| POST   | `/api/v1/projects/:projectId/interviews/:sessionId/human-review` | Pause for human review                             |
| GET    | `/api/v1/projects/:projectId/interviews/:sessionId/summary`      | Retrieve the interview summary                     |

Example response submission:

```json
{
  "content": "The contact form should collect name and email.",
  "expectedStateVersion": 2
}
```

Example response:

```json
{
  "session": {
    "id": "cm...",
    "projectId": "cm...",
    "status": "ACTIVE",
    "stateVersion": 3,
    "currentQuestion": null,
    "remainingCriticalBlockers": 0
  },
  "response": {
    "id": "cm...",
    "status": "PROCESSED",
    "interpretation": {
      "intent": "ANSWER",
      "requiresHumanReview": false,
      "requirementProposals": []
    }
  },
  "requirements": []
}
```

Client users can only read or answer sessions whose `clientUserId` matches their user ID. Owners and collaborators can manage assigned sessions and request human review. Backend state fields are authoritative; the frontend must not calculate progress percentages.

## Living Blueprint UI states

- Loading: show the current question skeleton and retain the response draft.
- Empty: show that no unresolved question is currently available.
- Active: render question priority, related requirement IDs, evidence references, and blocker count.
- Human review: disable client submission and explain that an analyst must review the response.
- Conflict: show the conflict warning and link to the EGRR review surface.
- Retryable failure: preserve the answer and retry with the same idempotency key.
- Stale state (`409`): refresh the session and ask the user to review the latest question before resubmitting.

## Mock fixture

```ts
const interviewFixture = {
  id: "interview_demo",
  projectId: "project_demo",
  clientUserId: "client_demo",
  status: "ACTIVE",
  stateVersion: 2,
  currentQuestion: {
    id: "question_demo",
    sessionId: "interview_demo",
    requirementId: "requirement_demo",
    clarificationId: null,
    sequence: 1,
    question: "Which fields should the contact form collect?",
    priority: "HIGH",
    status: "OPEN",
    skipReason: null,
  },
  remainingCriticalBlockers: 1,
};
```

## Persistence and reliability

`InterviewSession`, `InterviewTurn`, `InterviewQuestion`, and `InterviewResponse` preserve conversation state. Every client response also creates an immutable `SourceMessage` with channel `interview`. Response idempotency is scoped per session, payload hashes reject key reuse with different content, optimistic `stateVersion` checks reject stale submissions, and failed provider work can be retried without creating another source message.

The legacy and recovered migration SQL remain byte-identical in pairs. CI now runs `pnpm migrations:check` and uses the recovered migration path for empty databases.

## Verification

- Local suite: 14 tests passed across 5 files.
- Fresh recovered migration replay: passed; repeated deployment was a no-op.
- Existing local database upgrade: passed through Sprint 05 migration.
- Neon development migration: passed and status is clean.
- Bounded Neon interview test: timed out at 45 seconds; not counted as passed. The development branch remained isolated and production was not modified.

AI assistance was used for implementation drafting, test drafting, and review. Pratham owns backend, AI, database, security, and DevOps work; Mann owns frontend and UI integration.
