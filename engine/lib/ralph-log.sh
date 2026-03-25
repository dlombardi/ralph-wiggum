#!/usr/bin/env bash
# ralph-log.sh - Logging utilities for Ralph Wiggum
#
# Sourced by ralph-beads.sh. Requires ralph-config.sh.
# Do not execute directly.

# Initialize the session activity log
init_activity_log() {
  mkdir -p "$(dirname "$ACTIVITY_FILE")"
  if [[ ! -f "$ACTIVITY_FILE" ]]; then
    cat > "$ACTIVITY_FILE" << 'EOF'
# Ralph Wiggum Activity Log

## Run History
EOF
  fi
  echo "" >> "$ACTIVITY_FILE"
  echo "### Session $(date -Iseconds)" >> "$ACTIVITY_FILE"
  echo "Max iterations: $MAX_ITERATIONS" >> "$ACTIVITY_FILE"
  echo "" >> "$ACTIVITY_FILE"
}

# Log to both activity file and stdout
log_activity() {
  local msg="$1"
  local prefix=""
  [[ -n "$CURRENT_BEAD" ]] && prefix="[$CURRENT_BEAD] "
  echo "$(date -Iseconds) | ${prefix}$msg" >> "$ACTIVITY_FILE"
  echo "${prefix}$msg"
}

# Log to bead-specific activity file
log_bead_activity() {
  local bead_id="$1"
  local msg="$2"
  local bead_log="$ARTIFACTS_DIR/$bead_id/activity.md"
  mkdir -p "$(dirname "$bead_log")"
  echo "$(date -Iseconds) | $msg" >> "$bead_log"
}

# Log structured post-phase summary from NDJSON output file.
log_phase_summary() {
  local bead_id="$1"
  local phase="$2"
  local output_file="$3"

  if [[ ! -f "$output_file" ]]; then
    log_activity "Phase $phase summary: no output file"
    return
  fi

  local result_line
  result_line=$(grep '"event":"result"' "$output_file" | tail -1) || true

  if [[ -z "$result_line" ]]; then
    log_activity "Phase $phase summary: no result event in output"
    return
  fi

  local status turns cost duration_ms
  status=$(echo "$result_line" | jq -r '.status // "unknown"') || status="unknown"
  turns=$(echo "$result_line" | jq -r '.turns // 0') || turns=0
  cost=$(echo "$result_line" | jq -r '.cost // 0') || cost=0
  duration_ms=$(echo "$result_line" | jq -r '.duration_ms // 0') || duration_ms=0

  local duration_s=$((duration_ms / 1000))
  local duration_m=$((duration_s / 60))
  local duration_remainder=$((duration_s % 60))

  local top_tools
  top_tools=$(grep '"event":"tool"' "$output_file" \
    | jq -r '.name' 2>/dev/null \
    | sort | uniq -c | sort -rn | head -5 \
    | awk '{printf "%s(%d) ", $2, $1}') || top_tools="(none)"

  local summary="Phase $phase: status=$status turns=$turns cost=\$${cost} duration=${duration_m}m${duration_remainder}s tools=[$top_tools]"
  log_activity "$summary"
  log_bead_activity "$bead_id" "$summary"

  record_phase_cost "$bead_id" "$phase" "$cost" "$turns" "$duration_ms" "$status"
}

# Record per-phase cost data to the persistent ralph-costs.json file.
record_phase_cost() {
  local bead_id="$1"
  local phase="$2"
  local cost="$3"
  local turns="$4"
  local duration_ms="$5"
  local status="$6"
  local now
  now=$(date -Iseconds)

  if [[ ! -f "$COSTS_FILE" ]]; then
    echo '{"beads":{},"totals":{"cost":0,"turns":0,"duration_ms":0,"phases_run":0}}' > "$COSTS_FILE"
  fi

  if [[ -z "$cost" || "$cost" == "0" ]]; then
    return
  fi

  local tmp
  tmp=$(mktemp)
  jq --arg bid "$bead_id" \
     --arg phase "$phase" \
     --argjson cost "${cost:-0}" \
     --argjson turns "${turns:-0}" \
     --argjson dur "${duration_ms:-0}" \
     --arg status "$status" \
     --arg ts "$now" \
    '
    .beads[$bid] //= {"phases":[],"total_cost":0,"total_turns":0} |
    .beads[$bid].phases += [{
      "phase": ($phase | tonumber),
      "cost": $cost,
      "turns": $turns,
      "duration_ms": $dur,
      "status": $status,
      "timestamp": $ts
    }] |
    .beads[$bid].total_cost += $cost |
    .beads[$bid].total_turns += $turns |
    .totals.cost += $cost |
    .totals.turns += $turns |
    .totals.duration_ms += $dur |
    .totals.phases_run += 1
    ' "$COSTS_FILE" > "$tmp" 2>/dev/null && mv "$tmp" "$COSTS_FILE" || rm -f "$tmp"
}
