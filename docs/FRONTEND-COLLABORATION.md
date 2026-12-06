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

These branches should be created from the verified collaboration commit and pushed only after owner approval/authenticated access.

## Local frontend

```bash
pnpm --filter @clarivo/web dev
```

Frontend default: `http://localhost:3001`.

Required placeholder configuration in `apps/web/.env.example`:

- `NEXT_PUBLIC_API_BASE_URL=http://localhost:3000`

The frontend uses cookie credentials and CSRF forwarding through `apps/web/src/lib/api/client.ts`. Never expose `DATABASE_URL`, Gemini keys, Telegram tokens or session secrets through `NEXT_PUBLIC_*` variables.

## Ownership boundaries

Mann owns `apps/web/src/app/client/` and `apps/web/src/components/client-portal/`.

Pratham owns `apps/web/src/app/dashboard/` and `apps/web/src/components/developer-portal/`.

Shared changes belong in `apps/web/src/components/shared/`, `apps/web/src/components/ui/`, `apps/web/src/lib/api/`, `apps/web/src/styles/` and `packages/contracts/`. Coordinate shared-file edits before changing them.

Existing public routes `/`, `/login`, `/signup`, `/dashboard` and `/playground/*` are preserved.

## API bindings

- Base transport: `apps/web/src/lib/api/client.ts`
- Existing operations: `apps/web/src/lib/api/endpoints.ts`
- Public intake: `apps/web/src/lib/api/intake-endpoints.ts`
- Portal read models: `apps/web/src/lib/api/portal-endpoints.ts`
- Shared schemas: `packages/contracts/src/index.ts`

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

## Deployment status

Vercel CLI is not installed or authenticated in the current environment. No deployment was performed. A Vercel project owner must connect the repository, set the frontend API URL to a deployed backend, configure production CORS/cookies, and run a preview before claiming full-stack readiness.
