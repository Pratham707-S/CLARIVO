# CLARIVO — AI Business Analyst & Evidence-Gated Requirement Platform

**Team MATRIX · CodeAstra India 2026 (Round 3 Final Submission)**

CLARIVO converts ambiguous, multi-turn client conversations—across both the web portal and Telegram—into **evidence-backed requirements, resolved contradictions, visual system blueprints, two-party agreements, and development-ready execution plans**.

- **Live Web Application**: https://web-bice-rho-75.vercel.app
- **Interactive Judge Demo**: https://web-bice-rho-75.vercel.app/get-started *(click **Experience the Interactive Demo** — no account registration required)*
- **Production API**: https://clarivo-api-z6rr.onrender.com
- **Technical Report**: [CLARIVO Technical Report (PDF)](https://drive.google.com/file/d/1_jMPwZWiE0L3ycf1Jl75a9__r_0Hccdp/view?usp=sharing)

---

## Problem & Solution

### The Problem
Software projects routinely fail before a single line of code is written: clients explain goals in plain business language, agencies extract informal notes, contradictions go unnoticed until mid-build, and developers receive vague tickets disconnected from original client statements.

### The CLARIVO Solution — Evidence-Gated Requirement Resolution (EGRR)
CLARIVO acts as an autonomous AI Business Analyst paired with a deterministic validation engine:
1. **Every requirement is bound to verbatim client evidence** (source message + channel attribution + offsets).
2. **Unsupported AI assumptions are quarantined**—the AI cannot silently promote guesses or negative exclusions into confirmed requirements.
3. **Contradictions and explicit revisions are separated**: changing a requirement (e.g., *cash only* → *UPI online payments*) creates versioned history or a tracked clarification instead of silent overwriting.
4. **Downstream artifacts stay synchronized**: readiness gates, two-party agreement snapshots, Living Blueprints, and Execution Plans automatically detect stale state whenever scope changes.

---

## Three Round 3 Commitments Delivered

### 1. Complete Developer–Client Collaboration & Agreement System
- **Role-Isolated Accounts**: Native email/password accounts (`DEVELOPER` and `CLIENT`) with Argon2id password hashing, role-scoped `HttpOnly` session cookies, and CSRF protection—supporting simultaneous Client and Developer sessions in the same browser.
- **Developer Discovery & Connection**: Clients discover opt-in Developer studios, review consent scopes, and send project-specific connection requests; Developers accept/decline in **Clients & Collaboration**.
- **Two-Party Agreement & Scope Changes**: Immutable brief snapshots (`SHA-256` content hash) with `Pending → Partially Approved → Approved` lifecycles, automatic invalidation on material scope changes, and client-facing change summaries.

### 2. Advanced Requirement Intelligence & Conflict Resolution Engine
- **Adaptive AI Discovery**: Gemini-powered conversational interviews on Web and Telegram, plus Groq Whisper multilingual voice dictation (`English`, `Hindi`, `Hinglish`, `Marathi`, `Auto`).
- **EGRR Validation**: Structured classification (`Confirmed`, `Unclear`, `Missing`, `AI Suggested`), verbatim source evidence inspection, negative/exclusion preservation, and contradiction detection.
- **Living Blueprint & System Design**: Interactive module graphs, dependency mapping, tech stack decisions, architecture rationale, and **Project Readiness** blocker diagnostics.

### 3. AI-Powered Project Execution & Handover Engine
- **Prerequisite-Gated Planning**: Prevents generating build plans from unreviewed or contradictory requirements.
- **Milestones, Tasks & Traceability**: Generates phased milestones, actionable tasks, responsibilities, priorities, dependencies, acceptance criteria, and requirement-to-task traceability.
- **Versioning, Stale Detection & Exports**: Supports inline task editing, developer approval, version history (`V1`, `V2`, …), automatic stale-plan flagging after material scope changes, and **Markdown**, **JSON**, and **Branded PDF** handover exports.

---

## Architecture & Workflow

```mermaid
flowchart LR
  C["Client Portal\n(Web / Telegram / Voice)"] -->|"Next.js Same-Origin\nCookie & CSRF Proxy"| API["Express API\n(TypeScript + Zod)"]
  D["Developer Portal\n(Workspace & Blueprint)"] -->|"X-Clarivo-Portal"| API
  API -->|"Prisma ORM"| DB[("PostgreSQL\n(Neon)")]
  API -->|"Discovery, EGRR,\nTech & Exec Plans"| GEM["Gemini AI"]
  API -->|"Multilingual STT"| GROQ["Groq Whisper"]
  API -->|"Bot Sync"| TG["Telegram Bot API"]
```

```mermaid
flowchart TD
  A["Client Idea & AI Discovery"] --> B["EGRR Requirement Extraction\n& Evidence Binding"]
  B --> C{"Contradictions or\nUnclear Scope?"}
  C -- "Yes" --> D["Client Clarifications &\nDeveloper Review"]
  D --> B
  C -- "No" --> E["Living Blueprint &\nSystem Design Approval"]
  E --> F["Two-Party Agreement\nSnapshot (SHA-256)"]
  F --> G["Execution Plan V1\n& Handover Export (MD/JSON/PDF)"]
  G --> H{"Material Scope\nChange?"}
  H -- "Yes" --> I["Stale Plan Flagged →\nRe-review & Execution Plan V2"]
```

---

## Screenshots

| Landing & Value Proposition | Client AI Discovery (Web + Voice) |
|---|---|
| ![CLARIVO Landing](docs/screenshots/landing-hero.png) | ![Client AI Discovery](docs/screenshots/client-ai-discovery.png) |

| Developer Workspace & Requests | Interactive System Design Blueprint |
|---|---|
| ![Developer Dashboard](docs/screenshots/developer-dashboard.png) | ![System Design Blueprint](docs/screenshots/system-design-blueprint.png) |

---

## Technology Stack & Repository Structure

- **Frontend**: Next.js 16 (App Router, Webpack), React 19, TypeScript, Tailwind CSS v4, `@xyflow/react`, Framer Motion, Lucide React
- **Backend**: Express 5, TypeScript, Prisma ORM, PostgreSQL (Neon), Argon2id, Zod
- **AI & Channels**: Google Gemini (`@google/genai`), Groq Whisper STT, Telegram Bot API (Webhook & Polling)
- **Monorepo Packages**:
  - `apps/web` — Next.js Client Portal, Developer Portal, Marketing, Judge Demo, and same-origin `/api/v1/*` proxy
  - `apps/api` — Express API, EGRR engine, collaboration, agreement, technical/execution planning, and exports
  - `packages/contracts` — Shared Zod schemas and TypeScript API contracts
  - `packages/domain` — Shared domain logic, budget/timeline fact extraction, and deterministic rules
  - `docs/` — Architecture, OpenAPI specification (`docs/openapi.yaml`), migration guides, and sprint records

---

## Independent Judge Walkthrough

1. Open **https://web-bice-rho-75.vercel.app/get-started** in a fresh browser or Incognito window.
2. Click **Experience the Interactive Demo** and choose **Quick Guided Demo (4–6 min)**, **Complete Guided Demo**, or direct **Try as Developer / Try as Client**.
3. **Client Journey**: Enter a business requirement on `/client/intake`, complete 1–2 AI discovery turns, inspect extracted requirements, then connect to **Demo Studio (MATRIX)** via **Connect Developer**.
4. **Developer Journey**: Open the paired Developer Portal tab, accept the incoming connection request on **Overview** or **Clients & Collaboration**, inspect verbatim evidence in **Requirements**, review **Living Blueprint → System Design**, check **Project Readiness**, publish a **Project Brief** snapshot, and generate/export an **Execution Plan**.

---

## Local Setup & Verification

### Prerequisites
- Node.js 22+
- pnpm 11 (`corepack enable`)
- PostgreSQL 16 (local or Docker Compose)

### Setup
```bash
pnpm install --frozen-lockfile
cp .env.example .env
docker compose up -d postgres
pnpm --filter @clarivo/api db:migrate
```

### Run Locally
```bash
pnpm --filter @clarivo/api dev   # http://localhost:4000
pnpm --filter @clarivo/web dev   # http://localhost:3001
```

### Environment Notes
- **Authentication**: Native email/password authentication with Argon2id and `HttpOnly` role-scoped cookies (`DEVELOPER` / `CLIENT`). *(Legacy Google/Firebase authentication has been retired from active runtime flows.)*
- **AI & Voice**: `GEMINI_API_KEY` (Gemini discovery/planning) and `GROQ_API_KEY` (multilingual Whisper STT).
- **Telegram**: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_MODE`.
- **Billing**: `RAZORPAY_MODE=disabled` in production; pricing page displays proposed tiers with checkout safeguards.

### Verification Commands
```bash
pnpm typecheck
pnpm lint
pnpm --filter @clarivo/web test
pnpm build
# Destructive PostgreSQL integration suite (requires local *_test DB):
DATABASE_URL=postgresql://clarivo:clarivo@localhost:5432/clarivo_test pnpm --filter @clarivo/api test
```

---

## Security, Testing & Known Limitations

- **Security**: Role-scoped `HttpOnly; Secure; SameSite=Lax` session cookies, double-submit CSRF tokens, Argon2id password hashing, Zod request validation, and strict project-membership authorization.
- **Automated Tests**: Workspace `typecheck`, `lint`, `pnpm build`, 15 web unit test files (64 tests), and 23 API unit test files (137 tests) verified passing; 20 PostgreSQL integration suites require a local `*_test` database instance.
- **Known Limitations**:
  - Render free-tier cold starts and cross-region Render↔Neon latency can add 2–5s per uncached API round-trip on multi-panel views such as **Client Interviews**.
  - Production Razorpay billing is intentionally disabled (`RAZORPAY_MODE=disabled`).
  - Legacy Google-only accounts from earlier test builds are preserved in the database without silent password assignment and display recovery guidance on login.

---

## Future Roadmap
- Dedicated single-region API + Neon compute co-location and server-side query aggregation for sub-second dashboard loads.
- Production Razorpay subscription billing activation with webhook-verified workspace entitlements.
- GitHub/Linear issue export from approved Execution Plans and automated sprint check-ins.

---

## Team MATRIX

- **Pratham Tiwari** — Team leader and primary end-to-end developer (architecture, AI/EGRR engine, Developer & Client portals, Judge Demo, deployment, and QA).
- **Mann Soni** — Supporting authentication and Razorpay integration scaffolding.
