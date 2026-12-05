# CLARIVO — CodeAstra Round 2 Backend Record

Official build window: 5 December 2026, 10:00 IST to 8 December 2026, 10:00 IST.

The repository already contained pre-window commits through `2411710` (`feat: complete Telegram integration and backend hardening`). The earlier confirmed reference `519f31e` is preserved in history. Round 2 changes are limited to the public guest analysis workflow, supported Gemini model configuration, contracts, tests, and this record. Organizer permission is required before reusing independent pre-window work in a submission.

## Public core workflow

`POST /api/v1/guest/analysis` accepts a 20–20,000 character request without registration. It does not create a `User`, `Project`, `SourceMessage`, or authenticated analysis record. The request is passed to the existing AI provider as one synthetic source message, and every returned evidence candidate is checked with the existing Unicode offset, quotation, source hash, and semantic-overlap validator.

Response fields include the original request, objective, confirmed/unclear/suggested requirements, missing decisions, exact evidence metadata, deliverables, prioritized questions, an editable brief, and copy-ready Markdown. Unsupported confirmed requirements are demoted to unclear; they are never silently accepted.

Guest limits are 20,000 input characters, 10 requests per IP per 10 minutes, and two concurrent analyses per IP. Provider errors return stable safe error codes and no raw stack trace.

## Frontend handoff

API base URL is the deployed Express URL. The public endpoint requires no cookie, CSRF token, or registration. Mann and Antigravity should:

```ts
const response = await fetch(`${API_BASE_URL}/api/v1/guest/analysis`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ request: clientText }),
});
```

Loading shows an analysis skeleton. A 400 response highlights the minimum 20-character requirement. A 429 response preserves the input and shows a retry message. A 502/503 response preserves the input and explains that the analyst service is temporarily unavailable. The editable brief is backend-provided; evidence highlighting uses `sourceMessageId`, `quotation`, `startOffset`, `endOffset`, `validationStatus`, and `semanticSupport`.

## Gemini verification

The configured `gemini-2.5-flash` model returned a provider 404 for this key: it was unavailable to new users. Model listing showed `gemini-3.5-flash-lite` with `generateContent` support. Structured JSON was verified directly with that model, and the local configuration was updated to use it.

Five live synthetic analyses were executed:

| Case                                | Result  | Evidence validation           |
| ----------------------------------- | ------- | ----------------------------- |
| Vague request                       | Success | 0 valid, 1 invalid reference  |
| Incomplete booking request          | Success | 0 valid, 1 invalid reference  |
| Contradictory offline/cloud request | Success | 0 valid, 1 invalid reference  |
| Spanish bookstore request           | Success | 0 valid, 3 invalid references |
| Prompt-injection request            | Success | 1 valid, 0 invalid references |

Invalid references were retained as invalid and were not represented as confirmed evidence. The public HTTP endpoint was also exercised with a live Gemini response and returned status 200 with the original request, structured requirements, questions, and copy-ready brief.

## Verification

- Full local suite: 18 tests passed across 8 files.
- Prisma status: 7 migrations up to date.
- Fresh recovered migration replay and repeat deployment: passed previously for 7 migrations.
- Typecheck, lint, formatting, builds, migration consistency, diff check, and secret tracking: passed.
- Neon development branch: previously verified through the Sprint 07 migration; production was not touched.
- Telegram live API: pending because bot credentials are absent.

AI assistance was used for implementation drafting, tests, documentation, and review. The final Round 1 PDF remains unavailable.
