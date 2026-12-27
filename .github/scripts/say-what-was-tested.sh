#!/usr/bin/env bash
# Writes into the summary of a release whether the end-to-end tests ran. Pass "true" only when all of them passed.
set -euo pipefail

if [[ "${1:-}" == true ]]; then
  echo "All end-to-end tests passed." >>"${GITHUB_STEP_SUMMARY:-/dev/stdout}"
  exit
fi
echo "::warning title=The end-to-end tests did not run::This release goes out without them, because guardian-server cannot be read."
cat >>"${GITHUB_STEP_SUMMARY:-/dev/stdout}" <<END
> [!WARNING]
> **The end-to-end tests did not run for this release.** This workflow cannot read guardian-server, so nobody tested
> here that the console works with it. Run them on your computer as docs/testing.md says, or add the secret
> \`GUARDIAN_SERVER_TOKEN\` before the next release.
END
