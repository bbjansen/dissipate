#!/usr/bin/env bash
# Confirm all 9 components appear in the script, in the required order
SCRIPT="scripts/deploy-order.sh"
declare -a REQUIRED_ORDER=(
  "infrastructure"
  "data-layer"
  "ingestion"
  "analysis-pipeline"
  "campaign-detection"
  "api-auth"
  "websocket-gateway"
  "dashboard"
  "extension"
)
prev_line=0
for component in "${REQUIRED_ORDER[@]}"; do
  # Find the stage log line (e.g. 'log "Stage N: component ...') to avoid matching the header comment
  line=$(grep -n "Stage [0-9]*: ${component}" "$SCRIPT" | head -1 | cut -d: -f1)
  # Fall back to any occurrence if no stage-log line found
  if [ -z "$line" ]; then
    line=$(grep -n "$component" "$SCRIPT" | head -1 | cut -d: -f1)
  fi
  [ -z "$line" ] && echo "FAIL: '$component' not found in $SCRIPT" && exit 1
  [ "$line" -le "$prev_line" ] && echo "FAIL: '$component' out of order" && exit 1
  prev_line=$line
  echo "OK: $component at line $line"
done
echo "PASS: deployment order correct"
