#!/usr/bin/env bash
# ralph-beads.sh - Autonomous bead queue processor for Ralph Wiggum
#
# Usage: ralph run [options]    (wraps this script)
#
# Options:
#   --bead-id=<id>           Process specific bead instead of picking from queue
#   --single                 Process only one bead then exit
#   --max-iterations=N       Max iterations across all phases (default: 30)
#   --skip-infra             Skip infrastructure checks/startup
#   --watchdog-threshold=N   Seconds of inactivity before watchdog kills phase
#   --max-failures=N         Consecutive bead failures before circuit breaker trips
#
# Configuration is read from ralph.config.ts via RALPH_* environment variables.

set -euo pipefail

# Determine script location and source modules
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

# PROJECT_ROOT must be set by the CLI wrapper (ralph run)
PROJECT_ROOT="${PROJECT_ROOT:-$(pwd)}"

# shellcheck source=lib/ralph-config.sh
source "$SCRIPT_DIR/lib/ralph-config.sh"
# shellcheck source=lib/ralph-log.sh
source "$SCRIPT_DIR/lib/ralph-log.sh"
# shellcheck source=lib/ralph-infra.sh
source "$SCRIPT_DIR/lib/ralph-infra.sh"
# shellcheck source=lib/ralph-tasks.sh
source "$SCRIPT_DIR/lib/ralph-tasks.sh"
# shellcheck source=lib/ralph-state.sh
source "$SCRIPT_DIR/lib/ralph-state.sh"

parse_args() {
  for arg in "$@"; do
    case "$arg" in
      --max-iterations=*)       MAX_ITERATIONS="${arg#*=}" ;;
      --bead-id=*)              TARGET_BEAD="${arg#*=}" ;;
      --single)                 SINGLE_MODE=true ;;
      --skip-infra)             SKIP_INFRA=true ;;
      --watchdog-threshold=*)   WATCHDOG_THRESHOLD="${arg#*=}" ;;
      --max-failures=*)         MAX_CONSECUTIVE_FAILURES="${arg#*=}" ;;
    esac
  done
}

process_bead() {
  local bead_id="$1"
  CURRENT_BEAD="$bead_id"

  log_activity "Starting bead processing"
  ralph_task_update "$bead_id" "in_progress"

  local current_phase current_status start_phase
  current_phase=$(get_bead_phase "$bead_id")
  current_status=$(get_bead_status "$bead_id")
  log_activity "Current state: phase=$current_phase, status=$current_status"

  # Scaffold if needed (deterministic bash — no LLM call)
  if ! is_bead_initialized "$bead_id"; then
    log_activity "Scaffolding bead (deterministic bash — no LLM call)"
    scaffold_bead "$bead_id"
  fi

  start_phase=$(get_resume_phase "$current_status" "$current_phase")
  log_activity "Resuming from phase $start_phase"

  # Self-correction loop
  local max_fix="${RALPH_MAX_FIX_ITERATIONS:-3}"
  local fix_iteration=0

  while [[ $fix_iteration -lt $max_fix ]]; do
    for phase in $(seq "$start_phase" 3); do
      if [[ $TOTAL_ITERATIONS -ge $MAX_ITERATIONS ]]; then
        log_activity "Max iterations reached during Phase $phase"
        return 1
      fi

      run_phase "$bead_id" "$phase"
      local phase_result=$?
      if [[ $phase_result -eq 2 ]]; then return 2; fi
      if [[ $phase_result -ne 0 ]]; then
        log_activity "Phase $phase failed"
        return 1
      fi
    done

    if is_bead_closed "$bead_id"; then
      log_activity "SUCCESS - Bead closed"
      if git tag -l "bead-$bead_id" | grep -q "bead-$bead_id"; then
        log_activity "Tagged: bead-$bead_id (by Phase 3)"
      else
        log_activity "Warning: Phase 3 did not create git tag bead-$bead_id"
      fi
      BEADS_COMPLETED=$((BEADS_COMPLETED + 1))
      return 0
    fi

    local post_status
    post_status=$(get_bead_status "$bead_id")
    if [[ "$post_status" == "verification_failed" ]]; then
      fix_iteration=$((fix_iteration + 1))
      log_activity "Phase 3 verification failed - starting fix iteration $fix_iteration/$max_fix"
      start_phase=2
      continue
    fi

    break
  done

  log_activity "FAILED - Bead not closed after $fix_iteration fix iterations"
  ralph_task_label "$bead_id" "needs-human"
  BEADS_FAILED=$((BEADS_FAILED + 1))
  return 1
}

verify_prompt_files() {
  local missing_files=()
  for phase_file in "phase-1-planning.md" "phase-2-impl.md" "phase-3-verify.md"; do
    if [[ ! -f "$COMMANDS_DIR/$phase_file" ]]; then
      missing_files+=("$COMMANDS_DIR/$phase_file")
    fi
  done

  if [[ ${#missing_files[@]} -gt 0 ]]; then
    echo "ERROR: Missing prompt files:"
    printf '  %s\n' "${missing_files[@]}"
    echo ""
    echo "Run 'ralph init' to scaffold prompt files, or check your paths.commands config."
    exit 1
  fi
}

main() {
  echo "Ralph Wiggum - Queue Processor"
  echo "=============================="
  echo "Max iterations: $MAX_ITERATIONS"
  echo "Watchdog threshold: ${WATCHDOG_THRESHOLD}s"
  echo "Circuit breaker: $MAX_CONSECUTIVE_FAILURES consecutive failures"
  [[ -n "$TARGET_BEAD" ]] && echo "Target bead: $TARGET_BEAD"
  [[ "$SINGLE_MODE" == "true" ]] && echo "Mode: SINGLE (will exit after one bead)"
  echo ""

  verify_prompt_files

  if [[ "$SKIP_INFRA" != "true" ]]; then
    if ! setup_infrastructure; then
      echo "ERROR: Infrastructure setup failed"
      exit 1
    fi
  else
    echo "Skipping infrastructure checks (--skip-infra)"
    echo ""
  fi

  ralph_task_sync
  init_activity_log
  log_activity "Session started"

  while [[ $TOTAL_ITERATIONS -lt $MAX_ITERATIONS ]]; do
    local bead_id
    bead_id=$(pick_next_bead)

    if [[ -z "$bead_id" ]]; then
      log_activity "Queue empty - all beads processed"
      break
    fi

    if [[ "${SKIP_INFRA}" != "true" ]] && [[ $BEADS_COMPLETED -gt 0 || $BEADS_FAILED -gt 0 ]]; then
      if ! health_check_or_restart; then
        log_activity "STOPPING: Dev servers unrecoverable between beads"
        break
      fi
    fi

    process_bead "$bead_id"
    local bead_result=$?
    CURRENT_BEAD=""

    if [[ $bead_result -eq 2 ]] || [[ "${RATE_LIMITED:-}" == "true" ]]; then
      log_activity "Stopping due to rate limit"
      break
    fi

    if [[ $bead_result -ne 0 ]]; then
      CONSECUTIVE_FAILURES=$((CONSECUTIVE_FAILURES + 1))
      log_activity "Consecutive failures: $CONSECUTIVE_FAILURES/$MAX_CONSECUTIVE_FAILURES"
      if [[ $CONSECUTIVE_FAILURES -ge $MAX_CONSECUTIVE_FAILURES ]]; then
        echo ""
        echo "=============================================="
        echo "  CIRCUIT BREAKER TRIPPED"
        echo "  $CONSECUTIVE_FAILURES consecutive bead failures."
        echo "  Halting queue to prevent further waste."
        echo "=============================================="
        echo ""
        log_activity "CIRCUIT BREAKER TRIPPED after $CONSECUTIVE_FAILURES consecutive failures"
        break
      fi
    else
      CONSECUTIVE_FAILURES=0
    fi

    if [[ "$SINGLE_MODE" == "true" ]]; then
      log_activity "Single mode - exiting after one bead"
      break
    fi

    sleep 2
  done

  # Final summary
  echo ""
  if [[ "${RATE_LIMITED:-}" == "true" ]]; then
    echo "=== Session Stopped (Rate Limited) ==="
    log_activity "=== Session Stopped (Rate Limited) ==="
  elif [[ $CONSECUTIVE_FAILURES -ge $MAX_CONSECUTIVE_FAILURES ]]; then
    echo "=== Session Stopped (Circuit Breaker) ==="
    log_activity "=== Session Stopped (Circuit Breaker) ==="
  else
    echo "=== Session Complete ==="
    log_activity "=== Session Complete ==="
  fi
  log_activity "Total iterations: $TOTAL_ITERATIONS"
  log_activity "Beads completed: $BEADS_COMPLETED"
  log_activity "Beads failed: $BEADS_FAILED"

  echo "Total iterations: $TOTAL_ITERATIONS"
  echo "Beads completed: $BEADS_COMPLETED"
  echo "Beads failed: $BEADS_FAILED"

  if [[ -f "$COSTS_FILE" ]]; then
    local total_cost total_turns
    total_cost=$(jq -r '.totals.cost // 0' "$COSTS_FILE" 2>/dev/null) || total_cost="?"
    total_turns=$(jq -r '.totals.turns // 0' "$COSTS_FILE" 2>/dev/null) || total_turns="?"
    echo "Cumulative cost: \$${total_cost} (${total_turns} total turns across all sessions)"
    log_activity "Cumulative cost: \$${total_cost} (${total_turns} total turns)"
  fi

  ralph_task_sync
}

cleanup() {
  local exit_type="${1:-normal}"
  echo ""

  if [[ "$exit_type" == "interrupt" && -n "${CURRENT_BEAD_ID:-}" && -n "${CURRENT_PHASE:-}" ]]; then
    echo "Interrupt detected during Phase $CURRENT_PHASE of $CURRENT_BEAD_ID"
    mark_bead_interrupted "$CURRENT_BEAD_ID" "$CURRENT_PHASE"
    log_activity "Session interrupted by user (Ctrl+C) during Phase $CURRENT_PHASE"
  fi

  echo "Cleaning up..."
  stop_watchdog 2>/dev/null || true
  stop_stream_parser 2>/dev/null || true
  pkill -P $$ 2>/dev/null || true
  stop_dev_servers

  if [[ "$STARTED_INFRA" == "true" ]]; then
    local stop_cmd="${RALPH_INFRA_STOP_CMD:-}"
    if [[ -n "$stop_cmd" ]]; then
      echo "Note: Infrastructure still running. Stop with: $stop_cmd"
    fi
  fi

  ralph_task_sync 2>/dev/null || true
  log_activity "Session ended" 2>/dev/null || true
}

handle_interrupt() {
  cleanup "interrupt"
  exit 130
}

trap handle_interrupt INT TERM
trap cleanup EXIT
parse_args "$@"
main
