#!/usr/bin/env bash
# ralph-tasks.sh — Task provider shim for bash scripts
#
# Dispatches to the configured task provider via `ralph task` CLI.
# Replaces direct `bd` calls in the engine scripts.
#
# Sourced by ralph-beads.sh. Do not execute directly.

# Get ready tasks as JSON array
ralph_task_ready() {
  ralph task ready --project-root "$PROJECT_ROOT" 2>/dev/null
}

# Get first ready task ID (for queue picking)
ralph_task_pick() {
  ralph task ready --project-root "$PROJECT_ROOT" 2>/dev/null \
    | jq -r '.[0].id // empty'
}

# Show task details as JSON
ralph_task_show() {
  local id="$1"
  ralph task show "$id" --project-root "$PROJECT_ROOT" 2>/dev/null
}

# Update task status
ralph_task_update() {
  local id="$1"
  local status="$2"
  ralph task update "$id" --status="$status" --project-root "$PROJECT_ROOT" 2>/dev/null
}

# Close a task with a reason
ralph_task_close() {
  local id="$1"
  local reason="$2"
  ralph task close "$id" --reason="$reason" --project-root "$PROJECT_ROOT" 2>/dev/null
}

# Add a label to a task
ralph_task_label() {
  local id="$1"
  local label="$2"
  ralph task label "$id" "$label" --project-root "$PROJECT_ROOT" 2>/dev/null
}

# Sync task state
ralph_task_sync() {
  ralph task sync --project-root "$PROJECT_ROOT" 2>/dev/null
}

# Check if task is closed (returns 0 if closed, 1 otherwise)
ralph_task_is_closed() {
  local id="$1"
  local status
  status=$(ralph task show "$id" --project-root "$PROJECT_ROOT" 2>/dev/null | jq -r '.status // empty')
  [[ "$status" == "closed" ]]
}
