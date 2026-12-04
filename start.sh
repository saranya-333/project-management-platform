#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
PID_DIR="$ROOT_DIR/.pids"
LOG_DIR="$ROOT_DIR/logs"

BACKEND_PID_FILE="$PID_DIR/backend.pid"
FRONTEND_PID_FILE="$PID_DIR/frontend.pid"

SEED_DEMO="false"
for arg in "$@"; do
  case "$arg" in
    --demo)
      SEED_DEMO="true"
      ;;
    -h|--help)
      echo "Usage: ./start.sh [--demo]"
      echo "  --demo   Seed sample PM, developers, project, tasks, and comments"
      exit 0
      ;;
    *)
      echo "Unknown option: $arg" >&2
      exit 1
      ;;
  esac
done

log_info()  { printf '[start.sh] %s\n' "$*"; }
log_error() { printf '[start.sh] ERROR: %s\n' "$*" >&2; }

# ------------------------------------------------------------------------------
# 1. Load & validate environment configuration
# ------------------------------------------------------------------------------
if [[ -f "$ROOT_DIR/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT_DIR/.env"
  set +a
elif [[ -f "$BACKEND_DIR/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$BACKEND_DIR/.env"
  set +a
else
  log_error "No .env file found. Copy .env.example to .env (or backend/.env) and configure PostgreSQL & JWT settings first."
  exit 1
fi

BACKEND_HOST="${BACKEND_HOST:-0.0.0.0}"
BACKEND_PORT="${BACKEND_PORT:-8000}"
FRONTEND_PORT="${FRONTEND_PORT:-3000}"
FRONTEND_MODE="${FRONTEND_MODE:-dev}"
export NEXT_PUBLIC_API_URL="${NEXT_PUBLIC_API_URL:-http://localhost:${BACKEND_PORT}/api/v1}"

if [[ -z "${DATABASE_URL:-}" ]]; then
  log_error "DATABASE_URL is not set. Please configure DATABASE_URL in .env."
  exit 1
fi

if [[ -z "${JWT_SECRET_KEY:-}" ]]; then
  log_error "JWT_SECRET_KEY is not set. Please configure JWT_SECRET_KEY in .env."
  exit 1
fi

# ------------------------------------------------------------------------------
# 2. Check prerequisites (Python, backend deps, Node/npm, frontend deps)
# ------------------------------------------------------------------------------
PYTHON_BIN=""
if [[ -x "$BACKEND_DIR/.venv/bin/python" ]]; then
  PYTHON_BIN="$BACKEND_DIR/.venv/bin/python"
elif [[ -x "$BACKEND_DIR/.venv/Scripts/python.exe" ]]; then
  PYTHON_BIN="$BACKEND_DIR/.venv/Scripts/python.exe"
elif command -v python3 >/dev/null 2>&1; then
  PYTHON_BIN="$(command -v python3)"
elif command -v python >/dev/null 2>&1; then
  PYTHON_BIN="$(command -v python)"
else
  log_error "Python 3.11+ was not found on PATH and backend/.venv does not exist."
  exit 1
fi

if ! "$PYTHON_BIN" -c "import fastapi, uvicorn, sqlalchemy, alembic, psycopg" >/dev/null 2>&1; then
  log_error "Required Python packages are missing for $PYTHON_BIN."
  log_error "Install them with: cd backend && python -m venv .venv && pip install -r requirements.txt"
  exit 1
fi

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  log_error "Node.js and npm are required to run the Next.js frontend."
  exit 1
fi

if [[ ! -d "$FRONTEND_DIR/node_modules" ]]; then
  log_error "frontend/node_modules not found. Install dependencies first: cd frontend && npm install"
  exit 1
fi

# ------------------------------------------------------------------------------
# 3. Ensure services are not already running
# ------------------------------------------------------------------------------
mkdir -p "$PID_DIR" "$LOG_DIR"

is_pid_running() {
  local pid_file="$1"
  if [[ -f "$pid_file" ]]; then
    local pid
    pid="$(tr -d '[:space:]' < "$pid_file")"
    if [[ "$pid" =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null; then
      return 0
    fi
    rm -f "$pid_file"
  fi
  return 1
}

if is_pid_running "$BACKEND_PID_FILE" || is_pid_running "$FRONTEND_PID_FILE"; then
  log_error "Application services appear to be running already. Run ./stop.sh first."
  exit 1
fi

# ------------------------------------------------------------------------------
# 4. Run database migrations & seed initial data
# ------------------------------------------------------------------------------
log_info "Running Alembic database migrations..."
if ! (cd "$BACKEND_DIR" && "$PYTHON_BIN" -m alembic upgrade head); then
  log_error "Database migration failed. Ensure PostgreSQL is running and DATABASE_URL is reachable."
  exit 1
fi

log_info "Seeding initial database records..."
if [[ "$SEED_DEMO" == "true" ]]; then
  (cd "$BACKEND_DIR" && "$PYTHON_BIN" -m app.seed --demo)
else
  (cd "$BACKEND_DIR" && "$PYTHON_BIN" -m app.seed)
fi

# ------------------------------------------------------------------------------
# 5. Start FastAPI Backend & Next.js Frontend
# ------------------------------------------------------------------------------
cleanup_on_failure() {
  log_error "Startup failed. Cleaning up started services..."
  "$ROOT_DIR/stop.sh" >/dev/null 2>&1 || true
}

log_info "Starting FastAPI backend on port ${BACKEND_PORT}..."
(
  cd "$BACKEND_DIR"
  exec "$PYTHON_BIN" -m uvicorn app.main:app --host "$BACKEND_HOST" --port "$BACKEND_PORT"
) >"$LOG_DIR/backend.log" 2>&1 &
BACKEND_PID=$!
echo "$BACKEND_PID" > "$BACKEND_PID_FILE"

log_info "Starting Next.js frontend on port ${FRONTEND_PORT} (mode: ${FRONTEND_MODE})..."
(
  cd "$FRONTEND_DIR"
  if [[ "$FRONTEND_MODE" == "prod" ]]; then
    if [[ ! -f "$FRONTEND_DIR/.next/BUILD_ID" ]]; then
      npm run build
    fi
    exec npm run start -- --port "$FRONTEND_PORT"
  else
    exec npm run dev -- --port "$FRONTEND_PORT"
  fi
) >"$LOG_DIR/frontend.log" 2>&1 &
FRONTEND_PID=$!
echo "$FRONTEND_PID" > "$FRONTEND_PID_FILE"

# ------------------------------------------------------------------------------
# 6. Wait for readiness
# ------------------------------------------------------------------------------
check_http() {
  local url="$1"
  "$PYTHON_BIN" - "$url" <<'PY'
import sys, urllib.request
try:
    with urllib.request.urlopen(sys.argv[1], timeout=2) as resp:
        sys.exit(0 if 200 <= resp.status < 500 else 1)
except Exception:
    sys.exit(1)
PY
}

log_info "Waiting for services to become ready..."
READY=0
for _ in $(seq 1 30); do
  if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
    log_error "Backend process exited unexpectedly. Recent log output:"
    tail -n 30 "$LOG_DIR/backend.log" >&2 || true
    cleanup_on_failure
    exit 1
  fi
  if ! kill -0 "$FRONTEND_PID" 2>/dev/null; then
    log_error "Frontend process exited unexpectedly. Recent log output:"
    tail -n 30 "$LOG_DIR/frontend.log" >&2 || true
    cleanup_on_failure
    exit 1
  fi

  if check_http "http://127.0.0.1:${BACKEND_PORT}/api/v1/health" && \
     check_http "http://127.0.0.1:${FRONTEND_PORT}"; then
    READY=1
    break
  fi
  sleep 1
done

if [[ "$READY" -ne 1 ]]; then
  log_error "Services did not respond within 30 seconds. Check logs in $LOG_DIR."
  cleanup_on_failure
  exit 1
fi

log_info "Application is running!"
log_info "  Frontend:     http://localhost:${FRONTEND_PORT}"
log_info "  Backend API:  http://localhost:${BACKEND_PORT}/api/v1"
log_info "  Swagger Docs: http://localhost:${BACKEND_PORT}/docs"
log_info "  Logs:         $LOG_DIR/backend.log , $LOG_DIR/frontend.log"
log_info "Run ./stop.sh to gracefully stop all services."
