# SpendWise

**Enterprise-grade personal finance, liquid monthly budgets, future cashflow planning, Splitwise group sync, and Event Planner** — built as a clean **React 19 + NestJS 12** npm workspaces monorepo.

- **Live Full-Stack App (Render + Turso Cloud):** https://spendwise-n39u.onrender.com/
- **Live API Dashboard (Swagger UI / OpenAPI 3.1):** https://spendwise-n39u.onrender.com/api/docs/ *(static mirror: https://njpandey.github.io/spendwise/api-docs/ · spec: `/api/openapi.json`)*
- **Live Static Demo (GitHub Pages):** https://njpandey.github.io/spendwise/
- **Container Image (GHCR):** `ghcr.io/njpandey/spendwise:latest`
- **Wiki & Guides:** https://github.com/NJPandey/spendwise/wiki

## Monorepo Structure

```text
spendwise/
├── frontend/          # React 19 + Vite 8 + Tailwind CSS v4
│   ├── src/           # Pages, components, contexts, layouts, API adapters
│   ├── tests/         # Vitest + React Testing Library (+ v8 coverage)
│   └── e2e/           # Playwright E2E (Desktop Chrome + Mobile iPhone)
├── backend/           # NestJS 12 + TypeScript + node:sqlite
│   ├── src/           # AppModule, main.ts, 10 modular domain packages
│   └── test/          # Vitest + @nestjs/testing + Supertest (+ v8 coverage)
├── .githooks/         # Local pre-commit hook (lint, typecheck, tests + coverage)
├── .github/           # Fast parallel CI/CD, Docker Pages build, security policies
└── wiki/              # GitHub Wiki documentation source
```

## Key Features
- **Multi-User Isolation:** `scrypt` auth + SHA-256 hashed `HttpOnly` sessions with physically separate SQLite DBs per signed-in user (`data/users/<id>.db`). Unauthenticated guests explore a seeded Test Walkthrough.
- **Daily Tracking & Smart Excel:** Full CRUD, filters, CSV export, multi-sheet `.xlsx` export, and intelligent Excel/CSV import with auto-categorization & duplicate detection.
- **Budgets & Future Plan:** 50/30/20 auto-planning, recurring templates, Day/Week/Month/Year future expense roadmap with one-click conversion.
- **Splitwise (`/splits`):** Equal (remainder-safe), exact, percent & share splits; per-share **Verify / Flag** workflow; multi-event minimum-cash-flow settlement calculator.
- **Event Planner (`/events`):** Templates for Marriage/Wedding, Birthday, Ceremonial/Puja, Kitty Party, Anniversary, Housewarming & Custom occasions with Budgets, Vendors, Guests/RSVP, Checklists, and **Sync to Splitwise**.
- **Broadcast Notifications & Shareable Reports (`/shared/:token`):** Real-time cross-user Splitwise/Event notifications and read-only share links (WhatsApp, Email, Excel, Print/PDF, expiry, revoke).

## Quick Start

```bash
npm ci                 # Installs both workspaces & enables .githooks/pre-commit
npm run dev            # NestJS backend (:4000) + React frontend (:5173)
```

## Testing & Coverage

```bash
npm run test:backend   # NestJS + API tests with v8 coverage thresholds (70% lines)
npm run test:frontend  # React + RTL + adapter tests with v8 coverage thresholds (65% lines)
npm test               # Both suites
npm run test:e2e       # Playwright Desktop + Mobile E2E
npm run ci             # Full local CI check (lint + typecheck + coverage + build)
```

## Docker

```bash
# Run full-stack NestJS + React production container
docker compose up --build

# Or build the exact static GitHub Pages bundle inside Docker
docker buildx build --target pages-artifact --output type=local,dest=pages-out .
```

> **Note on GitHub Pages + Docker:** GitHub Pages hosts static HTML/CSS/JS only and cannot execute a live server container. Our CI pipeline compiles the Pages bundle inside a reproducible Docker multi-stage build (`pages-artifact` target) and deploys it to Pages, while publishing the runnable full-stack NestJS + React image to `ghcr.io/njpandey/spendwise:latest`.

## Documentation
- [ARCHITECTURE.md](./ARCHITECTURE.md) — System design, data isolation & deployment architecture
- [AGENTS.md](./AGENTS.md) — Repo-specific rules & skills for AI coding agents
- [SECURITY.md](./SECURITY.md) — Security policy & built-in hardening
- [CONTRIBUTING.md](./CONTRIBUTING.md) — PR workflow, pre-commit hooks & standards
- [CHANGELOG.md](./CHANGELOG.md) — Version history
