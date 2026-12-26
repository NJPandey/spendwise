# Contributing to SpendWise

Thanks for contributing! Please follow these lightweight standards to keep `main` fast, clean, and reliable.

## Quick Setup
```bash
npm ci                    # Installs workspaces & enables .githooks/pre-commit
npm run dev               # Starts NestJS backend (:4000) + React frontend (:5173)
```

## Pull Request Workflow
1. Create a feature branch from `main` (e.g., `feat/my-feature` or `fix/bug-name`).
2. Make focused changes with tests inside `frontend/tests/` and/or `backend/test/`.
3. Commit — the local `.githooks/pre-commit` hook automatically runs:
   - Frontend ESLint
   - Backend TypeScript typecheck
   - Frontend tests with coverage thresholds
   - Backend tests with coverage thresholds
4. Open a PR against `main`. All required CI checks (including Playwright Desktop + Mobile E2E) must pass before merging.

## Repository Standards
- **Dual-Mode Parity:** Any change to `frontend/src/api/client.js` must also update `localAdapter.js` / `localCollabAdapter.js` returning Promises (`Promise.resolve({ data })`).
- **Coverage Thresholds:** Keep both frontend and backend coverage above the configured thresholds in their respective `vitest.config.ts` files.
- **Docs:** Update `README.md`, `ARCHITECTURE.md`, `AGENTS.md`, or `wiki/` when adding new modules or changing architecture.
