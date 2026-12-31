#!/usr/bin/env bash
set -euo pipefail

IMAGE="${1:?usage: smoke-image-cache.sh <docker image>}"
ARTWORK='/_next/image?url=%2Fimages%2Foeuvres%2Farnolfini-portrait.webp&w=1080&q=75'
NEIGHBOUR='/_next/image?url=%2Fimages%2Foeuvres%2Fnight-watch.webp&w=828&q=75'
JOINED='/_next/image?url=%2Fimages%2Foeuvres%2Fliberty-leading-the-people.webp&w=256&q=75'
FACADE='/_next/image?url=%2Fimages%2Fvisite%2Fuffizi.webp&w=1920&q=75'
PAINTING='/images/oeuvres/night-watch-visite.webp'

CONTAINER="$(docker run -d -p 127.0.0.1::3001 "$IMAGE")"
trap 'docker rm -f "$CONTAINER" >/dev/null' EXIT
BASE_URL="http://$(docker port "$CONTAINER" 3001/tcp | head -1)"

fail() {
  echo "FAIL: $1"
  exit 1
}

curl -sf --retry 30 --retry-delay 1 --retry-all-errors -o /dev/null "${BASE_URL}/robots.txt" ||
  fail "the site did not start"

headers_of() {
  curl -sf -o /dev/null -D - -H 'Accept: image/avif' "${BASE_URL}$1" | tr -d '\r'
}

header() {
  awk -v name="$1:" 'tolower($1) == name { $1 = ""; print substr($0, 2) }'
}

can_write() {
  docker exec "$CONTAINER" sh -c "touch '$1/smoke' 2>/dev/null"
}

for address in "$ARTWORK" "$NEIGHBOUR" "$JOINED" "$FACADE"; do
  ANSWER="$(headers_of "$address")" || fail "${address} is not served"
  STATUS="$(header x-nextjs-cache <<<"$ANSWER")"
  TYPE="$(header content-type <<<"$ANSWER")"
  KEPT="$(header cache-control <<<"$ANSWER")"
  [ "$STATUS" = "HIT" ] || fail "first request for ${address} expected HIT, got '${STATUS}'"
  [ "$TYPE" = "image/avif" ] || fail "${address} expected image/avif, got '${TYPE}'"
  case "$KEPT" in
    *max-age=2592000*) ;;
    *) fail "${address} expected max-age=2592000, got '${KEPT}'" ;;
  esac
done

KEPT="$(headers_of "$PAINTING" | header cache-control)"
case "$KEPT" in
  *max-age=86400*) ;;
  *) fail "${PAINTING} expected max-age=86400, got '${KEPT}'" ;;
esac

LOGS="$(docker logs "$CONTAINER" 2>&1)"
case "$LOGS" in *EACCES*) fail "the site logs a refused write" ;; esac

ENTRY="$(docker exec "$CONTAINER" sh -c 'ls -d /app/.next/cache/images/*/ | head -1')"
[ -n "$ENTRY" ] || fail "no optimized image is stored"
for folder in /app/.next/cache /app/.next/cache/images "${ENTRY%/}"; do
  can_write "$folder" || fail "${folder} is not writable"
done
for folder in /app /app/public /app/.next /app/.next/server; do
  if can_write "$folder"; then fail "${folder} is writable"; fi
done

echo "Optimized images are served from the cache on the first request."
