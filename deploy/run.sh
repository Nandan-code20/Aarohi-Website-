#!/bin/sh
# Run one of the app's maintenance commands as the aarohi user, with the production settings:
#   sudo sh /opt/aarohi/current/deploy/run.sh seed                                   (first install only)
#   sudo sh /opt/aarohi/current/deploy/run.sh create-admin you@dsfindia.org 'Temp-pass-2026'
#   sudo sh /opt/aarohi/current/deploy/run.sh add-testimonials
#   sudo sh /opt/aarohi/current/deploy/run.sh backup
set -eu
[ "$(id -u)" = 0 ] || { echo "Run with sudo."; exit 1; }
CMD=${1:?seed | create-admin | add-testimonials | backup}; shift
case "$CMD" in seed|create-admin|add-testimonials) ;; backup) exec sudo -u aarohi -H sh /opt/aarohi/current/deploy/backup.sh ;;
  *) echo "Unknown command: $CMD"; exit 1 ;; esac
cd /opt/aarohi/current/server
exec sudo -u aarohi -H npm run --silent "$CMD" -- "$@"
