# Security Policy

## Supported Versions

| Version | Supported |
| ------- | --------- |
| `2.x`   | Yes       |
| `< 2.0` | No        |

## Reporting a Vulnerability
Please **do not** open a public GitHub issue for security vulnerabilities.
Use **GitHub Security Advisories** (Repository → Security → Advisories → Report a vulnerability) or contact the repository maintainer directly.

We aim to acknowledge reports within **48 hours** and provide a remediation timeline within **7 days**.

## Security Controls Built Into SpendWise
- **Password Storage:** `scrypt` with 16-byte random per-user salt and constant-time verification (`crypto.timingSafeEqual`).
- **Session Tokens:** 32-byte CSPRNG tokens stored hashed (SHA-256) in SQLite; delivered via `HttpOnly; SameSite=Lax` cookies (`sw_session`).
- **Tenant Isolation:** Signed-in users receive physically separate SQLite databases (`data/users/<userId>.db`). Demo bypass headers are ignored for authenticated sessions.
- **HTTP Hardening:** Helmet security headers, strict CORS configuration, Zod schema validation on all mutation routes, and CSV/Excel formula injection sanitization (`safeText`).
- **Supply Chain & CI:** Automated `npm audit --omit=dev --audit-level=high`, tracked secret/DB file scan, GitHub Secret Scanning + Push Protection, and Dependabot alerts/updates.
