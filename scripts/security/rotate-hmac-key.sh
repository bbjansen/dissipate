#!/usr/bin/env bash
# rotate-hmac-key.sh
#
# Rotate the HMAC signing keyset (Finding #10, ADR-006).
#
# The keyring is configured via:
#
#   HMAC_KEY_ACTIVE   = 64-hex string (current signing key)
#   HMAC_KEY_PREVIOUS = comma-separated 64-hex strings (verification only)
#
# This script:
#   1. Generates a new 256-bit key via `openssl rand -hex 32`
#   2. Prints the env diff so operators can apply it via Kubernetes Secret /
#      .env / Vault / Doppler / etc.
#
# The CALLER is responsible for actually applying the change to the runtime
# (this script never touches secret stores). Default behaviour is dry-run.
#
# Usage:
#   scripts/security/rotate-hmac-key.sh [--keep N] [--write FILE]
#
#   --keep N      Retain N previous keys (default: 3, max: 8)
#   --write FILE  Write the new env block to FILE (otherwise stdout only)
#
# Exit codes:
#   0  success
#   1  invalid arguments
#   2  current env is missing or malformed
#   3  openssl not on PATH

set -euo pipefail

KEEP=3
WRITE_FILE=""

usage() {
  cat >&2 <<EOF
Usage: $0 [--keep N] [--write FILE]
  --keep N      Retain at most N previous keys (default: 3, max: 8)
  --write FILE  Write the new env block to FILE
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --keep)
      KEEP="${2:-}"; shift 2 || true
      ;;
    --write)
      WRITE_FILE="${2:-}"; shift 2 || true
      ;;
    -h|--help)
      usage; exit 0
      ;;
    *)
      echo "unknown argument: $1" >&2
      usage; exit 1
      ;;
  esac
done

if ! [[ "$KEEP" =~ ^[0-9]+$ ]] || [ "$KEEP" -lt 0 ] || [ "$KEEP" -gt 8 ]; then
  echo "--keep must be an integer in [0, 8]" >&2
  exit 1
fi

if ! command -v openssl >/dev/null 2>&1; then
  echo "openssl not found on PATH" >&2
  exit 3
fi

CURRENT_ACTIVE="${HMAC_KEY_ACTIVE:-}"
CURRENT_PREVIOUS="${HMAC_KEY_PREVIOUS:-}"

if [ -z "$CURRENT_ACTIVE" ]; then
  echo "HMAC_KEY_ACTIVE is unset; cannot rotate." >&2
  echo "First-time bootstrap: set HMAC_KEY_ACTIVE to a 64-hex string before rotating." >&2
  exit 2
fi
if ! [[ "$CURRENT_ACTIVE" =~ ^[0-9a-fA-F]{64}$ ]]; then
  echo "HMAC_KEY_ACTIVE is not a 64-hex string." >&2
  exit 2
fi

NEW_ACTIVE="$(openssl rand -hex 32)"

# Build the new PREVIOUS list: previous-active first, then the old PREVIOUS,
# capped at $KEEP entries. Empty/whitespace-only entries are dropped.
OLD_LIST=()
if [ -n "$CURRENT_PREVIOUS" ]; then
  IFS=',' read -r -a OLD_LIST <<< "$CURRENT_PREVIOUS"
fi

NEW_PREVIOUS=("$CURRENT_ACTIVE")
for k in "${OLD_LIST[@]:-}"; do
  trimmed="$(echo "$k" | tr -d '[:space:]')"
  if [ -z "$trimmed" ]; then continue; fi
  if [ "${#NEW_PREVIOUS[@]}" -ge "$KEEP" ]; then break; fi
  NEW_PREVIOUS+=("$trimmed")
done

NEW_PREVIOUS_CSV="$(IFS=','; echo "${NEW_PREVIOUS[*]}")"

OUTPUT=$(cat <<EOF
# HMAC key rotation — apply both lines to your secret store, then redeploy.
# Old active key is appended to HMAC_KEY_PREVIOUS so in-flight signatures
# remain verifiable; ${KEEP} previous keys are retained.
HMAC_KEY_ACTIVE=${NEW_ACTIVE}
HMAC_KEY_PREVIOUS=${NEW_PREVIOUS_CSV}
EOF
)

if [ -n "$WRITE_FILE" ]; then
  printf '%s\n' "$OUTPUT" > "$WRITE_FILE"
  echo "Wrote new env block to $WRITE_FILE" >&2
else
  printf '%s\n' "$OUTPUT"
fi

cat >&2 <<EOF

Next steps:
  1. Apply HMAC_KEY_ACTIVE and HMAC_KEY_PREVIOUS to your secret store.
  2. Redeploy all services that consume the HMAC keyring (apps/api at minimum).
  3. After your retention window (default 30 days) drop the oldest entries
     by re-running this script — older keys roll off the tail automatically.
  4. Record the rotation event in your operational runbook.
EOF
