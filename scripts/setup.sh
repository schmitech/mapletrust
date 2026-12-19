#!/usr/bin/env bash
# Verify prerequisites and create .env with locally generated credentials.
set -euo pipefail
cd "$(dirname "$0")/.."

need() { command -v "$1" >/dev/null 2>&1 || { echo "✗ $1 is required but not installed." >&2; exit 1; }; }
need docker
need openssl
docker compose version >/dev/null 2>&1 || { echo "✗ Docker Compose v2 is required." >&2; exit 1; }
docker info >/dev/null 2>&1 || { echo "✗ The Docker daemon is not running." >&2; exit 1; }
echo "✓ Docker $(docker version --format '{{.Server.Version}}') with Compose $(docker compose version --short)"

if [ -f .env ]; then
  echo "✓ .env already exists — keeping existing credentials (delete it and re-run to regenerate)."
  exit 0
fi

rand() { openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
# Satisfies the application password policy: upper, lower, digit and symbol.
password() { echo "Mt-$(rand 14)-7q"; }

cp .env.example .env
sed_inplace() { if sed --version >/dev/null 2>&1; then sed -i "$@"; else sed -i '' "$@"; fi; }
sed_inplace "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(rand 32)|" .env
sed_inplace "s|^DEMO_CUSTOMER_PASSWORD=.*|DEMO_CUSTOMER_PASSWORD=$(password)|" .env
sed_inplace "s|^DEMO_ADMIN_PASSWORD=.*|DEMO_ADMIN_PASSWORD=$(password)|" .env
sed_inplace "s|^OBSERVABILITY_PASSWORD=.*|OBSERVABILITY_PASSWORD=$(password)|" .env
chmod 600 .env
echo "✓ Created .env with locally generated credentials. Run 'make credentials' to view them."
