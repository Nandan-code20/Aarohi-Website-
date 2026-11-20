#!/bin/sh
# Put a new version of Aarohi live (also the first time). Builds it next to the running one, backs up the database,
# switches over, and checks the health page; if the new version does not answer, it switches back automatically.
#   sudo sh deploy/update.sh /home/me/aarohi-app-phase2E.zip      (the zip you received)
#   sudo sh deploy/update.sh /home/me/aarohi-app                   (or an unpacked folder)
set -eu
[ "$(id -u)" = 0 ] || { echo "Run with sudo."; exit 1; }
SRC=${1:?Give the aarohi-app zip file or folder}
ENV_FILE=/etc/aarohi/aarohi.env
ROOT=/opt/aarohi
KEEP_RELEASES=5
[ -f "$ENV_FILE" ] || { echo "$ENV_FILE is missing: run deploy/install.sh first."; exit 1; }

# read one setting from the env file (last value wins; comments and quotes removed)
setting() { sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1 | sed 's/[[:space:]]#.*$//; s/^["'"'"']//; s/["'"'"']$//'; }
if grep -q '^BASE_PATH=' "$ENV_FILE"; then BASE=$(setting BASE_PATH); else BASE=/aarohi; fi
BASE=$(printf '%s' "$BASE" | sed 's:/*$::'); [ "$BASE" = "" ] || case "$BASE" in /*) ;; *) BASE="/$BASE";; esac
PORT=$(setting PORT); PORT=${PORT:-3000}
DB_FILE=$(setting DB_FILE)
HEALTH="http://127.0.0.1:$PORT$BASE/api/health"

STAMP=$(date +%Y%m%d-%H%M%S)
REL="$ROOT/releases/$STAMP"
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
if [ -f "$SRC" ]; then command -v unzip >/dev/null 2>&1 || { echo "Install unzip first: sudo apt install unzip"; exit 1; }; unzip -q "$SRC" -d "$TMP"; APP=$(dirname "$(find "$TMP" -maxdepth 3 -name package.json -path '*/server/package.json' | head -n 1)")/..; else APP="$SRC"; fi
[ -f "$APP/server/package.json" ] && [ -f "$APP/client/package.json" ] || { echo "No aarohi-app (server/ and client/) found in $SRC"; exit 1; }

echo "1/6 Copying the new version to $REL"
mkdir -p "$REL"
tar -C "$APP" --exclude=node_modules --exclude=./server/data --exclude=./server/.env --exclude=./client/dist \
    --exclude=./client/dist-demo --exclude=.git -cf - . | tar -C "$REL" -xf -
ln -s "$ENV_FILE" "$REL/server/.env"
chown -R aarohi:aarohi "$REL"; chown -h root:root "$REL/server/.env"

echo "2/6 Building the website for '${BASE:-/}'"
sudo -u aarohi -H sh -c "cd '$REL/client' && npm ci --no-audit --no-fund --loglevel=error && VITE_BASE='$BASE/' npm run --silent build >/dev/null && rm -rf node_modules"
echo "3/6 Installing the server's libraries"
sudo -u aarohi -H sh -c "cd '$REL/server' && npm ci --omit=dev --no-audit --no-fund --loglevel=error"

if [ -n "$DB_FILE" ] && [ -f "$DB_FILE" ]; then
  echo "4/6 Backing up the database"
  sudo -u aarohi -H sh -c "cd '$REL/server' && node scripts/backup.js /var/backups/aarohi/db"
else
  echo "4/6 No database yet (first install): nothing to back up"
fi

echo "5/6 Switching to the new version"
PREV=$(readlink -f "$ROOT/current" 2>/dev/null || true)
ln -sfn "$REL" "$ROOT/current.new" && mv -T "$ROOT/current.new" "$ROOT/current"
systemctl restart aarohi

# wait up to 30 s for the health page; returns 0 when it answers
healthy() { i=0; while [ $i -lt 30 ]; do curl -fsS --max-time 3 "$HEALTH" >/dev/null 2>&1 && return 0; i=$((i + 1)); sleep 1; done; return 1; }

echo "6/6 Checking $HEALTH"
if ! healthy; then
  echo "The new version did not answer within 30 s. Last log lines:"; journalctl -u aarohi -n 30 --no-pager 2>/dev/null || true
  if [ -n "$PREV" ] && [ -d "$PREV" ]; then
    ln -sfn "$PREV" "$ROOT/current.new" && mv -T "$ROOT/current.new" "$ROOT/current"
    systemctl restart aarohi
    if healthy; then echo "Switched back to $(basename "$PREV"); the site answers again. The failed version stays in $REL for inspection."
    else echo "Switched back to $(basename "$PREV"), but it does not answer either: check  journalctl -u aarohi -n 50"; fi
  fi
  exit 1
fi

# keep the newest releases (never the live one)
ls -1d "$ROOT"/releases/*/ 2>/dev/null | sed 's:/$::' | sort -r | tail -n +$((KEEP_RELEASES + 1)) | while read -r old; do
  [ "$(readlink -f "$ROOT/current")" = "$old" ] || rm -rf "$old"
done
# keep the backup timetable (and the backup e-mails) in step with this version
if [ -f "$REL/deploy/aarohi.cron" ] && ! cmp -s "$REL/deploy/aarohi.cron" /etc/cron.d/aarohi; then install -o root -g root -m 644 "$REL/deploy/aarohi.cron" /etc/cron.d/aarohi && echo "Backup timetable updated (/etc/cron.d/aarohi)."; fi
echo "Live: $(basename "$REL")  ($HEALTH answers)"
if [ -n "$DB_FILE" ] && ! sudo -u aarohi -H sh -c "cd '$REL/server' && node -e \"process.exit(require('better-sqlite3')('$DB_FILE',{readonly:true}).prepare('SELECT COUNT(*) FROM products').pluck().get()>0?0:1)\"" 2>/dev/null; then
  echo "The shop is empty. First time only:  sudo sh $ROOT/current/deploy/run.sh seed"
  echo "                                     sudo sh $ROOT/current/deploy/run.sh create-admin <admin e-mail> '<temporary password>'"
fi
