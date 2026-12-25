#!/usr/bin/env bash
# Starts the server for the end-to-end tests, with an empty database. Pass "email" for a server that
# sends emails. The secrets are new each time and stay in a file that Git ignores.
set -euo pipefail
cd "$(dirname "$0")"

email=false
[[ "${1:-}" == email ]] && email=true

cat >.env <<END
GUARDIAN_MASTER_KEY=$(openssl rand -base64 32)
GUARDIAN_DB_PASSWORD=$(openssl rand -hex 16)
GUARDIAN_BOOTSTRAP_ADMIN_EMAIL=admin@example.test
GUARDIAN_BOOTSTRAP_ADMIN_PASSWORD=$(openssl rand -hex 16)
GUARDIAN_SMTP_ENABLED=$email
END

docker compose down --volumes
docker compose up --wait
