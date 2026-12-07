# CLARIVO Frontend Architecture

## Monorepo Placement

`@clarivo/web` lives inside `apps/web` as a workspace package of the CLARIVO `pnpm` monorepo (`pnpm-workspace.yaml`). It consumes shared Zod schemas and TypeScript contracts from `@clarivo/contracts` (`packages/contracts`) and communicates with `@clarivo/api` (`apps/api`) over HTTP.

## Technology Stack

- **Framework**: Next.js (App Router, React 19, TypeScript strict mode)
- **Styling**: Tailwind CSS v4 (`@tailwindcss/postcss`) + CSS custom properties (`src/styles/tokens.css`)
- **Animations**: GSAP + ScrollTrigger, optional Lenis (disabled globally in Phase 00)
- **Icons**: Lucide React
- **Testing**: Vitest (unit), Playwright (browser / E2E)
- **Linting & Formatting**: Root ESLint + Prettier

## Route Separation

- **`src/app/(marketing)/`**: Public marketing pages (`/`). Experimental playground routes are never linked here.
- **`src/app/(auth)/`**: Authentication routes (`/login`, `/signup`).
- **`src/app/dashboard/`**: Authenticated project workspace routes (`/dashboard`).
- **`src/app/playground/`**: Development-only component sandbox (`/playground`, `/playground/navbar`, `/playground/hero`, `/playground/feature-cards`). Returns `404` when `NODE_ENV === "production"`.

## Directory Responsibilities

- `public/assets/{images,icons,illustrations,logos,fonts,videos}`: Static media assets.
- `src/components/marketing/`: Section-by-section homepage components.
- `src/components/dashboard/`: Authenticated workspace UI.
- `src/components/animations/`: GSAP lifecycle wrappers (`AnimationBoundary`).
- `src/components/shared/`: Cross-cutting UI helpers (`PlaygroundStage`).
- `src/components/ui/`: Base reusable UI primitives.
- `src/config/`: Environment (`env.ts`) and typed design tokens (`design-tokens.ts`).
- `src/hooks/`: SSR-safe React hooks (`useGsapContext`, `useReducedMotion`).
- `src/lib/api/`: Typed fetch wrapper, CSRF cookie forwarding, error normalization, and endpoint bindings.
- `src/lib/animations/`: GSAP plugin registration, primitives, and optional Lenis controller.
- `src/providers/`: Client context providers (`LenisProvider`).
- `src/styles/`: Token stylesheet (`tokens.css`).
- `src/types/` & `src/constants/`: Shared TypeScript types and homepage roadmap metadata.
- `tests/e2e/`: Playwright browser verification specs.
