# SpendWise — Agent Instructions & Repo Rules

This file defines repository-specific rules, workflows, and architectural invariants for AI coding agents working in **SpendWise**.

## Monorepo Layout
- `frontend/` — **React 19 + Vite 8 + Tailwind CSS v4** SPA (`@spendwise/frontend`)
  - `frontend/src/` — Pages, components, contexts, layouts, `api/client.js`, `api/localAdapter.js`, `api/localCollabAdapter.js`, `utils/`
  - `frontend/tests/` — Vitest + React Testing Library unit/component tests
  - `frontend/e2e/` — Playwright end-to-end tests (Desktop Chrome + Mobile iPhone)
- `backend/` — **NestJS 12 + TypeScript + `node:sqlite`** modular monolith (`@spendwise/backend`)
  - `backend/src/main.ts` — NestJS application bootstrap (`NestFactory.create` with Express adapter)
  - `backend/src/app.module.ts` — Root NestJS module (`AppModule`) + lifecycle cleanup
  - `backend/src/modules/` — Domain modules: `auth`, `backup`, `categories`, `collab`, `expenses`, `future`, `insights`, `plans`, `recurring`, `settings`
  - `backend/test/` — Vitest + `@nestjs/testing` + Supertest integration & unit tests
- `wiki/` — GitHub Wiki source docs (keep synchronized when features/architecture change)
- `.githooks/pre-commit` — Local pre-commit quality gate (enforced via `core.hooksPath`)

## Critical Architecture Invariants
1. **Dual-Mode Parity (SQLite + GitHub Pages Static Mode)**
   - Every API method added to `frontend/src/api/client.js` **MUST** have a matching Promise-returning method in `frontend/src/api/localAdapter.js` or `frontend/src/api/localCollabAdapter.js`.
   - Every helper returning mock/local responses **MUST** return `Promise.resolve({ data })` — never a plain synchronous object (callers use `.then()` and `await`).
2. **Physical Database-Per-User Isolation**
   - Signed-in users ALWAYS route to `data/users/<userId>.db` (zero test data, zero walkthrough banner, zero demo bypass).
   - Unauthenticated guests default to `spendwise-demo.db` (seeded Test Walkthrough).
   - Shared multi-user entities (Splitwise groups, Event Plans, Broadcast Notifications, Shareable Reports) live in central `spendwise-collab.db` (guests use `spendwise-collab-demo.db`).
   - Public shareable reports (`GET /api/v1/reports/public/:token`) must check `collabDb` first, then `collabDemoDb`.
3. **ESLint 10 & React Hooks Rules**
   - `eslint-plugin-react-hooks@7` enforces `react-hooks/set-state-in-effect`.
   - Never call `setState` synchronously inside `useEffect`. Use `Promise.resolve().then(...)` with a `let cancelled = false` cleanup flag, or `key`-based remounts for modals.
4. **Never Touch User Data**
   - Never delete, overwrite, or commit files matching `*.db`, `*.db-wal`, `*.db-shm`, `.env`, `*.pem`, or `*.key`.
5. **UI Component Sizing**
   - `Button` supports `sm | md | lg | icon` (no `xs`).
   - `SegmentedControl` supports `sm | md` (no `xs`).
   - Always pass `isAnimationActive={false}` on Recharts series to keep rendering instant and E2E deterministic.

## API Dashboard (Single Source of Truth)
- OpenAPI 3.1 spec: `backend/src/docs/openapi.ts`
- Local / Docker live Swagger UI: `http://localhost:4000/api/docs` (raw spec: `/api/openapi.json`)
- GitHub Pages static Swagger UI: `https://njpandey.github.io/spendwise/api-docs/` (`frontend/public/openapi.json`)
- Whenever adding/changing a route, update `backend/src/docs/openapi.ts` and regenerate `frontend/public/openapi.json`.

## Essential Commands
Run from repo root:
```bash
npm run dev              # Run NestJS backend (:4000) + React frontend (:5173)
npm run lint             # ESLint across frontend/
npm run typecheck        # TypeScript check across backend/
npm run test:frontend    # Frontend Vitest + React Testing Library w/ coverage
npm run test:backend     # Backend Vitest + NestJS + Supertest w/ coverage
npm test                 # Both frontend & backend test suites w/ coverage
npm run test:e2e         # Playwright E2E (Desktop + Mobile)
npm run build            # Build frontend/dist + backend/dist
npm run build:pages      # Build static GitHub Pages bundle (frontend/dist-pages)
npm run ci               # Full local gate mirroring CI
```

## Antigravity Repo-Level Rules & Skills
- Directory rules: `AGENTS.md` (root), `frontend/AGENTS.md`, `backend/AGENTS.md`
- On-demand skills (`.agents/skills/`):
  - `add-feature-dual-mode` — SQLite + GitHub Pages static parity checklist
  - `run-quality-gates` — Lint, typecheck, coverage, security audit & E2E
  - `deploy-and-verify` — PR, CI/CD, Docker-built Pages, GHCR image & live QA
  - `security-and-isolation` — Auth, DB-per-user isolation & export hygiene

## Repo Workflow Rules
- Always branch from `main` and open a Pull Request (never bypass the `Protect main` ruleset).
- Do not disable pre-commit hooks (`--no-verify`) unless explicitly requested.
- Keep `backend/vitest.config.ts` and `frontend/vitest.config.ts` coverage thresholds passing.
- For GitHub Pages deployments, remember Pages serves **static assets only** — CI builds them inside a Docker multi-stage target (`pages-build`) and pushes the full-stack NestJS + React image to GHCR.
