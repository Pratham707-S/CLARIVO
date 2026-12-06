# CLARIVO Frontend Collaboration

## Repository

```bash
git clone https://github.com/Pratham707-S/CLARIVO.git
cd CLARIVO
pnpm install --frozen-lockfile
```

Installation is shown for contributors; Codex did not run it. No secrets belong in Git.

## Branch ownership

- Collaboration baseline: `feature/release-preparation`
- Mann: `feature/client-portal-mann`
- Pratham: `feature/developer-portal-pratham`

The verified integration branch is the only deployment source. Contributors must rebase or merge from it without rewriting history.

## Local frontend

```bash
pnpm --filter @clarivo/web dev
```

Frontend default: `http://localhost:3001`.

Required placeholder configuration in `apps/web/.env.example`:

- `NEXT_PUBLIC_API_BASE_URL=http://localhost:3000`

The frontend uses cookie credentials and CSRF forwarding through `apps/web/src/lib/api/client.ts`. Never expose `DATABASE_URL`, Gemini keys, Telegram tokens or session secrets through `NEXT_PUBLIC_*` variables.

## Ownership boundaries

Mann owns `apps/web/src/app/client/`, `apps/web/src/components/client/`, `apps/web/src/hooks/use-client-portal.ts`, and the client-specific API types in `apps/web/src/lib/api/client-portal.ts`.

Pratham owns `apps/web/src/app/dashboard/` and `apps/web/src/components/developer-portal/`.

Shared changes belong in `apps/web/src/components/shared/`, `apps/web/src/components/ui/`, `apps/web/src/lib/api/`, `apps/web/src/styles/` and `packages/contracts/`. Coordinate shared-file edits before changing them.

Existing public routes `/`, `/login`, `/signup`, `/dashboard` and `/playground/*` are preserved.

## API bindings

- Base transport: `apps/web/src/lib/api/client.ts`
- Existing operations: `apps/web/src/lib/api/endpoints.ts`
- Public intake: `apps/web/src/lib/api/intake-endpoints.ts`
- Portal read models: `apps/web/src/lib/api/portal-endpoints.ts`
- Shared schemas: `packages/contracts/src/index.ts`

The client portal uses real authenticated APIs. `apps/web/src/lib/api/client.ts` is the single transport and forwards cookies, CSRF headers, idempotency keys and safe backend errors. Client reads use `projectPortalApi.clientView()` and `projectPortalApi.actions()`; interview continuity uses `clientAuthenticatedApi.activeInterview()`, `interviewHistory()`, `createInterview()` and `submitInterviewResponse()`. Public intake uses the token-scoped methods in `intake-endpoints.ts`. Client Telegram continuation uses `POST /api/v1/projects/:projectId/telegram/client-link` and requires a server-authorized CLIENT membership.

Do not add browser fixture interception, hardcoded project IDs, simulated approvals or fake AI responses to production paths. Session storage may retain a real public intake session token and its last server response for reload continuity; it is not an authentication substitute.

Do not calculate readiness, approval or requirement state in the frontend.

## Git workflow

```bash
git pull --ff-only origin feature/release-preparation
git switch feature/client-portal-mann
git status
git add <intended-files>
git commit -m "feat(web): <focused change>"
git push -u origin feature/client-portal-mann
```

Use the analogous `feature/developer-portal-pratham` branch for Pratham. Open pull requests into `feature/release-preparation`. Do not force-push, merge protected branches or commit `.env`, `.next`, `.pnpm-store`, `node_modules`, caches or build output.

For a fresh synchronized baseline:

```bash
git fetch origin
git switch feature/client-portal-mann
git merge --no-ff origin/feature/release-preparation -m "merge: sync release baseline"
git push origin feature/client-portal-mann

git switch feature/developer-portal-pratham
git merge --no-ff origin/feature/release-preparation -m "merge: sync release baseline"
git push origin feature/developer-portal-pratham
```

Resolve conflicts by preserving Mann's `/client` presentation and Pratham's shared transport/backend contracts. Never use force-push or `git reset --hard` on contributor branches.

## Deployment status

The existing Vercel project deploys `feature/release-preparation`; Render deploys the same branch. Before a release deployment, run focused checks, confirm production CORS/cookie configuration, and verify the API health endpoints. Never expose secrets in frontend environment variables.
