#!/bin/sh
# Daily backup (run by cron as the aarohi user, see deploy/aarohi.cron; can also be run by hand:
#   sudo -u aarohi sh /opt/aarohi/current/deploy/backup.sh
# - database: dated, checked copies in /var/backups/aarohi/db (kept BACKUP_KEEP_DAYS days, default 14)
# - photos and private custom-order pictures: mirrored to /var/backups/aarohi/files (files are never deleted there)
# Copy /var/backups/aarohi to another machine or cloud storage too (docs/DEPLOYMENT.md, Backups).
set -eu
BACKUP_DIR=${BACKUP_DIR:-/var/backups/aarohi}
DATA_DIR=${DATA_DIR:-/var/lib/aarohi}
cd /opt/aarohi/current/server
node scripts/backup.js "$BACKUP_DIR/db"
mkdir -p "$BACKUP_DIR/files"
for d in uploads private; do
  [ -d "$DATA_DIR/$d" ] || continue
  if command -v rsync >/dev/null 2>&1; then rsync -a "$DATA_DIR/$d/" "$BACKUP_DIR/files/$d/"; else mkdir -p "$BACKUP_DIR/files/$d" && cp -a -u "$DATA_DIR/$d/." "$BACKUP_DIR/files/$d/"; fi
done
echo "Files mirrored: $(du -sh "$BACKUP_DIR/files" | cut -f1) in $BACKUP_DIR/files"
