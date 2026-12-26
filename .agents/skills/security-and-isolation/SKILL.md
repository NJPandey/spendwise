---
name: security-and-isolation
description: >-
  Use this skill when modifying authentication, sessions, multi-user SQLite
  database routing, collaborative sharing, Excel/CSV import-export, or security
  policies in SpendWise.
---

# Security & Multi-Tenant Isolation Checklist

## Authentication & Sessions (`backend/src/modules/auth/`)
- Hash passwords with `scrypt` + 16-byte random salt; verify with `crypto.timingSafeEqual`.
- Generate 32-byte CSPRNG session tokens; store only SHA-256 hashes in SQLite.
- Issue cookies as `HttpOnly; SameSite=Lax` (and `Secure` in production HTTPS).
- Invalidate other sessions on password change.

## Tenant Database Isolation (`backend/src/app.ts`)
- Never let a signed-in user read `spendwise-demo.db` or another user's `data/users/<id>.db`.
- Ignore `X-SpendWise-Mode: demo` headers when a valid session token is present.
- Public shareable reports (`/api/v1/reports/public/:token`) must return 404 when revoked or expired, and never expose private user credentials or unrelated tables.

## Export & Secret Hygiene
- Sanitize CSV/Excel cell strings starting with `=`, `+`, `-`, `@`, `\t`, or `\r` to prevent formula injection.
- Confirm zero tracked secrets/DB files (`git ls-files | grep -E '\.(env|db|db-wal|db-shm|pem|key)$'`).
- Confirm `npm audit --omit=dev --audit-level=high` reports 0 vulnerabilities.
