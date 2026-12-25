#!/usr/bin/env bash
# Starts the server for the end-to-end tests, with an empty database. Pass "email" for a server that
# sends emails, or "sso" for one with single sign-on. The secrets are new each time and stay in a file
# that Git ignores.
set -euo pipefail
cd "$(dirname "$0")"

kind="${1:-}"
email=false
[[ "$kind" == email ]] && email=true

cat >.env <<END
GUARDIAN_MASTER_KEY=$(openssl rand -base64 32)
GUARDIAN_DB_PASSWORD=$(openssl rand -hex 16)
GUARDIAN_BOOTSTRAP_ADMIN_EMAIL=admin@example.test
GUARDIAN_BOOTSTRAP_ADMIN_PASSWORD=$(openssl rand -hex 16)
GUARDIAN_SMTP_ENABLED=$email
END

files=(--file compose.yaml)
if [[ "$kind" == sso ]]; then
  cat >>.env <<END
E2E_KEYCLOAK_URL=http://localhost:${E2E_KEYCLOAK_PORT:-8180}
E2E_KEYCLOAK_SECRET=$(openssl rand -hex 16)
END
  files+=(--file sso.yaml)
fi

docker compose "${files[@]}" down --volumes --remove-orphans
docker compose "${files[@]}" up --wait
