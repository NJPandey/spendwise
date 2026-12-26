# SpendWise Frontend Rules (`frontend/`)

These rules are automatically loaded whenever working inside `frontend/`.

- **Stack:** React 19, Vite 8, Tailwind CSS v4, React Router 7, Recharts 3, Lucide React.
- **Dual-Mode API Parity (Mandatory):**
  - Every API method in `src/api/client.js` **MUST** have a matching method in `src/api/localAdapter.js` or `src/api/localCollabAdapter.js`.
  - All local adapter helpers **MUST** return `Promise.resolve({ data })` — never plain synchronous objects (components use `.then()` and `await`).
- **ESLint 10 + `react-hooks/set-state-in-effect`:**
  - Never call `setState` synchronously inside `useEffect`. Use `Promise.resolve().then(...)` with a `let cancelled = false` guard, or `key`-based remounts for modals/drawers.
- **UI & Chart Conventions:**
  - `Button` sizes: `sm | md | lg | icon` (no `xs`).
  - `SegmentedControl` sizes: `sm | md` (no `xs`).
  - Recharts series: always pass `isAnimationActive={false}` for instant rendering and deterministic E2E tests.
  - Ensure zero horizontal overflow at mobile `390×844` and desktop `1440×960`.
- **Testing & Coverage:**
  - Place unit/component tests in `frontend/tests/` (Vitest + React Testing Library) and E2E specs in `frontend/e2e/` (Playwright).
  - Keep coverage above thresholds defined in `frontend/vitest.config.ts` (`statements: 65, branches: 55, functions: 60, lines: 65`).
