# Sprint 03 — AI Requirement Intelligence

Implemented independently on 2026-12-04. The final Round 1 PDF remains unavailable. This sprint uses the existing engineering specification and does not implement approvals, adaptive interviews, readiness scoring, or Telegram.

AI assistance was used for implementation scaffolding, schema/test drafting, SDK verification, and code review. Pratham reviewed and validated the resulting code and local integration behavior.

## Gemini configuration

- SDK: `@google/genai` 2.x.
- Default model: `gemini-2.5-flash`.
- Key: `GEMINI_API_KEY`, server-side only.
- Output: JSON plus a provider-side schema and backend Zod validation.
- Controls: timeout, maximum attempts, maximum output tokens, maximum input characters, and safe provider errors.
- The live Gemini smoke test was skipped because no `GEMINI_API_KEY` was configured.

## Frontend canvas contracts

The shared contract package exposes `AnalysisOutputSchema` and `RequirementViewSchema`. A requirement has a stable backend ID, project ID, category, classification, approval status, validation status, clarification status, evidence, dependency candidates, and contradiction candidates.

Dependency candidates are AI hypotheses only. They are not validated dependency edges and should be rendered differently from confirmed relationships. No readiness score or fabricated graph edge is returned.

Example requirement response:

```json
{
  "id": "req_123",
  "projectId": "project_123",
  "description": "The website must support account login for customers.",
  "category": "FUNCTIONAL",
  "classification": "CONFIRMED",
  "approvalStatus": "PENDING",
  "validationStatus": "VALID",
  "clarificationStatus": "OPEN",
  "evidence": [
    {
      "id": "evidence_123",
      "sourceMessageId": "message_123",
      "quotation": "The website must support account login for customers.",
      "startOffset": 0,
      "endOffset": 54,
      "validationStatus": "VALID",
      "semanticSupport": true,
      "validationReason": null
    }
  ],
  "dependencyCandidates": [{ "description": "Account storage may be needed." }],
  "contradictionCandidates": []
}
```

Canvas states should include analysis loading, successful analysis, no requirements, unresolved/invalid evidence, provider unavailable, unauthorized project, and retryable error. Evidence highlighting uses Unicode code-point offsets against the immutable source message content.

## Execution flow

```text
Start analysis request
  -> authenticate and authorize owner/collaborator
  -> require Idempotency-Key
  -> hash current immutable source messages
  -> create pending AnalysisRun and release transaction
  -> call AI provider outside the database transaction
  -> validate structured output and every evidence reference
  -> demote unsupported CONFIRMED items to UNCLEAR
  -> persist run, requirements, evidence, clarifications, and brief in one transaction
  -> preserve manually edited brief content
```
