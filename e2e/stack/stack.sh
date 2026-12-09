#!/usr/bin/env bash
# The Relay stack the e2e suite runs against (compose.yml), for CI and for a developer.
#
#   e2e/stack/stack.sh up                      start it (builds relay-api's images if missing) and wait
#   e2e/stack/stack.sh admin EMAIL PASSWORD    register an account and promote it to ADMIN
#   e2e/stack/stack.sh logs                    the API's, the worker's and the setup steps' logs
#   e2e/stack/stack.sh down                    stop it and remove its containers
#
# RELAY_API_DIR names the relay-api checkout (default ../relay-api beside this repo). The
# E2E_*_PORT variables and E2E_APP_ORIGINS move it off ports a running dev stack holds.
set -euo pipefail

cd "$(dirname "$0")"

compose() {
	docker compose --file compose.yml "$@"
}

api_url="http://localhost:${E2E_API_PORT:-3000}"

case "${1:-}" in
up)
	compose up --detach --wait --wait-timeout 300
	;;
admin)
	email="${2:?usage: stack.sh admin EMAIL PASSWORD}"
	password="${3:?usage: stack.sh admin EMAIL PASSWORD}"
	curl --fail-with-body --silent --show-error --output /dev/null \
		--request POST "$api_url/auth/register" \
		--header 'Content-Type: application/json' \
		--data "{\"email\":\"$email\",\"password\":\"$password\"}"
	# Roles are given by SQL only: the API has no route that makes an admin.
	promoted="$(compose exec -T postgres psql --username relay --dbname relay \
		--port "${E2E_PG_PORT:-5432}" --quiet --tuples-only --no-align --set ON_ERROR_STOP=1 \
		--command "UPDATE \"User\" SET role = 'ADMIN' WHERE email = lower('$email') RETURNING id;")"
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
	sed -n '2,10p' "$0" >&2
	exit 2
	;;
esac
