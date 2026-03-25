#!/usr/bin/env bash
# ralph-monitor.sh — cmux 4-pane monitoring dashboard for Ralph Wiggum
#
# Usage: ralph monitor [ralph-beads options...]
#
# Creates a cmux workspace with:
#   ┌─────────────────────────────┬────────────────────────┐
#   │                             │  Activity Log          │
#   │  ralph-beads.sh output      ├────────────────────────┤
#   │  (main pane, ~70%)          │  Phase Output (NDJSON) │
#   │                             ├────────────────────────┤
#   │                             │  Dev Server Logs       │
#   └─────────────────────────────┴────────────────────────┘
#
# All CLI arguments are forwarded to ralph-beads.sh.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="${PROJECT_ROOT:-$(pwd)}"

# Read paths from config
ARTIFACTS_DIR="${RALPH_ARTIFACTS_DIR:-$PROJECT_ROOT/.beads/artifacts}"
[[ "$ARTIFACTS_DIR" != /* ]] && ARTIFACTS_DIR="$PROJECT_ROOT/$ARTIFACTS_DIR"

ACTIVITY_LOG="$PROJECT_ROOT/.beads/ralph-activity.md"
DEV_SERVER_LOG="$PROJECT_ROOT/.beads/dev-server.log"

# Check for cmux
if ! command -v cmux &>/dev/null; then
  echo "ERROR: cmux is not installed."
  echo "Install from: https://cmux.dev"
  exit 1
fi

# Ensure log directories exist
mkdir -p "$PROJECT_ROOT/.beads"
touch "$ACTIVITY_LOG"
touch "$DEV_SERVER_LOG"

PHASE_OUTPUT_CMD="echo 'Waiting for phase output...'; while true; do latest=\$(ls -t '$ARTIFACTS_DIR'/*/phase_*_output.log 2>/dev/null | head -1); if [ -n \"\$latest\" ]; then echo \"Following: \$latest\"; tail -f \"\$latest\" | while IFS= read -r line; do event=\$(echo \"\$line\" | jq -r '.event // empty' 2>/dev/null); case \"\$event\" in tool) name=\$(echo \"\$line\" | jq -r '.name // \"?\"' 2>/dev/null); echo \"⚙ \$name\";; text) echo \"✎ \$(echo \"\$line\" | jq -r '.content // \"\" | if length > 60 then .[0:60] + \"...\" else . end' 2>/dev/null)\";; result) echo \"✓ \$(echo \"\$line\" | jq -r '.status // \"?\"' 2>/dev/null) (\$(echo \"\$line\" | jq -r '.turns // 0' 2>/dev/null) turns)\";; *) ;; esac; done; fi; sleep 2; done"

DEV_LOG_CMD="while true; do if [ -f '$DEV_SERVER_LOG' ]; then tail -f '$DEV_SERVER_LOG' 2>/dev/null || true; else echo 'Waiting for dev server log...'; fi; sleep 3; done"

WS_OUTPUT=$(cmux new-workspace --cwd "$PROJECT_ROOT" \
  --command "PROJECT_ROOT=$PROJECT_ROOT $SCRIPT_DIR/ralph-beads.sh $*; echo '--- Ralph exited. Press enter to close. ---'; read")
WORKSPACE_ID=$(echo "$WS_OUTPUT" | grep -oE 'workspace:[0-9]+' | head -1)

if [[ -z "$WORKSPACE_ID" ]]; then
  echo "ERROR: Failed to create cmux workspace."
  echo "Output: $WS_OUTPUT"
  exit 1
fi

cmux rename-workspace --workspace "$WORKSPACE_ID" "Ralph Wiggum"

MAIN_SURFACE=$(cmux list-pane-surfaces --workspace "$WORKSPACE_ID" 2>/dev/null | grep -oE 'surface:[0-9]+' | head -1)

SPLIT1_OUTPUT=$(cmux new-split right --workspace "$WORKSPACE_ID")
ACTIVITY_SURFACE=$(echo "$SPLIT1_OUTPUT" | grep -oE 'surface:[0-9]+' | head -1)
cmux send --workspace "$WORKSPACE_ID" --surface "$ACTIVITY_SURFACE" "tail -f '$ACTIVITY_LOG'"
cmux send-key --workspace "$WORKSPACE_ID" --surface "$ACTIVITY_SURFACE" Enter
cmux rename-tab --workspace "$WORKSPACE_ID" --surface "$ACTIVITY_SURFACE" "Activity Log"

SPLIT2_OUTPUT=$(cmux new-split down --workspace "$WORKSPACE_ID" --surface "$ACTIVITY_SURFACE")
PHASE_SURFACE=$(echo "$SPLIT2_OUTPUT" | grep -oE 'surface:[0-9]+' | head -1)
cmux send --workspace "$WORKSPACE_ID" --surface "$PHASE_SURFACE" "$PHASE_OUTPUT_CMD"
cmux send-key --workspace "$WORKSPACE_ID" --surface "$PHASE_SURFACE" Enter
cmux rename-tab --workspace "$WORKSPACE_ID" --surface "$PHASE_SURFACE" "Phase Output"

SPLIT3_OUTPUT=$(cmux new-split down --workspace "$WORKSPACE_ID" --surface "$PHASE_SURFACE")
DEV_SURFACE=$(echo "$SPLIT3_OUTPUT" | grep -oE 'surface:[0-9]+' | head -1)
cmux send --workspace "$WORKSPACE_ID" --surface "$DEV_SURFACE" "$DEV_LOG_CMD"
cmux send-key --workspace "$WORKSPACE_ID" --surface "$DEV_SURFACE" Enter
cmux rename-tab --workspace "$WORKSPACE_ID" --surface "$DEV_SURFACE" "Dev Server"

if [[ -n "$MAIN_SURFACE" ]]; then
  cmux rename-tab --workspace "$WORKSPACE_ID" --surface "$MAIN_SURFACE" "Ralph Wiggum"
  MAIN_PANE=$(cmux list-panes --workspace "$WORKSPACE_ID" 2>/dev/null | grep -oE 'pane:[0-9]+' | head -1)
  if [[ -n "$MAIN_PANE" ]]; then
    cmux focus-pane --workspace "$WORKSPACE_ID" --pane "$MAIN_PANE"
  fi
fi

cmux select-workspace --workspace "$WORKSPACE_ID"

echo "Ralph monitor workspace created: $WORKSPACE_ID"
echo "Close with: cmux close-workspace --workspace $WORKSPACE_ID"
