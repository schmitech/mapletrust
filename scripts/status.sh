#!/usr/bin/env bash
# Verify that the public endpoints respond. Usage: status.sh HOST WEB_PORT OBS_PORT
set -uo pipefail
host="${1:-127.0.0.1}" web="${2:-8080}" obs="${3:-3001}"
check() {
  local name="$1" url="$2" code
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$url" || true)
  if [[ "$code" =~ ^2 ]]; then printf "  \033[32m✓\033[0m %-26s %s (%s)\n" "$name" "$url" "$code"
  else printf "  \033[31m✗\033[0m %-26s %s (%s)\n" "$name" "$url" "${code:-no response}"; fail=1; fi
}
fail=0
echo "Application availability:"
check "Banking application" "http://$host:$web/"
check "API health" "http://$host:$web/health"
check "API documentation" "http://$host:$web/docs"
check "Observability dashboard" "http://$host:$obs/"
exit $fail
