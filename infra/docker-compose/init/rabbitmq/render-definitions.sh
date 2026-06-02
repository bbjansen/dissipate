#!/bin/sh
# Renders definitions.template.json into the runtime definitions.json by
# computing RabbitMQ-compatible SHA-256 password hashes from env vars.
#
# Hash format per https://www.rabbitmq.com/docs/passwords:
#   base64( salt(4 bytes) || sha256(salt || utf8(password)) )
#
# Required env vars (one per service user — fail-loud if unset):
#   RABBITMQ_API_PASSWORD                 → __HASH_DISSIPATE_API__
#   RABBITMQ_ANALYSIS_PIPELINE_PASSWORD   → __HASH_DISSIPATE_ANALYSIS_PIPELINE__
#   RABBITMQ_CAMPAIGN_DETECTION_PASSWORD  → __HASH_DISSIPATE_CAMPAIGN_DETECTION__
#   RABBITMQ_GRAPH_PASSWORD               → __HASH_DISSIPATE_GRAPH__
#   RABBITMQ_TEMPORAL_PASSWORD            → __HASH_DISSIPATE_TEMPORAL__
#   RABBITMQ_COGNITIVE_PASSWORD           → __HASH_DISSIPATE_COGNITIVE__
#   RABBITMQ_CLIP_PASSWORD                → __HASH_DISSIPATE_CLIP__
#   RABBITMQ_STEGO_PASSWORD               → __HASH_DISSIPATE_STEGO__
#   RABBITMQ_ML_SCORE_PASSWORD            → __HASH_DISSIPATE_ML_SCORE__
#   RABBITMQ_DEEP_ANALYSIS_PASSWORD       → __HASH_DISSIPATE_DEEP_ANALYSIS__
#   RABBITMQ_RADAR_PASSWORD               → __HASH_DISSIPATE_RADAR__
#   RABBITMQ_SHIELD_PASSWORD              → __HASH_DISSIPATE_SHIELD__
#   RABBITMQ_PUSH_NOTIFICATION_PASSWORD   → __HASH_DISSIPATE_PUSH_NOTIFICATION__
#   RABBITMQ_DATA_COLLECTOR_PASSWORD      → __HASH_DISSIPATE_DATA_COLLECTOR__
#   RABBITMQ_WEBSOCKET_PASSWORD           → __HASH_DISSIPATE_WEBSOCKET__
#
# Usage (inside container):
#   render-definitions.sh /etc/rabbitmq/init/definitions.template.json > /etc/rabbitmq/definitions.json

set -eu

TEMPLATE="${1:?path to definitions.template.json required}"

if [ ! -r "$TEMPLATE" ]; then
  echo "render-definitions: template not readable: $TEMPLATE" >&2
  exit 1
fi

# Compute base64( salt || sha256(salt || password) ) for a given password.
compute_hash() {
  password="$1"
  # 4-byte random salt in hex (8 hex chars).
  salt_hex=$(od -An -N4 -tx1 /dev/urandom | tr -d ' \n')
  # Convert salt to a temp binary file, then concat with password and hash.
  tmp=$(mktemp)
  trap 'rm -f "$tmp"' EXIT
  printf '%s' "$salt_hex" | xxd -r -p > "$tmp"
  printf '%s' "$password" >> "$tmp"
  hash_hex=$(sha256sum "$tmp" | cut -d' ' -f1)
  rm -f "$tmp"
  trap - EXIT
  # Concatenate salt+hash as hex, convert to binary, then base64 (no wrap).
  printf '%s%s' "$salt_hex" "$hash_hex" | xxd -r -p | base64 | tr -d '\n'
}

require_env() {
  varname="$1"
  eval "value=\${$varname:-}"
  if [ -z "$value" ]; then
    echo "render-definitions: required env var $varname is unset or empty" >&2
    exit 1
  fi
  printf '%s' "$value"
}

substitute() {
  placeholder="$1"
  env_var="$2"
  password=$(require_env "$env_var")
  hash=$(compute_hash "$password")
  # Use a sentinel char that cannot appear in placeholders or base64 hashes.
  printf 's|%s|%s|g\n' "$placeholder" "$hash"
}

# Build a single sed script of all substitutions, then apply once.
SED_SCRIPT=$(mktemp)
trap 'rm -f "$SED_SCRIPT"' EXIT

{
  substitute '__HASH_DISSIPATE_API__'                 RABBITMQ_API_PASSWORD
  substitute '__HASH_DISSIPATE_ANALYSIS_PIPELINE__'   RABBITMQ_ANALYSIS_PIPELINE_PASSWORD
  substitute '__HASH_DISSIPATE_CAMPAIGN_DETECTION__'  RABBITMQ_CAMPAIGN_DETECTION_PASSWORD
  substitute '__HASH_DISSIPATE_GRAPH__'               RABBITMQ_GRAPH_PASSWORD
  substitute '__HASH_DISSIPATE_TEMPORAL__'            RABBITMQ_TEMPORAL_PASSWORD
  substitute '__HASH_DISSIPATE_COGNITIVE__'           RABBITMQ_COGNITIVE_PASSWORD
  substitute '__HASH_DISSIPATE_CLIP__'                RABBITMQ_CLIP_PASSWORD
  substitute '__HASH_DISSIPATE_STEGO__'               RABBITMQ_STEGO_PASSWORD
  substitute '__HASH_DISSIPATE_ML_SCORE__'            RABBITMQ_ML_SCORE_PASSWORD
  substitute '__HASH_DISSIPATE_DEEP_ANALYSIS__'       RABBITMQ_DEEP_ANALYSIS_PASSWORD
  substitute '__HASH_DISSIPATE_RADAR__'               RABBITMQ_RADAR_PASSWORD
  substitute '__HASH_DISSIPATE_SHIELD__'              RABBITMQ_SHIELD_PASSWORD
  substitute '__HASH_DISSIPATE_PUSH_NOTIFICATION__'   RABBITMQ_PUSH_NOTIFICATION_PASSWORD
  substitute '__HASH_DISSIPATE_DATA_COLLECTOR__'      RABBITMQ_DATA_COLLECTOR_PASSWORD
  substitute '__HASH_DISSIPATE_WEBSOCKET__'           RABBITMQ_WEBSOCKET_PASSWORD
} > "$SED_SCRIPT"

sed -f "$SED_SCRIPT" "$TEMPLATE"

# Final guard: fail if any placeholder remains unresolved.
remaining=$(sed -f "$SED_SCRIPT" "$TEMPLATE" | grep -c '__HASH_DISSIPATE_' || true)
if [ "$remaining" != "0" ]; then
  echo "render-definitions: $remaining placeholder(s) left unresolved" >&2
  exit 1
fi
