# Changelog

All notable changes to **SpendWise** are documented here following [Semantic Versioning](https://semver.org/).

## [2.0.0] - 2026-12-26
### Added
- **TypeScript Modular Monolith Backend** (`server/src/`) with Express 5, Zod 4 validation, Helmet, Compression, and built-in `node:sqlite` (WAL mode, foreign keys, composite indexes, versioned migrations).
- **20 Grouped Categories** across Essentials, Lifestyle, Debt & Fees, Savings & Investments, and Other — plus custom category CRUD.
- **Monthly Budgets & Bills Planner** with liquid wave fill gauges, 50/30/20 Auto-Plan sliders, Copy Last Month, Recurring templates, and atomic Mark-Paid → Expense linking.
- **Smart Insights & Notifications** with Financial Health Score ring, 50/30/20 breakdown, 6-month cashflow trend, interactive What-If savings sliders, Spendee-style threshold alerts (`75%`/`90%`/`100%+`), and upcoming bill notifications.
- **Spendee × Antigravity Liquid Glass UI** with Midnight Slate (dark) and Porcelain Ice (light) themes, `Plus Jakarta Sans` + `Inter` typography, glossy category medallions, Quick-Add drawer with amount presets, smooth-scrolling Wallets strip, day-grouped Timeline, breadcrumbs, pill toggles, and one-click Sample Data.
- **GitHub Free Deployment Adapter** (`src/api/localAdapter.js`) activated via `VITE_DEMO_MODE=true` for interactive GitHub Pages hosting.
- **Testing & CI/CD**: Backend unit/API integration tests (Vitest + Supertest), React component tests (Testing Library + jsdom), Playwright E2E tests (desktop + 390px mobile), Docker build verification, security audit, GitHub Environments deployment, and live post-deploy smoke test.

### Security & Integrity Fixes
- Atomic planned-bill reset when deleting a linked expense.
- Spreadsheet CSV formula injection neutralization (`CWE-1236`).
- Currency-aware formatting and rounding across all recommendation & alert strings.

## [1.0.0] - 2025-12-26
### Added
- Initial client-side React + Vite expense tracker prototype using IndexedDB.
