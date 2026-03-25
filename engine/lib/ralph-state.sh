#!/usr/bin/env bash
# ralph-state.sh - Bead state management for Ralph Wiggum
#
# Handles bead selection, state transitions, and phase execution.
# Uses RALPH_* config variables instead of hardcoded values.
#
# Sourced by ralph-beads.sh. Requires ralph-config.sh, ralph-log.sh, ralph-tasks.sh.
# Do not execute directly.

# ============================================================================
# Deterministic Scaffolding (replaces Phase 0 LLM call)
# ============================================================================

scaffold_bead() {
  local bead_id="$1"
  local artifact_dir="$ARTIFACTS_DIR/$bead_id"
  local dev_cmd="${RALPH_DEV_CMD:-npm run dev}"
  local web_port="${RALPH_WEB_PORT:-3000}"
  local api_port="${RALPH_API_PORT:-3001}"
  local health_endpoint="${RALPH_HEALTH_ENDPOINT:-/api/health/live}"
  local now
  now=$(date -Iseconds)

  mkdir -p "$artifact_dir"

  # state.json — machine-parseable state tracking
  cat > "$artifact_dir/state.json" << EOJSON
{
  "bead_id": "$bead_id",
  "phase": 0,
  "status": "initialized",
  "completed": ["scaffolding"],
  "in_progress": null,
  "blockers": [],
  "created_at": "$now",
  "updated_at": "$now"
}
EOJSON

  # init.sh — bootstrap script for dev environment (parameterized)
  cat > "$artifact_dir/init.sh" << EOSH
#!/usr/bin/env bash
# init.sh - Bootstrap script for dev environment
set -euo pipefail

echo "Starting development environment..."

# Start dev servers
${dev_cmd} &
DEV_PID=\$!

# Wait for servers to be ready
echo "Waiting for servers..."
sleep 8

# Basic sanity check
curl -sf http://localhost:${api_port}${health_endpoint} > /dev/null && echo "API ready" || echo "Warning: API health check failed"
curl -sf http://localhost:${web_port} > /dev/null && echo "Web ready" || echo "Warning: Web health check failed"

echo "Dev environment ready. PID: \$DEV_PID"
echo "To stop: kill \$DEV_PID"
EOSH
  chmod +x "$artifact_dir/init.sh"

  # activity.md — per-bead activity log
  cat > "$artifact_dir/activity.md" << EOMD
# Activity Log: $bead_id
Started: $now

## Phase Log
EOMD

  # handoff.yaml — initial handoff for Phase 1
  cat > "$artifact_dir/handoff.yaml" << EOYAML
from_phase: 0
to_phase: 1
timestamp: $now
completed:
  - Scaffolding created (deterministic bash)
files_created:
  - state.json
  - init.sh
  - activity.md
next_steps:
  - Read bead requirements via ralph task show
  - Generate features.json from requirements
  - Create implementation plan
  - Document approach in plan.md
blockers: []
context: |
  Bead scaffolded. Ready for planning phase.
  Phase 1 will generate features.json and plan.md.
EOYAML

  log_bead_activity "$bead_id" "Scaffolding created (deterministic bash — no LLM call)"
}

# ============================================================================
# Artifact Verification Functions
# ============================================================================

verify_phase_0_complete() {
  local bead_id="$1"
  local state_file="$ARTIFACTS_DIR/$bead_id/state.json"
  [[ -f "$state_file" ]] && \
    jq -e '.status == "initialized" or .status == "planning_complete" or .status == "implementation_complete" or .status == "verified" or .status == "verification_failed"' "$state_file" >/dev/null 2>&1
}

verify_phase_1_complete() {
  local bead_id="$1"
  local plan_file="$ARTIFACTS_DIR/$bead_id/plan.md"
  local features_file="$ARTIFACTS_DIR/$bead_id/features.json"
  [[ -f "$features_file" ]] && \
    jq -e '.features | length > 0' "$features_file" >/dev/null 2>&1 && \
    [[ -f "$plan_file" ]] && \
    grep -q "## Implementation Steps" "$plan_file" && \
    grep -q "## Test Strategy" "$plan_file"
}

verify_phase_2_complete() {
  local bead_id="$1"
  local checklist="$ARTIFACTS_DIR/$bead_id/qa-checklist.json"
  [[ -f "$checklist" ]] && \
    jq -e '.checklist | length > 0 and all(.[]; .actions | length > 0)' "$checklist" >/dev/null 2>&1
}

verify_phase_3_complete() {
  local bead_id="$1"
  local state="$ARTIFACTS_DIR/$bead_id/state.json"
  [[ -f "$state" ]] && \
    jq -e '.status == "verified" or .status == "verification_failed"' "$state" >/dev/null 2>&1
}

verify_state_phase() {
  local bead_id="$1"
  local expected_phase="$2"
  local state="$ARTIFACTS_DIR/$bead_id/state.json"
  [[ -f "$state" ]] && \
    jq -e ".phase >= $expected_phase" "$state" >/dev/null 2>&1
}

# Diagnostic phase verification dispatcher
verify_phase_complete() {
  local bead_id="$1"
  local phase="$2"
  local diag=""

  case "$phase" in
    0)
      if ! verify_phase_0_complete "$bead_id"; then
        local sf="$ARTIFACTS_DIR/$bead_id/state.json"
        if [[ ! -f "$sf" ]]; then
          diag="state.json does not exist"
        else
          local actual_status
          actual_status=$(jq -r '.status // "missing"' "$sf" 2>/dev/null) || actual_status="unreadable"
          diag="state.json status is '$actual_status'"
        fi
        log_activity "DIAGNOSTIC Phase 0: $diag"
        log_bead_activity "$bead_id" "DIAGNOSTIC Phase 0: $diag"
        return 1
      fi
      ;;
    1)
      local plan="$ARTIFACTS_DIR/$bead_id/plan.md"
      local features="$ARTIFACTS_DIR/$bead_id/features.json"
      if [[ ! -f "$features" ]]; then
        diag="features.json does not exist"
      elif ! jq -e '.features | length > 0' "$features" >/dev/null 2>&1; then
        diag="features.json has empty .features array"
      elif [[ ! -f "$plan" ]]; then
        diag="plan.md does not exist"
      elif ! grep -q "## Implementation Steps" "$plan"; then
        diag="plan.md missing '## Implementation Steps' section"
      elif ! grep -q "## Test Strategy" "$plan"; then
        diag="plan.md missing '## Test Strategy' section"
      elif ! verify_state_phase "$bead_id" 1; then
        local actual_phase
        actual_phase=$(jq -r '.phase // "missing"' "$ARTIFACTS_DIR/$bead_id/state.json" 2>/dev/null) || actual_phase="unreadable"
        diag="state.json phase is $actual_phase, expected >= 1"
      fi
      if [[ -n "$diag" ]]; then
        log_activity "DIAGNOSTIC Phase 1: $diag"
        log_bead_activity "$bead_id" "DIAGNOSTIC Phase 1: $diag"
        return 1
      fi
      ;;
    2)
      local cl="$ARTIFACTS_DIR/$bead_id/qa-checklist.json"
      if [[ ! -f "$cl" ]]; then
        diag="qa-checklist.json does not exist"
      else
        local bad_indices
        bad_indices=$(jq -r '
          [.checklist | to_entries[] | select(.value.actions | length == 0) | .key]
          | if length > 0 then "items at indices " + (map(tostring) | join(", ")) + " have no .actions[]"
            else empty end
        ' "$cl" 2>/dev/null) || bad_indices=""

        local checklist_len
        checklist_len=$(jq -r '.checklist | length // 0' "$cl" 2>/dev/null) || checklist_len=0

        if [[ "$checklist_len" -eq 0 ]]; then
          diag="qa-checklist.json has empty .checklist array"
        elif [[ -n "$bad_indices" ]]; then
          diag="qa-checklist.json $bad_indices"
        elif ! verify_state_phase "$bead_id" 2; then
          local actual_phase
          actual_phase=$(jq -r '.phase // "missing"' "$ARTIFACTS_DIR/$bead_id/state.json" 2>/dev/null) || actual_phase="unreadable"
          diag="state.json phase is $actual_phase, expected >= 2"
        fi
      fi
      if [[ -n "$diag" ]]; then
        log_activity "DIAGNOSTIC Phase 2: $diag"
        log_bead_activity "$bead_id" "DIAGNOSTIC Phase 2: $diag"
        return 1
      fi
      ;;
    3)
      if ! verify_phase_3_complete "$bead_id"; then
        local sf="$ARTIFACTS_DIR/$bead_id/state.json"
        if [[ ! -f "$sf" ]]; then
          diag="state.json does not exist"
        else
          local actual_status
          actual_status=$(jq -r '.status // "missing"' "$sf" 2>/dev/null) || actual_status="unreadable"
          diag="state.json status is '$actual_status'"
        fi
        log_activity "DIAGNOSTIC Phase 3: $diag"
        log_bead_activity "$bead_id" "DIAGNOSTIC Phase 3: $diag"
        return 1
      fi
      ;;
    *)
      log_activity "DIAGNOSTIC: Unknown phase $phase"
      return 1
      ;;
  esac

  return 0
}

mark_bead_interrupted() {
  local bead_id="$1"
  local phase="$2"
  local state_file="$ARTIFACTS_DIR/$bead_id/state.json"

  if [[ -f "$state_file" ]]; then
    local tmp
    tmp=$(mktemp)
    jq --arg phase "$phase" '.interrupted_at_phase = ($phase | tonumber)' "$state_file" > "$tmp" && mv "$tmp" "$state_file"
  fi
  log_bead_activity "$bead_id" "Phase $phase interrupted by user (Ctrl+C)"
}

# ============================================================================
# Bead Selection and State Queries
# ============================================================================

pick_next_bead() {
  if [[ -n "$TARGET_BEAD" ]]; then
    local bead="$TARGET_BEAD"
    TARGET_BEAD=""
    echo "$bead"
    return
  fi
  ralph_task_pick
}

is_bead_initialized() {
  local bead_id="$1"
  local state_file="$ARTIFACTS_DIR/$bead_id/state.json"
  [[ -f "$state_file" ]]
}

is_bead_closed() {
  local bead_id="$1"
  ralph_task_is_closed "$bead_id"
}

get_bead_phase() {
  local bead_id="$1"
  local state_file="$ARTIFACTS_DIR/$bead_id/state.json"
  if [[ -f "$state_file" ]]; then
    jq -r '.phase // 0' "$state_file"
  else
    echo "0"
  fi
}

get_bead_status() {
  local bead_id="$1"
  local state_file="$ARTIFACTS_DIR/$bead_id/state.json"
  if [[ -f "$state_file" ]]; then
    jq -r '.status // "unknown"' "$state_file"
  else
    echo "not_initialized"
  fi
}

get_phase_name() {
  case "$1" in
    0) echo "init" ;;
    1) echo "planning" ;;
    2) echo "impl" ;;
    3) echo "verify" ;;
    *) echo "unknown" ;;
  esac
}

get_resume_phase() {
  local status="$1"
  local current_phase="$2"
  case "$status" in
    "initialized")          echo 1 ;;
    "planning_complete")    echo 2 ;;
    "implementation_complete") echo 3 ;;
    "verified")             echo 4 ;;
    "verification_failed")  echo 2 ;;
    "in_progress")
      local start=$current_phase
      [[ $start -lt 1 ]] && start=1
      echo "$start"
      ;;
    *)
      local start=$((current_phase + 1))
      [[ $start -lt 1 ]] && start=1
      echo "$start"
      ;;
  esac
}

# ============================================================================
# Watchdog
# ============================================================================

start_watchdog() {
  local target_pid="$1"
  local output_file="$2"
  local threshold="$3"

  (
    while kill -0 "$target_pid" 2>/dev/null; do
      sleep 30
      if [[ ! -f "$output_file" ]]; then continue; fi

      local mtime
      if [[ "$(uname)" == "Darwin" ]]; then
        mtime=$(stat -f %m "$output_file" 2>/dev/null) || continue
      else
        mtime=$(stat -c %Y "$output_file" 2>/dev/null) || continue
      fi

      local now age
      now=$(date +%s)
      age=$(( now - mtime ))

      if [[ $age -gt $threshold ]]; then
        echo "WATCHDOG: Output stale for ${age}s (threshold: ${threshold}s) — killing PID $target_pid" >&2
        kill "$target_pid" 2>/dev/null || true
        sleep 5
        kill -9 "$target_pid" 2>/dev/null || true
        break
      fi
    done
  ) &
  WATCHDOG_PID=$!
}

stop_watchdog() {
  local pid="${1:-$WATCHDOG_PID}"
  if [[ -n "$pid" ]]; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
  WATCHDOG_PID=""
}

# ============================================================================
# Stream Parser
# ============================================================================

start_stream_parser() {
  local output_file="$1"
  touch "$output_file"

  (
    tail -f "$output_file" 2>/dev/null | while IFS= read -r line; do
      local event
      event=$(echo "$line" | jq -r '.event // empty' 2>/dev/null) || continue
      case "$event" in
        tool)
          local name input_excerpt
          name=$(echo "$line" | jq -r '.name // "?"' 2>/dev/null)
          input_excerpt=$(echo "$line" | jq -r '.input // "" | if length > 60 then .[0:60] + "..." else . end' 2>/dev/null)
          echo "  ⚙ $name $input_excerpt"
          ;;
        text)
          local content
          content=$(echo "$line" | jq -r '.content // "" | if length > 80 then .[0:80] + "..." else . end' 2>/dev/null)
          [[ -n "$content" ]] && echo "  ✎ $content"
          ;;
        session)
          local sid
          sid=$(echo "$line" | jq -r '.id // ""' 2>/dev/null)
          echo "  ⟳ Session: ${sid:0:12}..."
          ;;
        result)
          local status turns cost
          status=$(echo "$line" | jq -r '.status // "?"' 2>/dev/null)
          turns=$(echo "$line" | jq -r '.turns // 0' 2>/dev/null)
          cost=$(echo "$line" | jq -r '.cost // 0' 2>/dev/null)
          echo "  ✓ Result: $status (${turns} turns, \$${cost})"
          ;;
        spiral_warning)
          local sw_count sw_tool
          sw_count=$(echo "$line" | jq -r '.count // 0' 2>/dev/null)
          sw_tool=$(echo "$line" | jq -r '.last_tool // "?"' 2>/dev/null)
          echo "  ⚠ SPIRAL: $sw_count consecutive read-only calls (last: $sw_tool)"
          ;;
        heartbeat) ;;
      esac
    done
  ) &
  STREAM_PARSER_PID=$!
}

stop_stream_parser() {
  local pid="${1:-$STREAM_PARSER_PID}"
  if [[ -n "$pid" ]]; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
  STREAM_PARSER_PID=""
}

# ============================================================================
# Session Capture
# ============================================================================

extract_session_id() {
  local output_file="$1"
  if [[ -f "$output_file" ]]; then
    grep '"event":"session"' "$output_file" | tail -1 | jq -r '.id // empty' 2>/dev/null
  fi
}

save_session_id() {
  local bead_id="$1"
  local phase="$2"
  local output_file="$3"
  local session_id
  session_id=$(extract_session_id "$output_file")

  if [[ -n "$session_id" ]]; then
    local session_file="$ARTIFACTS_DIR/$bead_id/sessions.json"
    if [[ -f "$session_file" ]]; then
      local tmp
      tmp=$(mktemp)
      jq --arg phase "$phase" --arg sid "$session_id" \
        '.[$phase] = $sid' "$session_file" > "$tmp" && mv "$tmp" "$session_file"
    else
      echo "{\"$phase\": \"$session_id\"}" > "$session_file"
    fi
    log_bead_activity "$bead_id" "Phase $phase session saved: ${session_id:0:12}..."
  fi
}

get_saved_session_id() {
  local bead_id="$1"
  local phase="$2"
  local session_file="$ARTIFACTS_DIR/$bead_id/sessions.json"
  if [[ -f "$session_file" ]]; then
    jq -r --arg phase "$phase" '.[$phase] // empty' "$session_file" 2>/dev/null
  fi
}

# ============================================================================
# Phase Execution
# ============================================================================

run_phase() {
  local bead_id="$1"
  local phase="$2"
  local phase_name
  phase_name=$(get_phase_name "$phase")
  local prompt_file="$COMMANDS_DIR/phase-${phase}-${phase_name}.md"
  local temp_prompt="/tmp/ralph-phase-${phase}-${bead_id}.md"
  local output_file="$ARTIFACTS_DIR/$bead_id/phase_${phase}_output.log"

  export CURRENT_PHASE="$phase"
  export CURRENT_BEAD_ID="$bead_id"

  TOTAL_ITERATIONS=$((TOTAL_ITERATIONS + 1))
  log_activity "Phase $phase ($phase_name) starting (iteration $TOTAL_ITERATIONS/$MAX_ITERATIONS)"
  log_bead_activity "$bead_id" "Phase $phase ($phase_name) starting"

  if [[ ! -f "$prompt_file" ]]; then
    log_activity "ERROR: Prompt file not found: $prompt_file"
    return 1
  fi

  # Pre-phase health check (skip for --skip-infra)
  if [[ "$phase" -gt 0 && "${SKIP_INFRA}" != "true" ]]; then
    if ! health_check_or_restart; then
      log_activity "Phase $phase ($phase_name) aborted: dev servers unrecoverable"
      return 1
    fi
  fi

  # Create temp prompt with bead ID substituted
  sed "s/\$BEAD_ID/$bead_id/g" "$prompt_file" > "$temp_prompt"

  export BEAD_ID="$bead_id"
  export PROJECT_ROOT="$PROJECT_ROOT"
  export ARTIFACT_DIR="$ARTIFACTS_DIR/$bead_id"

  # Resolve per-phase limits from RALPH_* vars
  local turns_var="PHASE_${phase}_MAX_TURNS"
  local max_turns="${!turns_var:-80}"

  local budget_var="PHASE_${phase}_BUDGET"
  local phase_budget="${!budget_var:-8.00}"

  local watchdog_var="PHASE_${phase}_WATCHDOG"
  local phase_watchdog="${!watchdog_var:-$WATCHDOG_THRESHOLD}"

  # Build sandbox settings from config
  local excluded_cmds="${RALPH_SANDBOX_EXCLUDED:-[]}"
  local webfetch_domains="${RALPH_WEBFETCH_ALLOWLIST:-[\"registry.npmjs.org\",\"github.com\"]}"

  # Build permissions allow list from webfetch domains
  local permissions_allow
  permissions_allow=$(echo "$webfetch_domains" | jq -r '[.[] | "WebFetch(domain:" + . + ")"] | tojson' 2>/dev/null) || permissions_allow='["WebFetch(domain:registry.npmjs.org)","WebFetch(domain:github.com)"]'

  local sandbox_settings
  if [[ "$phase" -eq 3 ]]; then
    sandbox_settings="{\"sandbox\":{\"enabled\":false},\"permissions\":{\"allow\":$permissions_allow}}"
  else
    sandbox_settings="{\"sandbox\":{\"enabled\":true,\"autoAllowBashIfSandboxed\":true,\"allowUnsandboxedCommands\":false,\"excludedCommands\":$excluded_cmds,\"network\":{\"allowLocalBinding\":true}},\"permissions\":{\"allow\":$permissions_allow}}"
  fi

  # Check for saved session ID
  local resume_flag=""
  local saved_session
  saved_session=$(get_saved_session_id "$bead_id" "$phase")
  if [[ -n "$saved_session" ]]; then
    resume_flag="--resume-session $saved_session"
    log_activity "Phase $phase ($phase_name) resuming session ${saved_session:0:12}..."
  fi

  # Prepare output file
  mkdir -p "$(dirname "$output_file")"
  : > "$output_file"

  # Timeout command
  local timeout_var="PHASE_${phase}_TIMEOUT"
  local phase_timeout="${!timeout_var:-1800}"

  local timeout_cmd
  if command -v timeout &>/dev/null; then
    timeout_cmd="timeout"
  elif command -v gtimeout &>/dev/null; then
    timeout_cmd="gtimeout"
  else
    log_activity "ERROR: Neither 'timeout' nor 'gtimeout' found. Install coreutils."
    rm -f "$temp_prompt"
    return 1
  fi

  log_activity "Phase $phase ($phase_name) limits: turns=$max_turns budget=\$${phase_budget} timeout=${phase_timeout}s watchdog=${phase_watchdog}s"

  # Launch orchestrator
  # shellcheck disable=SC2086
  "$timeout_cmd" "$phase_timeout" \
    npx ralph-wiggum orchestrate \
      --prompt-file "$temp_prompt" \
      --max-turns "$max_turns" \
      --max-budget "$phase_budget" \
      --sandbox-settings "$sandbox_settings" \
      $resume_flag \
    > "$output_file" 2>&1 &
  local orchestrator_pid=$!

  start_watchdog "$orchestrator_pid" "$output_file" "$phase_watchdog"
  start_stream_parser "$output_file"

  local exit_code=0
  wait "$orchestrator_pid" || exit_code=$?

  stop_watchdog
  stop_stream_parser
  rm -f "$temp_prompt"

  save_session_id "$bead_id" "$phase" "$output_file"
  log_phase_summary "$bead_id" "$phase" "$output_file"

  # Rate limit detection
  if [[ -f "$output_file" ]] && grep -qi '"status":"rate_limit"\|hit your limit\|rate limit\|resets.*America\|overloaded_error' "$output_file"; then
    log_activity "RATE LIMIT DETECTED in Phase $phase ($phase_name)"
    log_bead_activity "$bead_id" "Phase $phase ($phase_name) stopped due to rate limit"
    export RATE_LIMITED=true
    return 2
  fi

  if [[ $exit_code -eq 2 ]]; then
    log_activity "RATE LIMIT - orchestrator exit code 2"
    export RATE_LIMITED=true
    return 2
  fi

  if [[ $exit_code -ne 0 && $exit_code -ne 124 ]]; then
    local output_size=0
    [[ -f "$output_file" ]] && output_size=$(wc -c < "$output_file" | tr -d ' ')
    if [[ $output_size -lt 100 ]]; then
      log_activity "LIKELY RATE LIMIT - exit code $exit_code with minimal output ($output_size bytes)"
      export RATE_LIMITED=true
      return 2
    fi
  fi

  if [[ $exit_code -eq 124 ]]; then
    log_activity "Phase $phase ($phase_name) TIMED OUT after ${phase_timeout}s"
    log_bead_activity "$bead_id" "Phase $phase ($phase_name) timed out after ${phase_timeout}s"
    return 1
  fi

  if [[ $exit_code -ne 0 ]]; then
    log_activity "Phase $phase ($phase_name) exited with code $exit_code - checking artifacts"
    log_bead_activity "$bead_id" "Phase $phase ($phase_name) exited with code $exit_code"
  fi

  # Verify artifacts
  if verify_phase_complete "$bead_id" "$phase"; then
    log_activity "Phase $phase ($phase_name) VERIFIED - artifacts confirmed"
    log_bead_activity "$bead_id" "Phase $phase ($phase_name) completed and verified"
    export CURRENT_PHASE=""
    export CURRENT_BEAD_ID=""
    return 0
  else
    log_activity "Phase $phase ($phase_name) FAILED verification"
    log_bead_activity "$bead_id" "Phase $phase ($phase_name) failed artifact verification"
    export CURRENT_PHASE=""
    export CURRENT_BEAD_ID=""
    return 1
  fi
}
