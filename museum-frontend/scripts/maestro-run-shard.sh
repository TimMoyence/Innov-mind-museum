#!/usr/bin/env bash
set -euo pipefail

SHARD="${1:?Usage: maestro-run-shard.sh <shard_name>}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MAESTRO_DIR="$(cd "$SCRIPT_DIR/../.maestro" && pwd)"
LOG_DIR="$MAESTRO_DIR/logs"
mkdir -p "$LOG_DIR"

if ! command -v jq > /dev/null 2>&1; then
  echo "[shard] jq is required — install via brew install jq" >&2
  exit 1
fi
if ! command -v maestro > /dev/null 2>&1; then
  echo "[shard] maestro CLI is required — see https://maestro.mobile.dev/" >&2
  exit 1
fi

if [ "$SHARD" = "all" ]; then
  FLOWS=$(jq -r '.shards[].flows[]' "$MAESTRO_DIR/shards.json")
elif [ "$SHARD" = "smoke" ]; then
  FLOWS=$(jq -r '.smoke[]' "$MAESTRO_DIR/shards.json")
elif [ "$SHARD" = "netshapeSmoke" ]; then
  FLOWS=$(jq -r '.netshapeSmoke[]' "$MAESTRO_DIR/shards.json")
else
  FLOWS=$(jq -r --arg s "$SHARD" '.shards[] | select(.name == $s) | .flows[]' "$MAESTRO_DIR/shards.json")
fi

if [ -z "$FLOWS" ]; then
  echo "[shard] no flows found for shard '$SHARD' — check shards.json" >&2
  exit 1
fi

FAIL_COUNT=0
echo "[shard:$SHARD] flows to run:"
echo "$FLOWS"

MAX_ATTEMPTS="${MAESTRO_FLOW_ATTEMPTS:-2}"
SESSION_LEFT_OPEN=false

while IFS= read -r flow; do
  [ -z "$flow" ] && continue
  connected=false
  if grep -qE '^    file: helpers/(signed-in|chat-entry)\.yaml$' "$MAESTRO_DIR/$flow"; then
    connected=true
  fi
  session_open=false
  if [ "$connected" = true ] && [ "$SESSION_LEFT_OPEN" = true ]; then
    session_open=true
  fi
  attempt=1
  passed=0
  while [ "$attempt" -le "$MAX_ATTEMPTS" ]; do
    echo "[shard:$SHARD] running $flow (attempt $attempt/$MAX_ATTEMPTS, session open: $session_open)…"
    if maestro test -e "SESSION_OPEN=$session_open" --debug-output "$LOG_DIR/debug/${flow%.yaml}" "$MAESTRO_DIR/$flow" 2>&1 | tee "$LOG_DIR/${SHARD}-${flow%.yaml}.log"; then
      passed=1
      break
    fi
    echo "[shard:$SHARD] $flow attempt $attempt failed"
    attempt=$((attempt + 1))
    session_open=false
    if [ "$attempt" -le "$MAX_ATTEMPTS" ]; then bash "$SCRIPT_DIR/maestro-seed-accounts.sh"; fi
  done
  if [ "$passed" -eq 1 ]; then
    echo "[shard:$SHARD] $flow PASS"
    SESSION_LEFT_OPEN=$connected
  else
    echo "[shard:$SHARD] $flow FAIL"
    SESSION_LEFT_OPEN=false
    FAIL_COUNT=$((FAIL_COUNT + 1))
  fi
done <<< "$FLOWS"

if [ "$FAIL_COUNT" -gt 0 ]; then
  echo "[shard:$SHARD] $FAIL_COUNT flow(s) failed."
  exit 1
fi

echo "[shard:$SHARD] all flows passed."
exit 0
