#!/usr/bin/env bash
# ralph-infra.sh - Infrastructure management for Ralph Wiggum
#
# Uses RALPH_* config variables for all commands and ports.
# Handles Docker, infrastructure services, and dev server lifecycle.
#
# Sourced by ralph-beads.sh. Requires ralph-config.sh and ralph-log.sh.
# Do not execute directly.

# Check if Docker daemon is running (only if infrastructure needs it)
check_docker() {
  if ! docker info &>/dev/null; then
    echo "ERROR: Docker is not running."
    echo "Please start Docker Desktop and try again."
    return 1
  fi
  return 0
}

# Check if infrastructure services are running
check_infrastructure_running() {
  local health_cmd="${RALPH_INFRA_HEALTH_CMD:-}"
  if [[ -z "$health_cmd" ]]; then
    # No health command configured — assume running
    return 0
  fi
  if eval "$health_cmd" &>/dev/null; then
    return 0
  fi
  return 1
}

# Start infrastructure services
start_infrastructure() {
  local start_cmd="${RALPH_INFRA_START_CMD:-}"
  if [[ -z "$start_cmd" ]]; then
    # No start command — nothing to start
    return 0
  fi

  echo "Starting infrastructure services..."
  log_activity "Starting infrastructure services"

  cd "$PROJECT_ROOT" || return 1
  if eval "$start_cmd"; then
    STARTED_INFRA=true
    echo "Infrastructure started successfully"
    log_activity "Infrastructure started"
    sleep 5
    return 0
  else
    echo "ERROR: Failed to start infrastructure"
    log_activity "ERROR: Failed to start infrastructure"
    return 1
  fi
}

# Check if dev servers (web + API) are responding
check_dev_servers() {
  local web_port="${RALPH_WEB_PORT:-3000}"
  local api_port="${RALPH_API_PORT:-3001}"
  local health_endpoint="${RALPH_HEALTH_ENDPOINT:-/api/health/live}"
  local web_ok=false
  local api_ok=false

  # Check web server
  if curl -s --max-time 2 "http://localhost:${web_port}" &>/dev/null; then
    web_ok=true
  fi

  # Check API server
  if curl -s --max-time 2 "http://localhost:${api_port}${health_endpoint}" &>/dev/null; then
    api_ok=true
  fi

  if [[ "$web_ok" == "true" && "$api_ok" == "true" ]]; then
    return 0
  fi
  return 1
}

# Start dev servers in background
start_dev_servers() {
  local dev_cmd="${RALPH_DEV_CMD:-npm run dev}"

  echo "Starting dev servers..."
  log_activity "Starting dev servers"

  cd "$PROJECT_ROOT" || return 1

  # Start dev servers in background with logging
  mkdir -p "$(dirname "$DEV_SERVER_LOG")"
  eval "$dev_cmd" >> "$DEV_SERVER_LOG" 2>&1 &
  DEV_SERVER_PID=$!

  echo "Dev servers starting (PID: $DEV_SERVER_PID)"

  # Wait for servers to be ready (max 60 seconds)
  local max_wait=60
  local waited=0

  while [[ $waited -lt $max_wait ]]; do
    if check_dev_servers; then
      echo "Dev servers ready"
      log_activity "Dev servers started and ready"
      return 0
    fi
    sleep 2
    waited=$((waited + 2))
    echo "  Waiting for servers... (${waited}s)"
  done

  echo "ERROR: Dev servers failed to start within ${max_wait}s"
  log_activity "ERROR: Dev servers failed to start"
  return 1
}

# Stop dev servers if we started them
stop_dev_servers() {
  if [[ -n "$DEV_SERVER_PID" ]]; then
    echo "Stopping dev servers (PID: $DEV_SERVER_PID)..."
    kill "$DEV_SERVER_PID" 2>/dev/null || true
    pkill -P "$DEV_SERVER_PID" 2>/dev/null || true
    DEV_SERVER_PID=""
  fi
}

# Health-check dev servers and attempt restart if dead.
health_check_or_restart() {
  if check_dev_servers; then
    return 0
  fi

  log_activity "Dev servers unresponsive — attempting restart"
  stop_dev_servers

  if start_dev_servers; then
    log_activity "Dev servers recovered after restart"
    return 0
  fi

  log_activity "ERROR: Dev servers unrecoverable after restart attempt"
  return 1
}

# Full infrastructure setup: Docker → Services → Dev servers
setup_infrastructure() {
  echo ""
  echo "=== Infrastructure Setup ==="

  # 1. Check Docker if infrastructure needs it
  local infra_preset="${RALPH_INFRA_PRESET:-}"
  if [[ "$infra_preset" == "supabase" || "$infra_preset" == "docker-compose" ]]; then
    echo "Checking Docker..."
    if ! check_docker; then
      return 1
    fi
    echo "  Docker: OK"
  fi

  # 2. Check/start infrastructure services
  if [[ -n "${RALPH_INFRA_START_CMD:-}" ]]; then
    echo "Checking infrastructure services..."
    if check_infrastructure_running; then
      echo "  Infrastructure: Already running"
    else
      echo "  Infrastructure: Not running, starting..."
      if ! start_infrastructure; then
        return 1
      fi
    fi
  fi

  # 3. Check/start dev servers
  echo "Checking dev servers..."
  if check_dev_servers; then
    echo "  Dev servers: Already running"
  else
    echo "  Dev servers: Not running, starting..."
    if ! start_dev_servers; then
      return 1
    fi
  fi

  echo ""
  echo "Infrastructure ready!"
  echo "==========================="
  echo ""

  return 0
}
