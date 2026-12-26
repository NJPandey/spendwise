# SpendWise Architecture

## High-Level System Diagram

```mermaid
flowchart LR
    User["Browser / Mobile PWA"]
    Pages["GitHub Pages (Static Demo)\nDocker-built frontend/dist-pages"]
    FE["React 19 + Vite 8 + Tailwind v4\n(frontend/)"]
    BE["NestJS 12 + TypeScript API\n(backend/)"]
    AuthDB[("spendwise-auth.db\nUsers & Sessions")]
    UserDB[("data/users/<id>.db\nIsolated Per-User Data")]
    DemoDB[("spendwise-demo.db\nGuest Walkthrough")]
    CollabDB[("spendwise-collab.db\nSplitwise, Events, Shares")]
    Local["localStorage Adapters\n(Static Mode Parity)"]

    User -->|"Production Full-Stack"| FE
    FE -->|"/api/v1/*"| BE
    BE --> AuthDB
    BE -->|"Signed-in user"| UserDB
    BE -->|"Unauthenticated guest"| DemoDB
    BE -->|"Shared multi-user"| CollabDB

    User -->|"Static GitHub Pages"| Pages
    Pages --> Local
```

## Backend Architecture (`backend/` — NestJS)
- **Bootstrap:** `backend/src/main.ts` initializes `NestFactory.create(AppModule, new ExpressAdapter(expressApp))` with Helmet, CORS, compression, graceful shutdown, and SPA static serving.
- **Root Module:** `backend/src/app.module.ts` (`AppModule`) exposes NestJS lifecycle hooks (`OnModuleDestroy`), health/metadata provider (`AppConfigService`), and mounts all domain routers under `/api/v1`.
- **Domain Modules (`backend/src/modules/`):**
  - `auth` — `scrypt` password hashing (16-byte random salt + `timingSafeEqual`), SHA-256 hashed 32-byte session tokens, `HttpOnly; SameSite=Lax` cookies + Bearer fallback, session listing/revocation, account deletion.
  - `categories` — System + custom categories grouped into Fixed / Variable / Savings / Debt.
  - `expenses` — CRUD, SQL aggregation, filtering, sorting, pagination, CSV export, atomic bulk Excel import with duplicate detection.
  - `plans` — Monthly 50/30/20 budgets, auto-planning, recurring application, atomic mark-paid expense linking.
  - `future` — Day / Week / Month / Year planned expenses, forecasting, one-click convert-to-expense, copy-to-budget.
  - `recurring` — Template rules for monthly fixed bills.
  - `insights` — Health score, cashflow projections, trimmable categories, wallet breakdown, budget notifications.
  - `collab` — Splitwise groups (`equal` remainder-safe, `exact`, `percent`, `shares`), greedy minimum-cash-flow debt simplifier, multi-event settlement preview, per-share verify/dispute sync, Event Planner templates (Wedding, Birthday, Ceremonial, Kitty Party, Anniversary, Housewarming, Custom), broadcast notifications, and shareable read-only snapshot reports.
  - `settings` & `backup` — User preferences, theme, currency, full v2 JSON backup export/import/reset.

## Frontend Architecture (`frontend/` — React 19)
- **Build & Styling:** Vite 8 + Tailwind CSS v4 + Spendee × Antigravity liquid-glass theme (dark & light modes).
- **Routing:** `BrowserRouter` in full-stack mode; `HashRouter` on GitHub Pages (`VITE_DEMO_MODE=true`).
- **API Abstraction:** `frontend/src/api/client.js` switches seamlessly between REST (`fetch` with `credentials: 'include'`) and browser-local Promise adapters (`localAdapter.js` + `localCollabAdapter.js`).
- **Testing:**
  - `frontend/tests/` — Vitest + React Testing Library + `@vitest/coverage-v8`
  - `frontend/e2e/` — Playwright Desktop Chrome (`1440×960`) & Mobile iPhone (`390×844`)

## Deployment Architecture
- **Docker Multi-Stage (`Dockerfile`):**
  - Target `pages-build`: compiles `frontend/dist-pages` inside a reproducible container image (used by CI to deploy GitHub Pages).
  - Target `runtime`: slim Node 23 production container serving both NestJS API (`/api/v1/*`) and built React SPA (`frontend/dist`) on port `4000` with healthcheck. Published to **GHCR** (`ghcr.io/njpandey/spendwise`).
- **GitHub Pages:** Serves static HTML/CSS/JS only (cannot run live server containers). CI builds the static bundle inside Docker and deploys it via `actions/deploy-pages`.
