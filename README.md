# SpendWise

[![CI / CD Pipeline](https://github.com/NJPandey/spendwise/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/NJPandey/spendwise/actions/workflows/ci-cd.yml)
[![Version](https://img.shields.io/badge/version-2.0.0-0D9488.svg)](./CHANGELOG.md)
[![License: MIT](https://img.shields.io/badge/license-MIT-2563EB.svg)](./LICENSE)

**Live Demo (GitHub Pages):** https://njpandey.github.io/spendwise/

A responsive personal finance tracker, monthly budget planner, and savings advisor built as a **React 19 + TypeScript Modular Monolith** with persistent SQLite storage.

---

## Features
- **Overview**: Liquid-glass hero card showing safe left-to-spend, safe daily pace, MoM delta, horizontal **Wallets** strip (`UPI`, `Card`, `Bank`, `Cash`, `E-Wallet`), spending donut, and recent activity.
- **Quick-Add Drawer**: 2-tap glossy category picker, preset amount chips (`+100` to `+2500`), wallet pills, live budget-left hint, and progressive details toggle.
- **Budgets & Bills**: 20 grouped categories (+ custom categories), liquid wave fill gauges, 50/30/20 **Auto-Plan Sliders**, **Copy Last Month**, recurring bill/SIP templates, and atomic mark-paid → linked expense.
- **Timeline & Table**: Spendee-style day-grouped feed (`Today`, `Yesterday`) with per-day subtotals, switchable table view, debounced search, multi-filters, pagination, and formula-safe CSV export.
- **Insights & Alerts**: Financial Health Score ring, 50/30/20 balance, 6-month cashflow chart, What-If savings sliders, and Bell Notification Center (`75%`/`90%`/`100%+` caps + upcoming bills).
- **Dual Themes**: Synced **Midnight Slate (Dark)** and **Porcelain Ice (Light)** modes persisted across sessions.
- **Portability**: Full v2 JSON backup/restore (backward compatible with legacy v1 arrays), CSV export, and one-click sample data.

---

## Enterprise Color System
| Role | Dark / Light | Purpose |
| --- | --- | --- |
| Canvas | `#090E1A` / `#F3F6FA` | Institutional slate/porcelain lowers glare & builds trust |
| Brand | `#0D9488 → #14B8A6` | Emerald Teal signals growth & calm control |
| Planning | `#2563EB → #3B82F6` | Royal Cobalt conveys clarity for budgets & charts |
| Status | `#10B981` / `#F59E0B` / `#F43F5E` | Emerald (positive) · Amber (caution) · Coral Rose (alert) |

---

## Architecture
```text
src/                     React 19 + Vite + Tailwind v4 frontend
  api/client.js          Switches between REST API and browser demo adapter
  api/localAdapter.js    localStorage persistence for GitHub Pages static demo
  components/            Liquid UI primitives, badges, drawer, notifications
  pages/                 Overview, Budgets, Timeline, Insights, Settings
server/src/              Strict TypeScript modular monolith (Express 5 + Zod 4)
  db/                    node:sqlite (WAL, foreign keys, migrations, indexes)
  modules/               categories · expenses · plans · recurring · insights · settings · backup
server/tests/            Vitest + Supertest API & unit tests
e2e/                     Playwright E2E tests (Desktop 1440px + Mobile 390px)
```

---

## Quick Start
```bash
git clone https://github.com/NJPandey/spendwise.git
cd spendwise
npm install
cp .env.example .env    # Optional configuration
npm run dev             # API (:4000) + React UI (:5173)
```

**Production (single server):**
```bash
npm run build && npm start   # App + API on http://localhost:4000
```

**Docker:**
```bash
docker compose up --build
```

---

## Scripts
| Command | Purpose |
| --- | --- |
| `npm run dev` | Start backend + frontend dev servers |
| `npm run lint` | ESLint check across frontend |
| `npm run typecheck` | Strict TypeScript check on backend |
| `npm test` | Backend unit & API integration tests |
| `npm run test:components` | React component tests (Testing Library + jsdom) |
| `npm run test:e2e` | Playwright Chromium E2E tests (desktop + mobile) |
| `npm run build` | Production client (`dist/`) + server (`dist-server/`) |
| `npm run build:pages` | Static demo bundle (`dist-pages/`) for GitHub Pages |
| `npm run ci` | Run lint, typecheck, unit/API, component tests, and build |

---

## CI/CD & Environments
Configured in [`.github/workflows/ci-cd.yml`](./.github/workflows/ci-cd.yml):
1. **Lint** (`eslint`)
2. **Typecheck** (`tsc --noEmit`)
3. **Security & Secret Scan** (`npm audit --omit=dev --audit-level=high` + tracked-secret guard)
4. **Unit & API Integration Tests** (`vitest` + `supertest`)
5. **Component Tests** (`vitest` + `jsdom` + Testing Library)
6. **Build** (`dist/`, `dist-server/`, `dist-pages/` using `staging` environment)
7. **E2E Tests** (Playwright Chromium — desktop + 390px mobile)
8. **Docker Build Verification** (`main` only)
9. **Deploy to GitHub Pages** (`github-pages` environment — free hosting)
10. **Post-Deploy Live Smoke Test** (verifies deployed URL returns HTTP `200`)

Sensitive credentials belong inside **GitHub Settings → Environments** (`staging`, `github-pages`, `production`), never in source code. For deploying the SQLite backend to Render/Railway/Fly.io, configure `BACKEND_DEPLOY_HOOK_URL` under the `production` environment and trigger `.github/workflows/deploy-backend.yml`.

---

## License
MIT © 2026 [Anjani Pandey](https://github.com/NJPandey)
