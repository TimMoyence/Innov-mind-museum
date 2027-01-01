#!/usr/bin/env bash
set -euo pipefail

IMAGE="$1"
DSN="$2"
RELEASE="$3"

test -n "$DSN"
for VALUE in "$DSN" "$RELEASE"; do
  docker run --rm --entrypoint grep "$IMAGE" -rqF "$VALUE" .next/static \
    || { echo "SEN-3 : les pages du site n'envoient pas ${VALUE} à Sentry" >&2; exit 1; }
done

MAPS="$(docker run --rm --entrypoint find "$IMAGE" .next/static -name '*.map')"
[ -z "$MAPS" ] || { echo "SEN-3 : code source servi au public : ${MAPS}" >&2; exit 1; }
