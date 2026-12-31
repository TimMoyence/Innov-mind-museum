#!/usr/bin/env bash
set -euo pipefail

IMAGE="${1:?usage: smoke-image-cache.sh <docker image>}"
ARTWORK='/_next/image?url=%2Fimages%2Foeuvres%2Farnolfini-portrait.webp&w=1080&q=75'

CONTAINER="$(docker run -d -p 127.0.0.1::3001 "$IMAGE")"
trap 'docker rm -f "$CONTAINER" >/dev/null' EXIT
BASE_URL="http://$(docker port "$CONTAINER" 3001/tcp | head -1)"

fail() {
  echo "FAIL: $1"
  exit 1
}

curl -sf --retry 30 --retry-delay 1 --retry-all-errors -o /dev/null "${BASE_URL}/robots.txt" ||
  fail "the site did not start"

cache_status() {
  curl -sf -o /dev/null -D - -H 'Accept: image/avif' "${BASE_URL}${ARTWORK}" |
    tr -d '\r' | awk 'tolower($1) == "x-nextjs-cache:" { print $2 }'
}

can_write() {
  docker exec "$CONTAINER" sh -c "touch '$1/smoke' 2>/dev/null"
}

FIRST="$(cache_status)"
SECOND="$(cache_status)"
[ "$FIRST" = "MISS" ] || fail "first request expected MISS, got '${FIRST}'"
[ "$SECOND" = "HIT" ] || fail "second request expected HIT, got '${SECOND}'"

LOGS="$(docker logs "$CONTAINER" 2>&1)"
case "$LOGS" in *EACCES*) fail "the site logs a refused write" ;; esac

can_write /app/.next/cache || fail "/app/.next/cache is not writable"
for folder in /app /app/public /app/.next /app/.next/server; do
  if can_write "$folder"; then fail "${folder} is writable"; fi
done

echo "Optimized images are served from the cache on the second request."
