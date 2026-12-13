#!/usr/bin/env bash
set -euo pipefail

host=127.0.0.1
port=${PORT:-3000}
url="http://$host:$port"
log=$(mktemp)
server_pid=

cleanup() {
  local status=$?
  if [[ -n "$server_pid" ]]; then
    kill "$server_pid" 2>/dev/null || true
    wait "$server_pid" 2>/dev/null || true
  fi
  printf '\n--- Log do servidor ProjectHub ---\n'
  cat "$log"
  rm -f "$log" "${report:-}"
  exit "$status"
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

HOST="$host" PORT="$port" node server.mjs >"$log" 2>&1 &
server_pid=$!

ready=false
for attempt in {1..30}; do
  if ! kill -0 "$server_pid" 2>/dev/null; then
    printf 'O servidor encerrou antes de responder em %s.\n' "$url" >&2
    exit 1
  fi
  # Exige o anúncio do processo iniciado aqui, mesmo que a porta já responda.
  if grep -Fxq "ProjectHub em $url" "$log" &&
     curl --noproxy '*' --fail --silent --max-time 1 "$url/" -o /dev/null; then
    ready=true
    break
  fi
  sleep 1
done

if [[ "$ready" != true ]]; then
  printf 'O servidor não ficou disponível em %s.\n' "$url" >&2
  exit 1
fi

printf 'Servidor disponível em %s\n' "$url"
report=$(mktemp)
PROJECTHUB_URL="$url" python -B scripts/ci/run-chromium.py "$report"
node scripts/ci/check-results.mjs chromium "$report"
