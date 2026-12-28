#!/usr/bin/env bash
# Finds out whether this workflow can read the server that the tests need. It uses the token in
# GH_TOKEN, and writes "available=true" or "available=false" for the next steps.
# HAS_OWN_TOKEN is "true" when someone set up a token for the server.
set -euo pipefail

repository="${SERVER_REPOSITORY:-Prottay-Ray/guardian-server}"
commit="$(cat "$(dirname "$0")/commit")"
answer="$(gh api --include "repos/$repository/commits/$commit" 2>/dev/null || true)"
status="$(head -n 1 <<<"$answer" | cut -d ' ' -f 2)"

if [[ "$status" == 200 ]]; then
  echo "available=true" >>"${GITHUB_OUTPUT:-/dev/stdout}"
elif [[ "$status" == 404 && "${HAS_OWN_TOKEN:-false}" != true ]]; then
  reason="Skipped: GitHub does not show $repository to this workflow. It needs no token while that repository is public. For a private one, add a token with read access to its contents as the secret GUARDIAN_SERVER_TOKEN."
  echo "available=false" >>"${GITHUB_OUTPUT:-/dev/stdout}"
  echo "::notice title=End-to-end tests were skipped::$reason"
  echo "$reason" >>"${GITHUB_STEP_SUMMARY:-/dev/null}"
else
  # A token that expired must not look like tests that nobody set up.
  echo "::error title=The server cannot be read::GitHub answered ${status:-nothing} for commit $commit of $repository. Check the secret GUARDIAN_SERVER_TOKEN and the commit in e2e/server/commit."
  exit 1
fi
