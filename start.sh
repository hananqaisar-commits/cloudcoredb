#!/usr/bin/env bash

set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOG_DIR="$ROOT/logs"

BACKEND_PID=""
FRONTEND_PID=""
USE_SESSION=0

mkdir -p "$LOG_DIR"
cd "$ROOT"

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'

info() {
    echo -e "${GREEN}[CloudCoreDB]${NC} $1"
}

warn() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Stop application processes
stop_process() {
    local pid="${1:-}"

    [[ -z "$pid" ]] && return 0

    if [[ "$USE_SESSION" == "1" ]]; then
        kill -TERM -- "-$pid" 2>/dev/null || true
    else
        kill -TERM "$pid" 2>/dev/null || true
    fi
}

cleanup() {
    trap - EXIT INT TERM

    echo
    info "Stopping CloudCoreDB..."

    stop_process "$FRONTEND_PID"
    stop_process "$BACKEND_PID"

    sleep 1

    if [[ "$USE_SESSION" == "1" ]]; then
        [[ -n "$FRONTEND_PID" ]] && kill -KILL -- "-$FRONTEND_PID" 2>/dev/null || true
        [[ -n "$BACKEND_PID" ]] && kill -KILL -- "-$BACKEND_PID" 2>/dev/null || true
    fi

    info "Applications stopped. MySQL remains running."
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# ==========================================
# 1. PROJECT STRUCTURE CHECK
# ==========================================

info "Checking CloudCoreDB project files..."

REQUIRED_FILES=(
    ".env"
    "requirements.txt"
    "backend/main.py"
    "backend/database/connection.py"
    "frontend/package.json"
    "database/install_runtime_procedures.py"
)

for file in "${REQUIRED_FILES[@]}"; do
    if [[ ! -f "$ROOT/$file" ]]; then
        error "Missing file: $file"
        exit 1
    fi
done

info "Project structure OK."

# ==========================================
# 2. PYTHON VIRTUAL ENVIRONMENT
# ==========================================

info "Activating Python environment..."

if [[ ! -f "$ROOT/.venv/bin/activate" ]]; then
    error ".venv not found."
    exit 1
fi

source "$ROOT/.venv/bin/activate"

# ==========================================
# 3. LOAD ENVIRONMENT CONFIGURATION
# ==========================================

info "Loading .env configuration..."

set -a
source "$ROOT/.env"
set +a

# Support both naming conventions
DB_USER="${CLOUDCOREDB_DB_USER:-${DB_USER:-}}"
DB_PASSWORD="${CLOUDCOREDB_DB_PASSWORD:-${DB_PASSWORD:-}}"
DB_NAME="${CLOUDCOREDB_DB_NAME:-${DB_NAME:-}}"
DB_HOST="${CLOUDCOREDB_DB_HOST:-${DB_HOST:-127.0.0.1}}"
DB_PORT="${CLOUDCOREDB_DB_PORT:-${DB_PORT:-3306}}"

if [[ -z "$DB_USER" || -z "$DB_PASSWORD" || -z "$DB_NAME" ]]; then
    error "Database credentials are missing in .env."
    exit 1
fi

export CLOUDCOREDB_DB_USER="$DB_USER"
export CLOUDCOREDB_DB_PASSWORD="$DB_PASSWORD"
export CLOUDCOREDB_DB_NAME="$DB_NAME"
export CLOUDCOREDB_DB_HOST="$DB_HOST"
export CLOUDCOREDB_DB_PORT="$DB_PORT"

info "Environment configuration loaded."

# ==========================================
# 4. CHECK PYTHON DEPENDENCIES
# ==========================================

info "Checking Python dependencies..."

if ! python3 -c "import fastapi, uvicorn, mysql.connector, dotenv, psycopg" 2>/dev/null; then

    warn "Some Python dependencies are missing."

    python3 -m pip install -r requirements.txt

fi

# Verify actual backend imports
info "Validating FastAPI application..."

python3 -c "from backend.main import app" || {
    error "Backend application imports failed."
    exit 1
}

info "Backend dependencies OK."

# ==========================================
# 5. CHECK NODE AND NPM
# ==========================================

info "Checking Node.js and npm..."

if ! command -v node >/dev/null 2>&1; then
    error "Node.js is not installed."
    exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
    error "npm is not installed."
    exit 1
fi

# ==========================================
# 6. START MYSQL SERVICE
# ==========================================

info "Checking MySQL service..."

db_port_open() {
    python3 - "$DB_HOST" "$DB_PORT" <<'PY'
import socket
import sys

host = sys.argv[1]
port = int(sys.argv[2])

try:
    with socket.create_connection((host, port), timeout=2):
        sys.exit(0)
except OSError:
    sys.exit(1)
PY
}

if ! db_port_open; then

    warn "MySQL is not responding. Starting service..."

    if command -v systemctl >/dev/null 2>&1; then
        sudo systemctl start mysql ||
        sudo systemctl start mariadb ||
        true
    else
        sudo service mysql start ||
        sudo service mariadb start ||
        true
    fi

fi

MYSQL_READY=false

for i in $(seq 1 15); do

    if db_port_open; then
        MYSQL_READY=true
        break
    fi

    sleep 1
done

if [[ "$MYSQL_READY" != "true" ]]; then
    error "MySQL is not responding on $DB_HOST:$DB_PORT."
    exit 1
fi

info "MySQL service is running."

# ==========================================
# 7. TEST DATABASE CONNECTION
# ==========================================

info "Testing CloudCoreDB database connection..."

python3 - <<'PY'
import sys
from backend.database.connection import get_connection

try:
    connection = get_connection()
    connection.close()
    print("[SUCCESS] CloudCoreDB database connection established.")

except Exception as exc:
    print(f"[ERROR] Database connection failed: {exc}", file=sys.stderr)
    sys.exit(1)
PY

info "Installing dashboard and VM stored procedures..."
"$ROOT/.venv/bin/python" "$ROOT/database/install_runtime_procedures.py"

# ==========================================
# 8. FRONTEND DEPENDENCIES
# ==========================================

info "Checking frontend packages..."

if [[ ! -d "$ROOT/frontend/node_modules" ]] ||
   [[ ! -x "$ROOT/frontend/node_modules/.bin/vite" ]]; then

    info "Installing frontend dependencies..."

    (
        cd "$ROOT/frontend"
        npm install
    )

fi

info "Frontend dependencies OK."

# ==========================================
# 9. CHECK APPLICATION PORTS
# ==========================================

info "Checking application ports..."

if ! command -v ss >/dev/null 2>&1; then
    error "The ss command is required. Install iproute2."
    exit 1
fi

check_port() {
    local port="$1"

    if ss -ltnH | awk -v p=":$port" '$4 ~ (p "$") {found=1} END {exit !found}'; then
        error "Port $port is already occupied."
        return 1
    fi

    return 0
}

check_port 8000 || exit 1
check_port 5500 || exit 1

# ==========================================
# 10. PROCESS MANAGEMENT
# ==========================================

if command -v setsid >/dev/null 2>&1; then
    USE_SESSION=1
else
    warn "setsid not available; using regular process management."
fi

# ==========================================
# 11. START FASTAPI BACKEND
# ==========================================

info "Starting FastAPI backend..."

if [[ "$USE_SESSION" == "1" ]]; then

    setsid python3 -m uvicorn backend.main:app \
        --host 127.0.0.1 \
        --port 8000 \
        > "$LOG_DIR/backend.log" 2>&1 &

else

    python3 -m uvicorn backend.main:app \
        --host 127.0.0.1 \
        --port 8000 \
        > "$LOG_DIR/backend.log" 2>&1 &

fi

BACKEND_PID=$!

info "Backend process started. PID: $BACKEND_PID"

# ==========================================
# 12. WAIT FOR BACKEND
# ==========================================

info "Waiting for backend..."

wait_for_port() {
    local pid="$1"
    local port="$2"
    local log="$3"
    local name="$4"

    for i in $(seq 1 30); do

        if ! kill -0 "$pid" 2>/dev/null; then
            error "$name process exited."
            tail -n 60 "$log"
            return 1
        fi

        if bash -c 'exec 3<>"/dev/tcp/127.0.0.1/$1"' _ "$port" 2>/dev/null; then
            return 0
        fi

        sleep 1
    done

    error "$name failed to start on port $port."
    tail -n 60 "$log"
    return 1
}

wait_for_port "$BACKEND_PID" 8000 "$LOG_DIR/backend.log" "Backend" || exit 1
if ! command -v curl >/dev/null 2>&1; then
    error "curl is required for the backend health check."
    exit 1
fi
for i in $(seq 1 20); do
    curl -fsS http://127.0.0.1:8000/openapi.json >/dev/null 2>&1 && break
    sleep 1
done
if ! curl -fsS http://127.0.0.1:8000/openapi.json >/dev/null 2>&1; then
    error "Backend health check failed."
    tail -n 60 "$LOG_DIR/backend.log"
    exit 1
fi

info "Backend ready: http://127.0.0.1:8000"

# ==========================================
# 13. START VITE FRONTEND
# ==========================================

info "Starting Vite frontend..."

if [[ "$USE_SESSION" == "1" ]]; then

    setsid bash -c 'cd "$1" && exec npm run dev' \
        _ "$ROOT/frontend" \
        > "$LOG_DIR/frontend.log" 2>&1 &

else

    (
        cd "$ROOT/frontend"
        exec npm run dev
    ) > "$LOG_DIR/frontend.log" 2>&1 &

fi

FRONTEND_PID=$!

info "Frontend process started. PID: $FRONTEND_PID"

# ==========================================
# 14. WAIT FOR FRONTEND
# ==========================================

info "Waiting for frontend..."

wait_for_port "$FRONTEND_PID" 5500 "$LOG_DIR/frontend.log" "Frontend" || exit 1

# ==========================================
# 15. FINAL APPLICATION STATUS
# ==========================================

echo
echo "=============================================="
echo "          CLOUDCOREDB IS RUNNING"
echo "=============================================="
echo
echo " FRONTEND:"
echo " http://127.0.0.1:5500/"
echo
echo " DASHBOARD:"
echo " http://127.0.0.1:5500/dashboard.html"
echo
echo " AUTHENTICATION:"
echo " http://127.0.0.1:5500/auth.html"
echo
echo " BACKEND:"
echo " http://127.0.0.1:8000"
echo
echo " API DOCUMENTATION:"
echo " http://127.0.0.1:8000/docs"
echo
echo " DATABASE:"
echo " $DB_HOST:$DB_PORT / $DB_NAME"
echo
echo " LOGS:"
echo " $LOG_DIR/backend.log"
echo " $LOG_DIR/frontend.log"
echo
echo " Press CTRL+C to stop the applications."
echo "=============================================="

# ==========================================
# 16. MONITOR PROCESSES
# ==========================================

while true; do

    if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
        error "Backend stopped unexpectedly."
        tail -n 60 "$LOG_DIR/backend.log"
        exit 1
    fi

    if ! kill -0 "$FRONTEND_PID" 2>/dev/null; then
        error "Frontend stopped unexpectedly."
        tail -n 60 "$LOG_DIR/frontend.log"
        exit 1
    fi

    sleep 2

done
