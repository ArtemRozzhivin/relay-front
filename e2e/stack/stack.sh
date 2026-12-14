#!/usr/bin/env bash
# The Relay stack the e2e suite runs against (compose.yml), for CI and for a developer.
#
#   e2e/stack/stack.sh up                      start it (builds relay-api's images if missing) and wait
#   e2e/stack/stack.sh admin EMAIL PASSWORD    register an account and promote it to ADMIN
#   e2e/stack/stack.sh logs                    the API's, the worker's and the setup steps' logs
#   e2e/stack/stack.sh down                    stop it and remove its containers
#
# RELAY_API_DIR names the relay-api checkout (default ../relay-api beside this repo).
# Beside a running dev stack, move the ports it holds:
#   E2E_PG_PORT      Postgres (5432)
#   E2E_REDIS_PORT   Redis (6379)
#   E2E_S3_PORT      the S3 store (9000)
#   E2E_API_PORT     the API (3000); the dashboard's NEXT_PUBLIC_API_URL must name the same port
#                    (restart or rebuild the dashboard; the suite reads the same value)
#   E2E_APP_ORIGINS  the dashboard origins the API and the bucket accept, comma-separated
#                    (http://localhost:3001); set it when the dashboard runs elsewhere
# E2E_BIND_HOST is the address Postgres, Redis and the S3 store listen on (127.0.0.1). On Docker
# Desktop, if the stack doesn't answer from the Mac, set E2E_BIND_HOST=0.0.0.0, on a trusted
# network only: Docker Desktop may forward those ports to your network, and Redis has no password.
# On a Linux host keep the default. The API listens on every interface (relay-api has no host
# setting): keep the stack off untrusted networks.
set -euo pipefail

cd "$(dirname "$0")"

compose() {
	docker compose --file compose.yml "$@"
}

json_string() {
	printf '"%s"' "$(printf '%s' "$1" | sed 's/[\\"]/\\&/g')"
}

api_url="http://localhost:${E2E_API_PORT:-3000}"

case "${1:-}" in
up)
	compose up --detach --wait --wait-timeout 300
	;;
admin)
	email="${2:?usage: stack.sh admin EMAIL PASSWORD}"
	password="${3:?usage: stack.sh admin EMAIL PASSWORD}"
	# json_string escapes quotes and backslashes only; control characters would still break the JSON.
	if [[ $email$password == *[[:cntrl:]]* ]]; then
		echo 'EMAIL and PASSWORD must not hold control characters' >&2
		exit 2
	fi
	printf '{"email":%s,"password":%s}' "$(json_string "$email")" "$(json_string "$password")" |
		curl --fail-with-body --silent --show-error --output /dev/null \
			--request POST "$api_url/auth/register" \
			--header 'Content-Type: application/json' \
			--data-binary @-
	# Roles are given by SQL only: the API has no route that makes an admin. psql quotes :'email'.
	promoted="$(compose exec -T postgres psql --username relay --dbname relay \
		--port "${E2E_PG_PORT:-5432}" --quiet --tuples-only --no-align --set ON_ERROR_STOP=1 \
		--set email="$email" <<-'SQL'
			UPDATE "User" SET role = 'ADMIN' WHERE email = lower(:'email') RETURNING id;
		SQL
	)"
	if [ -z "$promoted" ]; then
		echo "No account $email to promote" >&2
		exit 1
	fi
	echo "Promoted $email to ADMIN"
	;;
logs)
	compose logs --no-color --timestamps migrate bucket api worker
	;;
down)
	compose down --volumes --remove-orphans
	;;
*)
	awk 'NR > 1 && !/^#/ { exit } NR > 1' "${0##*/}" >&2
	exit 2
	;;
esac
