---
name: add-feature-dual-mode
description: >-
  Use this skill when adding or modifying any SpendWise feature, endpoint, or
  data model so full-stack SQLite mode and GitHub Pages static mode stay in 100%
  parity.
---

# Add a Feature with Dual-Mode Parity

Follow these steps whenever introducing or changing a feature:

## 1. Backend (`backend/src/modules/<domain>/`)
1. Add/update schema migrations in `backend/src/db/migrations.ts` (or domain schema module like `collab.schema.ts`).
2. Add Zod request validation in `<domain>.routes.ts` and domain logic in `<domain>.service.ts`.
3. Add Vitest + Supertest integration tests in `backend/test/<domain>.api.test.ts`.

## 2. Frontend API Client & Static Adapter (`frontend/src/api/`)
1. Add the REST method to `frontend/src/api/client.js`.
2. Mirror the **exact same response shape** in `frontend/src/api/localAdapter.js` or `frontend/src/api/localCollabAdapter.js`.
3. **CRITICAL:** Wrap every local response in `Promise.resolve({ data })` — never return a plain object synchronously.
4. Add a Promise-contract test in `frontend/tests/` verifying `typeof res.then === 'function'`.

## 3. UI & E2E
1. Build UI in `frontend/src/pages/` or `frontend/src/components/` using Spendee × Antigravity liquid-glass tokens.
2. Never call `setState` synchronously inside `useEffect`.
3. Update `frontend/e2e/spendwise.spec.ts` to assert the new view renders with zero console/page/network errors and zero horizontal overflow.

## 4. Verify
Run `npm run ci` and confirm all coverage thresholds pass before opening a PR.
