# Sprint 06 — Project Readiness and Agreement Engine

Implemented as independent product development outside the official hackathon window. The Round 1 PDF is still unavailable; this sprint follows the existing engineering specification. Telegram remains out of scope.

## Runtime flow

```text
Project request and EGRR state
  -> authenticated project membership check
  -> deterministic readiness evaluation
  -> persisted checks, blockers, evidence IDs and recommendations
  -> immutable brief snapshot with content hash and version
  -> client decision + developer decision for that exact snapshot
  -> transactional agreement status and audit history
```

Readiness is backend-owned and has three states: `READY`, `NEEDS_REVIEW`, and `BLOCKED`. There are no readiness percentages. Missing or unclear requirements, invalid evidence, open high-priority clarifications, open conflicts, validated dependency blockers, and explicit project blockers are mandatory blockers. Scope, responsibilities, acceptance criteria, and delivery expectations are reported as recommendations when absent rather than invented.

## API handoff

All routes require the existing authenticated session and project membership. State-changing requests require the CSRF header and an `Idempotency-Key`; browser clients must send cookies with `credentials: "include"`.

| Method | Endpoint                                                  | Purpose                                 |
| ------ | --------------------------------------------------------- | --------------------------------------- |
| GET    | `/api/v1/projects/:projectId/readiness`                   | Evaluate and persist current readiness  |
| GET    | `/api/v1/projects/:projectId/readiness/blockers`          | Retrieve persisted blockers and actions |
| POST   | `/api/v1/projects/:projectId/brief-snapshots`             | Create or replay an immutable snapshot  |
| GET    | `/api/v1/projects/:projectId/brief-snapshots`             | List snapshot history                   |
| GET    | `/api/v1/projects/:projectId/brief-snapshots/:snapshotId` | Retrieve one snapshot                   |
| POST   | `/brief-snapshots/:snapshotId/approval/client`            | Record authorized client decision       |
| POST   | `/brief-snapshots/:snapshotId/approval/developer`         | Record owner/collaborator decision      |
| GET    | `/api/v1/projects/:projectId/agreement`                   | Retrieve current agreement              |
| GET    | `/brief-snapshots/:snapshotId/export?format=markdown`     | Export Markdown or JSON                 |

Example readiness response:

```json
{
  "readiness": {
    "status": "BLOCKED",
    "blockingRequirementIds": ["req_123"],
    "checks": [
      {
        "code": "REQUIREMENT_EVIDENCE",
        "passed": false,
        "blocking": true,
        "requirementIds": ["req_123"],
        "evidenceIds": [],
        "recommendedAction": "Resolve evidence for the requirement."
      }
    ],
    "recommendedActions": ["Resolve evidence for the requirement."]
  }
}
```

Approval is not a legal signature. It records that the authorized client and project-side reviewer acknowledged the same immutable snapshot. Any material new snapshot starts a new pending agreement; historical decisions remain append-only.

## Living Blueprint behaviour

- Loading: show readiness and snapshot skeletons.
- Empty: explain that no snapshot exists and offer “Generate brief” when the user can do so.
- Blocked: show each failed check and navigate using its `requirementIds`.
- Ready: show snapshot version, hash, evidence references, and approval actions.
- Partially approved: show which party remains pending.
- Stale (`409`): refresh the current snapshot/agreement and ask the user to review again.
- Error: show the stable API error code and preserve unsent edits.

The frontend renders returned checks, requirement IDs, evidence IDs, conflicts, blockers, dependency edges, and approval history. It does not calculate readiness or approve state locally.

## Persistence and reliability

`ReadinessEvaluation` stores each evaluation. `BriefSnapshot` stores immutable JSON content, a SHA-256 content hash, and a project-local version. `ProjectAgreement` points to exactly one snapshot, while `AgreementDecisionRecord` preserves both decisions and rejection reasons. Snapshot creation and approval state changes use short Prisma transactions; AI work is not involved in these operations. Idempotency keys protect retries, and stale snapshot versions return a conflict instead of silently carrying approvals forward.

## Verification

- Focused Sprint 06 integration test: passed.
- Full local suite: 15 tests passed across 6 files.
- Fresh recovered migration replay: passed for all 6 migrations.
- Repeated recovered deployment: passed with no pending migrations.
- Existing local upgrade: verified through the Sprint 06 migration.
- Neon development migration on `sprint041-dev`: passed and status is clean; production was not touched.
- Bounded Neon Sprint 06 integration smoke: timed out at 60 seconds while the test exceeded its 10-second test timeout; it is not counted as passed.
- Gemini live verification: pending because `GEMINI_API_KEY` is not configured.

AI assistance was used for implementation drafting, test drafting, and review. Pratham owns backend, database, AI, security, and DevOps work; Mann owns frontend and UI integration. Development is independent of the official hackathon build window and must be disclosed if reused.
