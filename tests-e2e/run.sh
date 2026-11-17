#!/bin/sh
# One command for the browser tests: a throw-away database, seeded, with the test admin, on its own port.
# Your real data in server/data is not touched. Needs: client built (cd client && npm run build), server npm ci,
# python3 with playwright (pip install playwright==1.63.0; python -m playwright install chromium), npm ci --prefix tests-e2e.
#   sh tests-e2e/run.sh                 # all browser checks (qa_suite.py)
#   sh tests-e2e/run.sh responsive      # screen-size sweep (responsive_sweep.py)
set -eu
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(dirname "$HERE")
PORT=${PORT:-3100}; TMP=$(mktemp -d); LOG=$TMP/server.log
export PORT DB_FILE=$TMP/aarohi.db UPLOADS_DIR=$TMP/uploads PRIVATE_UPLOADS_DIR=$TMP/private \
  APP_URL=http://localhost:$PORT/aarohi MAIL_TRANSPORT=console SMS_PROVIDER=console NODE_ENV=development
[ -f "$HERE/node_modules/axe-core/axe.min.js" ] || npm ci --prefix "$HERE" --no-fund --no-audit
if curl -s -o /dev/null "http://localhost:$PORT/"; then echo "Port $PORT is already in use (another test run?). Stop it or set PORT=..."; exit 1; fi
cd "$ROOT/server"
npm run -s seed >/dev/null
npm run -s create-admin -- admin123@gmail.com 'admin@123' >/dev/null
node src/index.js >"$LOG" 2>&1 & PID=$!
trap 'kill $PID 2>/dev/null; rm -rf "$TMP"' EXIT INT TERM
i=0; until curl -sf "http://localhost:$PORT/aarohi/api/health" >/dev/null 2>&1 || curl -sf "http://localhost:$PORT/aarohi/" >/dev/null 2>&1; do
  i=$((i+1)); [ $i -gt 50 ] && { echo "Server did not start:"; cat "$LOG"; exit 1; }; sleep 0.2; done
export BASE_URL=http://localhost:$PORT/aarohi SERVER_LOG=$LOG
cd "$ROOT"
if [ "${1:-}" = responsive ]; then python3 -u "$HERE/responsive_sweep.py"; else python3 -u "$HERE/qa_suite.py"; fi
