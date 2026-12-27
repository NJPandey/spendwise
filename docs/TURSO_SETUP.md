# SpendWise Turso (libSQL) Cloud Database Setup Guide

SpendWise uses a **pluggable `DbClient` driver layer** (`backend/src/db/database.interface.ts`) so you can run:
- **Local SQLite (`DB_DRIVER=sqlite`)** — default for offline dev and automated tests.
- **Turso / libSQL (`DB_DRIVER=turso`)** — forever-free cloud SQLite (**5 GB storage, 500M reads/mo, 10M writes/mo, no credit card, no inactivity pause**).
- **PostgreSQL (`DB_DRIVER=postgres`)** — reserved slot for future Neon / Supabase / RDS migration without changing service/controller logic.

---

## 1. Create Your Free Turso Database (One-Time)

1. Install the Turso CLI:
   ```bash
   brew install tursodatabase/tap/turso
   ```
2. Run the automated setup script from the repo root:
   ```bash
   bash scripts/setup-turso.sh spendwise
   ```
   This script will:
   - Prompt you to sign in to your free Turso account (`turso auth login`).
   - Create the `spendwise` database.
   - Apply the complete idempotent schema (`backend/src/db/schema/turso-schema.sql` — 23 tables covering personal expenses, budgets, forecasts, auth/sessions, Splitwise, Event Planner, notifications, and shared reports).
   - Mint a scoped **read-write** token (`TURSO_AUTH_TOKEN`) and a **read-only** token (`TURSO_AUTH_TOKEN_RO`).
   - Write all values to a gitignored `.env` file (`chmod 600`).

---

## 2. Migrate Existing Local SQLite Data to Turso

If you already have data in `data/spendwise.db`, export and load it straight into Turso:

```bash
sqlite3 data/spendwise.db .dump | grep -v "PRAGMA foreign_keys" | turso db shell spendwise
```

*(Or import/export directly from the SpendWise **Settings → Backup / Excel Export** screens.)*

---

## 3. How to Access & Inspect Your Data Anytime

- **Turso CLI SQL Shell:**
  ```bash
  turso db shell spendwise
  ```
- **Turso Web Studio / Dashboard:** https://turso.tech/app
- **SpendWise NestJS API Introspection Endpoints** *(tokens are always masked)*:
  - `GET /api/v1/database/status` — active driver, dialect, endpoint, masked token status
  - `GET /api/v1/database/health` — live `SELECT 1` latency check
  - `GET /api/v1/database/schema` — list of all 23 schema tables & DDL size
  - Interactive Swagger UI: `http://localhost:4000/api/docs`

---

## 4. Enterprise Security & Secrets Best Practices

- **Never commit `.env`, `*.db`, or Turso tokens** to git (all are in `.gitignore`).
- **Store production tokens in GitHub Secrets / your cloud host env vars:**
  ```bash
  gh secret set TURSO_DATABASE_URL --body "libsql://spendwise-<org>.turso.io"
  gh secret set TURSO_AUTH_TOKEN   --body "<from-.env>"
  gh secret set TURSO_AUTH_TOKEN_RO --body "<from-.env>"
  ```
- **User passwords** inside the `users` table are always hashed with per-user salted **scrypt** (`backend/src/modules/auth/auth.crypto.ts`) and session tokens are stored strictly as SHA-256 hashes.
- **Browser Direct-to-Turso Warning:** `frontend/src/api/tursoClient.js` lets a private/self-hosted browser app talk directly to Turso's HTTP v2 Pipeline API. **Never** set `VITE_TURSO_AUTH_TOKEN` on a public static build like GitHub Pages — anyone inspecting the JS bundle could read/modify the database. Use the NestJS backend for public multi-user production traffic.
- **Token Rotation:**
  ```bash
  turso db tokens invalidate spendwise
  turso db tokens create spendwise
  ```

---

## 5. Scaling to Postgres (Neon / Supabase / RDS) Later

1. Implement `PostgresDriver implements DbClient` in `backend/src/db/drivers/postgres.driver.ts`.
2. Register it in `backend/src/db/drivers/driver.factory.ts`.
3. Set `DB_DRIVER=postgres` and `DATABASE_URL=postgresql://...` — controllers and services stay decoupled from the database engine.
