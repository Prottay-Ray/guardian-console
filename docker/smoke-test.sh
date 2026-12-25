#!/bin/sh
# Starts an image the way a careful operator would: without root, without capabilities and with a read-only
# file system. Checks that it becomes healthy, serves the app with its headers, and stops cleanly.
set -eu

image=${1:?"Usage: docker/smoke-test.sh <image>"}
name=${SMOKE_TEST_NAME:-guardian-console-smoke-test}

clean_up() {
  docker rm --force --volumes "$name" >/dev/null 2>&1 || true
}

fail() {
  echo "$1" >&2
  docker logs "$name" 2>&1 | tail -n 50 >&2
  exit 1
}

get() {
  docker exec "$name" wget --quiet --server-response --output-document=- "http://127.0.0.1:8080$1" 2>&1 || true
}

expect() {
  get "$1" | grep --quiet --ignore-case --fixed-strings -- "$2" || fail "$1 does not answer with: $2"
}

clean_up
trap clean_up EXIT

# Nothing listens at the address of the server, because the app has to load without it.
docker run --detach --name "$name" --read-only --tmpfs /tmp --cap-drop ALL \
  --security-opt no-new-privileges --memory 128m --add-host guardian-server:127.0.0.1 "$image" >/dev/null

health=starting
for _ in $(seq 1 60); do
  health=$(docker inspect --format '{{.State.Health.Status}}' "$name")
  [ "$health" = healthy ] && break
  [ "$(docker inspect --format '{{.State.Running}}' "$name")" = true ] || fail "The console stopped"
  sleep 1
done
[ "$health" = healthy ] || fail "The console did not become healthy"
[ "$(docker exec "$name" id -u)" != 0 ] || fail "The console runs as root"

for path in / /flows/1; do
  expect "$path" '<div id="root">'
  expect "$path" "Content-Security-Policy: default-src 'none'"
  expect "$path" "X-Content-Type-Options: nosniff"
  expect "$path" "Cache-Control: no-cache"
done
asset=$(get / | grep -o '/assets/[^"]*\.js' | head -n 1)
expect "$asset" "immutable"
expect "$asset" "X-Content-Type-Options: nosniff"
expect /assets/missing.js "404 Not Found"
expect /api/v1/auth/me "502 Bad Gateway"

docker stop --time 20 "$name" >/dev/null
exit_code=$(docker inspect --format '{{.State.ExitCode}}' "$name")
[ "$exit_code" = 0 ] || fail "The console did not stop cleanly: exit code $exit_code"

echo "The image starts, is healthy, serves the app and stops cleanly"
