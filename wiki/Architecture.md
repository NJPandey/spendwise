# Architecture

SpendWise uses an **npm workspaces monorepo** separating `frontend/` (**React 19 + Vite 8 + Tailwind CSS v4**) and `backend/` (**NestJS 12 + TypeScript + `node:sqlite`**).

## Data Isolation Model
- **Authentication DB (`spendwise-auth.db`):** Users (`scrypt` + 16-byte salt) and SHA-256 hashed session tokens.
- **Per-User DB (`data/users/<userId>.db`):** Physically isolated SQLite database for each signed-in user's expenses, budgets, future plans, recurring items, categories, and settings.
- **Guest Walkthrough DB (`spendwise-demo.db`):** Seeded sample workspace served only to unauthenticated visitors.
- **Shared Collab DB (`spendwise-collab.db`):** Multi-user Splitwise groups, Event Plans, Broadcast Notifications, and Shareable Reports.

## Dual-Mode Frontend Parity
- Full-stack mode calls `/api/v1/*` via `frontend/src/api/client.js`.
- GitHub Pages static mode uses `frontend/src/api/localAdapter.js` and `frontend/src/api/localCollabAdapter.js`, both returning Promises (`Promise.resolve({ data })`) for 100% behavioral parity.
