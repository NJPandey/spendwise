# SpendWise Backend Rules (`backend/`)

These rules are automatically loaded whenever working inside `backend/`.

- **Stack:** NestJS 12 (`@nestjs/core`, `@nestjs/platform-express`), TypeScript, Express 5, Zod 4, `node:sqlite`.
- **Physical Database-Per-User Isolation (Non-Negotiable):**
  - Authenticated users ALWAYS route to `data/users/<userId>.db` — ignore any `X-SpendWise-Mode: demo` header for signed-in sessions.
  - Unauthenticated guests default to `spendwise-demo.db`.
  - Shared multi-user entities (Splitwise, Event Planner, Broadcast Notifications, Shareable Reports) live in central `spendwise-collab.db` (guests use `spendwise-collab-demo.db`).
  - Public share link reads (`GET /api/v1/reports/public/:token`) MUST search `collabDb` first, then fall back to `collabDemoDb`.
- **Security & Validation:**
  - Validate every mutation body/query with Zod schemas.
  - Passwords use `scrypt` + 16-byte random salt + `crypto.timingSafeEqual`.
  - Session tokens are 32-byte CSPRNG tokens stored SHA-256 hashed in SQLite and served as `HttpOnly; SameSite=Lax` cookies.
  - Never commit or delete user `*.db`, `*.db-wal`, `*.db-shm`, `.env`, `*.pem`, or `*.key` files.
- **Testing & Coverage:**
  - Place unit/API tests in `backend/test/` (Vitest + `@nestjs/testing` + Supertest).
  - Keep coverage above thresholds defined in `backend/vitest.config.ts` (`statements: 70, branches: 55, functions: 65, lines: 70`).
