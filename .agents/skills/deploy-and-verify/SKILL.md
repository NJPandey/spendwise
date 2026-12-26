---
name: deploy-and-verify
description: >-
  Use this skill when shipping changes through a Pull Request, monitoring CI/CD,
  publishing the GHCR Docker image, deploying GitHub Pages, or verifying the
  live site in a browser.
---

# Deploy and Verify SpendWise

## 1. Branch & PR Workflow
1. Branch from latest `main` (`feat/...`, `fix/...`, `chore/...`, `refactor/...`).
2. Commit cleanly — `.githooks/pre-commit` enforces lint, typecheck, and coverage tests.
3. Push branch and open a PR against `main` via `gh pr create`.
4. Wait for all 7 required PR checks to pass (Stages 1–7). Never weaken `Protect main`.
5. Squash-merge (`gh pr merge <num> --squash --delete-branch`) and sync local `main`.

## 2. Production Pipeline Verification (`main`)
Verify all 10 stages succeed:
- Stages 1–5: Parallel Lint, TypeScript, Security, Backend Coverage, Frontend Coverage
- Stage 6: Full-Stack Build + Docker `pages-artifact` build
- Stage 7: Playwright E2E (Desktop + Mobile)
- Stage 8: Full-Stack NestJS + React Docker image pushed to `ghcr.io/njpandey/spendwise:latest` (lowercase tag required!)
- Stage 9: GitHub Pages deploy (`https://njpandey.github.io/spendwise/`)
- Stage 10: Post-deploy HTTP 200 smoke test

## 3. Live Browser Verification
After deployment, open `https://njpandey.github.io/spendwise/` and confirm:
- Overview, Budgets, Future Plan, Splitwise, Events, Timeline, Insights all render cleanly.
- Zero console errors, zero page errors, zero HTTP `>= 400` network responses.
- Hard refresh if a stale cached `index.html` appears.
