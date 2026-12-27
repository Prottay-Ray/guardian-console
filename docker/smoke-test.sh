#!/bin/sh
# Starts an image the way a careful operator would: without root, without capabilities and with a read-only
# file system. Checks that it becomes healthy, serves the app with its headers, passes requests on to the
# server with the right address, and stops cleanly.
set -eu

image=${1:?"Usage: docker/smoke-test.sh <image>"}
name=${SMOKE_TEST_NAME:-guardian-console-smoke-test}
server=$name-server

clean_up() {
  docker rm --force --volumes "$name" "$server" "$server-old-address" >/dev/null 2>&1 || true
  docker network rm "$name" >/dev/null 2>&1 || true
}

fail() {
  echo "$1" >&2
  docker logs "$name" 2>&1 | tail -n 50 >&2
  exit 1
}

# Takes more options of "docker run".
start() {
  docker rm --force --volumes "$name" >/dev/null 2>&1 || true
  docker run --detach --name "$name" --network "$name" --read-only --tmpfs /tmp --cap-drop ALL \
    --security-opt no-new-privileges --memory 128m "$@" "$image" >/dev/null
  health=starting
  for _ in $(seq 1 60); do
    health=$(docker inspect --format '{{.State.Health.Status}}' "$name")
    [ "$health" = healthy ] && break
    [ "$(docker inspect --format '{{.State.Running}}' "$name")" = true ] || fail "The console stopped"
    sleep 1
  done
  [ "$health" = healthy ] || fail "The console did not become healthy"
}

# Asks from within a container, with more options of "wget".
get_from() {
  container=$1
  url=$2
  shift 2
  docker exec "$container" wget --quiet --server-response --output-document=- "$@" "$url" 2>&1 || true
}

get() {
  get_from "$name" "http://127.0.0.1:8080$1"
}

contains() {
  grep --quiet --ignore-case --fixed-strings -- "$1"
}

expect() {
  get "$1" | contains "$2" || fail "$1 does not answer with: $2"
}

expect_client() {
  asked_from=$1
  url=$2
  client=$3
  forwarded="198.51.100.1, 203.0.113.9, 10.9.0.4"
  answer=$(get_from "$asked_from" "$url/api/v1/auth/me" --header "X-Forwarded-For: $forwarded")
  echo "$answer" | contains "client=$client;" ||
    fail "The server should see $client and not: $(echo "$answer" | grep client=)"
}

clean_up
trap clean_up EXIT
docker network create "$name" >/dev/null

# Nothing listens at the address of the server, because the app has to load without it.
start --add-host guardian-server:127.0.0.1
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
expect /mcp "502 Bad Gateway"
expect /mcp/oauth/token "502 Bad Gateway"
expect /.well-known/oauth-protected-resource/mcp "502 Bad Gateway"
expect /.well-known/oauth-authorization-server "502 Bad Gateway"
# A page that asks for a decision must not lie in a page of somebody else, and its address stays here.
expect "/connect-agent?request=1" "frame-ancestors 'none'"
expect "/connect-agent?request=1" "Referrer-Policy: no-referrer"
# Somebody who signs in during an outage gets a page of the console. "wget" follows the redirect to it.
sign_in='Location: /sign-in?error=DEPENDENCY_UNAVAILABLE&to='
expect "/api/v1/auth/sso?returnTo=%2Fflows%3Fpage%3D1" "$sign_in%2Fflows%3Fpage%3D1"
expect /api/v1/auth/sso/callback?code=1 "$sign_in"
expect /api/v1/auth/sso/callback?code=1 '<div id="root">'

# Stands in for guardian-server and answers with what it was sent. It takes minutes to send all of /mcp.
start_server() {
  docker run --detach --name "$server" --network "$name" --network-alias short.guardian.test --user root --entrypoint sh "$image" -c '
  padding=$(head -c 3000 /dev/zero | tr "\0" "x")
  cat > /tmp/echo.conf <<END
pid /tmp/echo.pid;
events {}
http {
  server {
    listen 8080;
    location / { return 200 "client=\$http_x_forwarded_for;\n"; }
    location = /mcp/oauth/authorize { return 302 "http://'"$server"':8080/connect-agent?request=1"; }
    location = /mcp {
      default_type text/event-stream;
      limit_rate 60;
      return 200 "token=\$http_authorization; method=\$http_mcp_method; $padding";
    }
  }
}
END
  exec nginx -c /tmp/echo.conf -g "daemon off;"' >/dev/null
}
start_server
server_url=http://$server:8080
address_of() {
  docker inspect --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$1"
}

start --env GUARDIAN_SERVER_URL="$server_url"
expect_client "$name" http://127.0.0.1:8080 127.0.0.1

start_of_answer=$(docker exec "$name" timeout 5 wget --quiet --output-document=- \
  --header "Authorization: Bearer abc" --header "Mcp-Method: tools/call" http://127.0.0.1:8080/mcp || true)
echo "$start_of_answer" | contains "token=Bearer abc; method=tools/call;" ||
  fail "/mcp holds the answer of the server back, or changes the headers"

# As the server wrote it, although it begins with the address that the console uses for the server.
expect /mcp/oauth/authorize "Location: $server_url/connect-agent?request=1"

# Compose creates the container of the server again, for example for an update, and it can get another address.
# Another container takes the old one.
old_address=$(address_of "$server")
docker rm --force --volumes "$server" >/dev/null
docker run --detach --name "$server-old-address" --network "$name" --entrypoint sleep "$image" 600 >/dev/null
start_server
[ "$(address_of "$server")" != "$old_address" ] || fail "The server should have another address"
for _ in $(seq 1 30); do
  get /api/v1/auth/me | contains "client=127.0.0.1;" && break
  sleep 1
done
expect /api/v1/auth/me "client=127.0.0.1;"

# Kubernetes completes a short name with a search domain, which nginx itself does not do.
start --env GUARDIAN_SERVER_URL=http://short:8080 --dns-search guardian.test --dns-option ndots:5
expect /api/v1/auth/me "client=127.0.0.1;"

start --env GUARDIAN_SERVER_URL="$server_url" --env GUARDIAN_TRUSTED_PROXIES="127.0.0.1, 10.9.0.0/16, 2001:db8:1::/64"
expect_client "$name" http://127.0.0.1:8080 203.0.113.9
expect_client "$server" "http://$name:8080" "$(address_of "$server")"

# The same rules as in guardian-server.
check_proxies() {
  docker run --rm --env GUARDIAN_TRUSTED_PROXIES="$1" --entrypoint sh "$image" -c \
    '/docker-entrypoint.d/40-trusted-proxies.sh && cat /tmp/trusted-proxies.conf' 2>&1
}
accept_proxy() {
  check_proxies "$1" | contains "set_real_ip_from $2;" || fail "A trusted proxy is not accepted: $1"
}
accept_proxy 10.0.0.0/9 10.0.0.0/9
accept_proxy ::ffff:10.0.0.0/104 10.0.0.0/8
accept_proxy ::ffff:10.0.0.1 10.0.0.1/32
accept_proxy 2001:DB8:1::/64 2001:db8:1:0:0:0:0:0/64
accept_proxy ::/0 0:0:0:0:0:0:0:0/0
for wrong in example.com 10.0.0 10.0.0.256 010.0.0.1 10.0.0.1:80 10.0.0.0/33 10.0.0.0/ "10.0.0.1," \
  2001::db8::1 2001:db8::/129 ::ffff:10.0.0.0/95 fe80::1%eth0 "10.0.0.1; include /etc/passwd"; do
  if message=$(check_proxies "$wrong"); then
    fail "This is no trusted proxy, but it is accepted: $wrong"
  fi
  echo "$message" | contains "GUARDIAN_TRUSTED_PROXIES: " || fail "Nothing explains what is wrong with: $wrong"
done

docker rm --force --volumes "$name" >/dev/null
if docker run --name "$name" --env GUARDIAN_TRUSTED_PROXIES=10.1.2.3/8 "$image" >/dev/null 2>&1; then
  fail "The console starts with a wrong trusted proxy"
fi
docker logs "$name" 2>&1 | contains "Use 10.0.0.0/8 for the range or 10.1.2.3 for the address" ||
  fail "The console does not say what is wrong with a trusted proxy"

start --add-host guardian-server:127.0.0.1
docker stop --time 20 "$name" >/dev/null
exit_code=$(docker inspect --format '{{.State.ExitCode}}' "$name")
[ "$exit_code" = 0 ] || fail "The console did not stop cleanly: exit code $exit_code"

echo "The image starts, is healthy, serves the app, passes requests on and stops cleanly"
