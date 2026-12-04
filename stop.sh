#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_DIR="$ROOT_DIR/.pids"

BACKEND_PID_FILE="$PID_DIR/backend.pid"
FRONTEND_PID_FILE="$PID_DIR/frontend.pid"

log_info() { printf '[stop.sh] %s\n' "$*"; }

is_windows_shell() {
  case "$(uname -s 2>/dev/null || echo "")" in
    MINGW*|MSYS*|CYGWIN*) return 0 ;;
    *) return 1 ;;
  esac
}

list_child_pids() {
  local parent_pid="$1"
  if command -v pgrep >/dev/null 2>&1; then
    pgrep -P "$parent_pid" 2>/dev/null || true
  elif ps -o pid= --ppid "$parent_pid" >/dev/null 2>&1; then
    ps -o pid= --ppid "$parent_pid" 2>/dev/null | tr -d ' ' || true
  fi
}

collect_descendants() {
  local pid="$1"
  local child
  for child in $(list_child_pids "$pid"); do
    if [[ -n "$child" && "$child" =~ ^[0-9]+$ ]]; then
      collect_descendants "$child"
      echo "$child"
    fi
  done
}

stop_process_tree() {
  local name="$1"
  local pid_file="$2"

  if [[ ! -f "$pid_file" ]]; then
    log_info "$name is not running (no PID file)."
    return 0
  fi

  local root_pid
  root_pid="$(tr -d '[:space:]' < "$pid_file")"
  if [[ ! "$root_pid" =~ ^[0-9]+$ ]]; then
    log_info "Invalid PID in $pid_file; removing stale PID file."
    rm -f "$pid_file"
    return 0
  fi

  if ! kill -0 "$root_pid" 2>/dev/null; then
    log_info "$name (PID $root_pid) is already stopped; cleaning PID file."
    rm -f "$pid_file"
    return 0
  fi

  log_info "Stopping $name (PID $root_pid) and its child processes..."

  if is_windows_shell && command -v taskkill >/dev/null 2>&1; then
    # Graceful tree termination first, then forced tree termination if still alive
    taskkill //PID "$root_pid" //T >/dev/null 2>&1 || true
    for _ in $(seq 1 10); do
      if ! kill -0 "$root_pid" 2>/dev/null; then
        break
      fi
      sleep 1
    done
    if kill -0 "$root_pid" 2>/dev/null; then
      taskkill //PID "$root_pid" //T //F >/dev/null 2>&1 || true
    fi
  else
    # Collect descendants bottom-up so child workers stop cleanly before parent
    local pids_to_stop=()
    local desc
    while IFS= read -r desc; do
      [[ -n "$desc" ]] && pids_to_stop+=("$desc")
    done < <(collect_descendants "$root_pid")
    pids_to_stop+=("$root_pid")

    local p
    for p in "${pids_to_stop[@]}"; do
      kill -TERM "$p" 2>/dev/null || true
    done

    for _ in $(seq 1 10); do
      local any_alive=0
      for p in "${pids_to_stop[@]}"; do
        if kill -0 "$p" 2>/dev/null; then
          any_alive=1
          break
        fi
      done
      if [[ "$any_alive" -eq 0 ]]; then
        break
      fi
      sleep 1
    done

    for p in "${pids_to_stop[@]}"; do
      if kill -0 "$p" 2>/dev/null; then
        kill -KILL "$p" 2>/dev/null || true
      fi
    done
  fi

  rm -f "$pid_file"
  log_info "$name stopped."
}

stop_process_tree "frontend" "$FRONTEND_PID_FILE"
stop_process_tree "backend" "$BACKEND_PID_FILE"

if [[ -d "$PID_DIR" ]] && [[ -z "$(ls -A "$PID_DIR" 2>/dev/null)" ]]; then
  rmdir "$PID_DIR" 2>/dev/null || true
fi

log_info "All application services stopped and PID files cleaned."
