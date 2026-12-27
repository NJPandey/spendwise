#!/usr/bin/env bash
set -euo pipefail

# SpendWise Turso (libSQL) Setup Script
# Creates a free Turso database, applies the full SpendWise schema,
# mints scoped read-write + read-only tokens, and writes a gitignored .env file.
#
# Usage:
#   bash scripts/setup-turso.sh [db-name]

DB_NAME="${1:-spendwise}"
SCHEMA_FILE="backend/src/db/schema/turso-schema.sql"

if ! command -v turso >/dev/null 2>&1; then
  echo "Turso CLI not found. Install it first:"
  echo "  macOS (Homebrew): brew install tursodatabase/tap/turso"
  echo "  Linux/macOS:      curl -sSfL https://get.tur.so/install.sh | bash"
  exit 1
fi

echo "==> Checking Turso authentication..."
if ! turso auth whoami >/dev/null 2>&1; then
  echo "Please sign in to your free Turso account first:"
  turso auth login
fi

echo "==> Creating Turso database '${DB_NAME}' (skipped if it already exists)..."
turso db create "${DB_NAME}" || true

echo "==> Applying SpendWise schema (${SCHEMA_FILE})..."
turso db shell "${DB_NAME}" < "${SCHEMA_FILE}"

DB_URL="$(turso db show "${DB_NAME}" --url)"
RW_TOKEN="$(turso db tokens create "${DB_NAME}")"
RO_TOKEN="$(turso db tokens create "${DB_NAME}" --read-only)"

echo "==> Writing gitignored .env file (backing up existing .env to .env.bak if present)..."
if [ -f .env ]; then
  cp .env .env.bak
fi

cat > .env <<EOF
NODE_ENV=development
PORT=4000
CORS_ORIGIN=http://localhost:5173,http://127.0.0.1:5173
DB_DRIVER=turso
DB_PATH=./data/spendwise.db
TURSO_DATABASE_URL=${DB_URL}
TURSO_AUTH_TOKEN=${RW_TOKEN}
TURSO_AUTH_TOKEN_RO=${RO_TOKEN}
EOF
chmod 600 .env

echo ""
echo "Turso setup complete!"
echo "  Database URL : ${DB_URL}"
echo "  Credentials  : written securely to .env (chmod 600, gitignored)"
echo "  View data    : turso db shell ${DB_NAME}"
echo "  Web console  : https://turso.tech/app"
echo ""
echo "To add these as GitHub Actions secrets (never commit tokens):"
echo "  gh secret set TURSO_DATABASE_URL --body \"${DB_URL}\""
echo "  gh secret set TURSO_AUTH_TOKEN   --body \"<paste-from-.env>\""
echo "  gh secret set TURSO_AUTH_TOKEN_RO --body \"<paste-from-.env>\""
