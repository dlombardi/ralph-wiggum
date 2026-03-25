#!/usr/bin/env bash
# ralph-config.sh - Configuration loader for Ralph Wiggum
#
# Sources the resolved config (cached RALPH_* vars from ralph.config.ts).
# Falls back to sensible defaults if no config is available.
#
# Sourced by ralph-beads.sh and other Ralph scripts.
# Do not execute directly.

# Ensure PROJECT_ROOT is set (can be overridden before sourcing)
PROJECT_ROOT="${PROJECT_ROOT:-$(pwd)}"

# Source resolved config if available (cached by ralph resolve-config)
RESOLVED_CONFIG="$PROJECT_ROOT/.ralph/.resolved-config.sh"
if [[ -f "$RESOLVED_CONFIG" ]]; then
  # shellcheck source=/dev/null
  source "$RESOLVED_CONFIG"
else
  # Attempt to resolve on-the-fly (requires ralph CLI to be installed)
  if command -v ralph &>/dev/null; then
    ralph resolve-config --project-root "$PROJECT_ROOT" > "$RESOLVED_CONFIG" 2>/dev/null || true
    if [[ -f "$RESOLVED_CONFIG" ]]; then
      # shellcheck source=/dev/null
      source "$RESOLVED_CONFIG"
    fi
  fi
fi

# Core paths (from config or defaults)
ACTIVITY_FILE="$PROJECT_ROOT/.beads/ralph-activity.md"
COMMANDS_DIR="${RALPH_COMMANDS_DIR:-$PROJECT_ROOT/.claude/commands}"
ARTIFACTS_DIR="${RALPH_ARTIFACTS_DIR:-$PROJECT_ROOT/.beads/artifacts}"

# Make paths absolute if relative
[[ "$COMMANDS_DIR" != /* ]] && COMMANDS_DIR="$PROJECT_ROOT/$COMMANDS_DIR"
[[ "$ARTIFACTS_DIR" != /* ]] && ARTIFACTS_DIR="$PROJECT_ROOT/$ARTIFACTS_DIR"

# Defaults (can be overridden via environment or args)
MAX_ITERATIONS="${MAX_ITERATIONS:-30}"

# Phase timeouts (from config or defaults)
PHASE_1_TIMEOUT="${RALPH_PHASE_1_TIMEOUT:-1800}"
PHASE_2_TIMEOUT="${RALPH_PHASE_2_TIMEOUT:-3600}"
PHASE_3_TIMEOUT="${RALPH_PHASE_3_TIMEOUT:-900}"

# Per-phase turn limits
PHASE_1_MAX_TURNS="${RALPH_PHASE_1_MAX_TURNS:-25}"
PHASE_2_MAX_TURNS="${RALPH_PHASE_2_MAX_TURNS:-80}"
PHASE_3_MAX_TURNS="${RALPH_PHASE_3_MAX_TURNS:-30}"

# Per-phase budget limits in USD
PHASE_1_BUDGET="${RALPH_PHASE_1_BUDGET:-2.00}"
PHASE_2_BUDGET="${RALPH_PHASE_2_BUDGET:-8.00}"
PHASE_3_BUDGET="${RALPH_PHASE_3_BUDGET:-3.00}"

# Watchdog inactivity thresholds
WATCHDOG_THRESHOLD="${WATCHDOG_THRESHOLD:-300}"
PHASE_1_WATCHDOG="${RALPH_PHASE_1_WATCHDOG:-300}"
PHASE_2_WATCHDOG="${RALPH_PHASE_2_WATCHDOG:-600}"
PHASE_3_WATCHDOG="${RALPH_PHASE_3_WATCHDOG:-300}"

# Circuit breaker
MAX_CONSECUTIVE_FAILURES="${RALPH_MAX_CONSECUTIVE_FAILURES:-3}"

# Dev server log path
DEV_SERVER_LOG="${PROJECT_ROOT}/.beads/dev-server.log"

# Cost tracking file
COSTS_FILE="${PROJECT_ROOT}/.beads/ralph-costs.json"

# Circuit breaker counter (session-scoped, reset on success)
CONSECUTIVE_FAILURES=0

# State counters (modified during execution)
TOTAL_ITERATIONS=0
BEADS_COMPLETED=0
BEADS_FAILED=0
CURRENT_BEAD=""

# Flags (set via argument parsing)
TARGET_BEAD=""
SINGLE_MODE=false
SKIP_INFRA=false

# Infrastructure state (tracked for cleanup)
DEV_SERVER_PID=""
STARTED_INFRA=false

# Background process PIDs (managed by ralph-state.sh helpers)
WATCHDOG_PID=""
STREAM_PARSER_PID=""

# Current execution context (for interrupt handling)
CURRENT_PHASE=""
CURRENT_BEAD_ID=""
