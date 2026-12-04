# Sprint 04 — EGRR Core Engine

Implemented independently on 2026-12-04. The Gemini key was absent, so live Gemini execution was skipped; deterministic mock-provider tests were used. The final Round 1 PDF remains unavailable.

## EGRR states

Classification, clarification, validation, and approval are separate backend-owned fields. AI-created requirements start with `approvalStatus: PENDING`. Approval requires confirmed classification, valid evidence, no unresolved decisions, and no open conflicts. Approved versions are immutable; revisions create a new version with pending review.

## Canvas contracts

The shared contracts package provides typed shapes for requirement nodes, requirement versions, evidence, proposed/validated dependency edges, conflicts, blockers, and activity events. Proposed dependency candidates remain hypotheses; the backend does not emit readiness percentages or fake graph edges.

Useful endpoints:

```text
GET  /api/v1/projects/:projectId/requirements/:requirementId/history
POST /api/v1/projects/:projectId/requirements/:requirementId/revisions
POST /api/v1/projects/:projectId/requirements/:requirementId/approve
POST /api/v1/projects/:projectId/requirements/:requirementId/reject
PATCH /api/v1/projects/:projectId/clarifications/:clarificationId
POST /api/v1/projects/:projectId/conflicts/detect
GET  /api/v1/projects/:projectId/conflicts
POST /api/v1/projects/:projectId/requirements/:requirementId/dependencies
GET  /api/v1/projects/:projectId/dependencies
POST /api/v1/projects/:projectId/blockers/recompute
GET  /api/v1/projects/:projectId/blockers
GET  /api/v1/projects/:projectId/activity
```

## Execution flow

```text
Review or revision request
  -> authenticate and check project membership
  -> validate CSRF and shared contract
  -> check expected requirement version
  -> validate evidence and conflict/blocker rules
  -> write new immutable version and current snapshot in one transaction
  -> write audit event
  -> return backend-owned state to the canvas
```

## Migration verification

The current local database has all four migrations applied. Fresh replay was run against a temporary PostgreSQL database and failed at the historical Sprint 02 migration because its directory timestamp sorts before Sprint 01 while its SQL assumes Sprint 01 tables. Previously applied migration files were not rewritten. This limitation is recorded for a future migration-history repair decision.

AI assistance was used for implementation scaffolding, schema/test drafting, and code review. Pratham reviewed and validated the resulting code and local integration behavior.
