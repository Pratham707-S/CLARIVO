# Improvement 3: Execution Plan API handoff

This backend adds a developer-only, project-scoped execution handover plan. The client portal is unchanged. All paths are same-origin through the existing `/api/v1` proxy; requests use the existing authenticated session cookie and CSRF token on mutations. The project membership must be `OWNER` or `COLLABORATOR`; client membership receives `403`.

## Lifecycle

1. `GET /api/v1/projects/{projectId}/execution-plan/readiness` returns source prerequisites and blockers.
2. When ready, `POST /api/v1/projects/{projectId}/execution-plan/generate` with CSRF and an `Idempotency-Key` creates a persisted `DRAFT` (or `DRAFT_INCOMPLETE`). Generation uses server-loaded approved requirements, validated dependencies, approved technical planning, current brief/agreement and accepted scope history. The browser does not submit plan source data.
3. `GET /api/v1/projects/{projectId}/execution-plan` reads the latest version. `GET .../versions` returns history. `GET .../{planId}` reads a specific version and detects stale inputs.
4. A developer may edit only a draft using `PUT .../{planId}`. The body is the generated plan object plus `expectedRevision`; requirement and technical references must remain in the authorized source set. This endpoint replaces the complete draft content atomically.
5. `POST .../{planId}/review` with `{ "decision": "APPROVE" | "REJECT", "comment?": string }` and an idempotency key is audited. Approval is rejected for incomplete or stale plans and unresolved project blockers.
6. `POST .../{planId}/revise` with CSRF and a new idempotency key asks Gemini for a version based on the changed, approved source. Earlier versions and reviews remain preserved.
7. `GET .../{planId}/impact` is not a separate route: impact is included in the plan response as `scopeImpact` after stale detection. Only a current approved plan may be exported: `GET .../{planId}/export?format=json|markdown`.

## Response shape

`{ readiness: { ready, blockers: string[], approvedRequirementCount, unresolvedRequirementCount, technicalPlanStatus, agreementStatus, sourceFingerprint } }`

`{ plan: null | { id, projectId, version, revision, status, summary, implementationSummary, current, inputFingerprint, sourceBaseline, scopeImpact, uncoveredRequirements, clientDeliverables, prerequisites, assumptions, risks, handoverChecklist, requirements[], milestones[{id,key,title,description,objective,order,acceptance,requirements[],tasks[{id,key,title,description,responsibility,priority,acceptanceCriteria,technicalReferences,constraints,deliverable,rationale,requirements[],dependencies[]}]}], reviews[], createdAt, updatedAt, approvedAt } }`

Status values: `DRAFT`, `DRAFT_INCOMPLETE`, `APPROVED`, `REJECTED`, `STALE`. `DRAFT_INCOMPLETE` includes explicit `uncoveredRequirements`; approval is blocked until the developer edits the draft to cover them. A change to approved requirement versions/status, accepted scope, brief/agreement or technical plan makes the previous plan `STALE`; its task-level impacts are returned in `scopeImpact`. Pending scope proposals do not invalidate the plan.

## Error codes

`EXECUTION_PLAN_BLOCKED` (409), `EXECUTION_PLAN_IN_PROGRESS` (409), `IDEMPOTENCY_KEY_REQUIRED` (400), `IDEMPOTENCY_KEY_REUSED` (409), `EXECUTION_PLAN_STALE_INPUT` (409), `EXECUTION_PLAN_INVALID_REFERENCE` (422), `EXECUTION_PLAN_EXCLUSION_CONFLICT` (422), `EXECUTION_PLAN_NOT_REVIEWABLE` (409), `EXECUTION_PLAN_STALE` (409), `EXECUTION_PLAN_REVISION_CONFLICT` (409), `EXECUTION_PLAN_NOT_FINAL` (409), `AI_PLANNING_UNAVAILABLE` (503), plus existing `UNAUTHENTICATED`, `FORBIDDEN`, `CSRF_INVALID`, and standard project-not-found errors. AI generation failure never fabricates or persists a partial plan.

## Notes

Task keys, milestone references, dependency graph, requirement references, technical-decision references, responsibilities, priorities and acceptance criteria are validated before persistence. Relational foreign keys preserve requirement/version traceability. Only the current approved plan is a final handover export. No UI route or frontend file is changed in this implementation; wire the existing handover entry point to these contracts when the frontend task is scheduled.
