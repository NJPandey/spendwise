# Antigravity Workspace Customizations (`.agents/`)

This directory configures **Antigravity-native** project rules and progressive-disclosure skills for SpendWise.

## Layout
```text
.agents/
├── README.md
└── skills/
    ├── add-feature-dual-mode/SKILL.md    # SQLite + GitHub Pages parity runbook
    ├── deploy-and-verify/SKILL.md        # PR -> CI -> Docker Pages -> GHCR -> live QA
    ├── run-quality-gates/SKILL.md        # Lint, typecheck, coverage, audit & E2E
    └── security-and-isolation/SKILL.md   # Auth, DB-per-user isolation & secret hygiene
```

## Directory-Based Rules (Always Active per Scope)
- `/AGENTS.md` — Repository-wide architecture invariants & workflow rules.
- `/frontend/AGENTS.md` — React 19, Vite 8, ESLint 10 hooks, dual-mode parity, UI rules.
- `/backend/AGENTS.md` — NestJS 12, `node:sqlite`, physical DB-per-user isolation, Zod validation.

Skills are loaded **on demand** by Antigravity (only their YAML `name` and `description` sit in context by default, keeping agent context lean).
