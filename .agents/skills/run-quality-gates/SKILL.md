---
name: run-quality-gates
description: >-
  Use this skill when running linting, typechecking, unit/component tests,
  coverage checks, security audits, or Playwright E2E tests in SpendWise.
---

# Run SpendWise Quality Gates

## Fast Local Gate (Mirrors `.githooks/pre-commit`)
```bash
npm run lint           # ESLint 10 on frontend/
npm run typecheck      # TypeScript check on backend/
npm run test:frontend  # Vitest + RTL + v8 coverage thresholds (65% lines)
npm run test:backend   # Vitest + NestJS + Supertest + v8 coverage thresholds (70% lines)
```

## Build & Audit
```bash
npm run build                          # frontend/dist + backend/dist
npm run build:pages                    # frontend/dist-pages
npm audit --omit=dev --audit-level=high
```

## End-to-End (Desktop + Mobile)
```bash
npm run test:e2e
```
If local Chromium is not installed, open a PR and let CI stage `7. E2E Browser Tests (Desktop + Mobile)` execute against cached Playwright Chromium.

## Interpreting Failures
- **Coverage drop:** Add focused tests in `frontend/tests/` or `backend/test/`; never lower thresholds silently.
- **`react-hooks/set-state-in-effect`:** Defer async calls via `Promise.resolve().then(...)` with cancellation flag.
