# Testing & CI/CD

## Local Pre-Commit Pipeline
Installed automatically via `npm ci` (`prepare` script sets `git config core.hooksPath .githooks`). Every commit runs:
1. `npm run lint` (ESLint 10 across `frontend/`)
2. `npm run typecheck` (TypeScript across `backend/`)
3. `npm run test:frontend` (Vitest + RTL + v8 coverage thresholds)
4. `npm run test:backend` (Vitest + NestJS + Supertest + v8 coverage thresholds)

## Fast Parallel GitHub Actions Pipeline
Stages 1–5 run **in parallel** on every PR and push to `main`:
1. Lint & Code Quality
2. TypeScript Check
3. Security & Secret Scan (`npm audit --omit=dev --audit-level=high` + tracked DB/secret check)
4. Backend Unit & API Integration Tests (w/ coverage artifact)
5. Frontend React Component Tests (w/ coverage artifact)
6. Build (Full-Stack + Docker `pages-artifact` on `main`)
7. E2E Browser Tests (Playwright Desktop + Mobile with Chromium caching)
8. Docker Runtime Image Build & Push to GHCR (`main` only)
9. Deploy Docker-built artifact to GitHub Pages (`main` only)
10. Post-Deploy Live Smoke Test (`main` only)
