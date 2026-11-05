#!/bin/sh
# First-time set-up of Aarohi on an Ubuntu/Debian VPS. Run from the unpacked aarohi-app folder:
#   sudo sh deploy/install.sh
# Safe to run again (it never overwrites /etc/aarohi/aarohi.env or the data). Then follow docs/DEPLOYMENT.md.
set -eu
[ "$(id -u)" = 0 ] || { echo "Run with sudo."; exit 1; }
HERE=$(cd "$(dirname "$0")" && pwd)

command -v node >/dev/null 2>&1 || { echo "Node.js is missing. Install Node.js 20 (docs/DEPLOYMENT.md step 2) and run this again."; exit 1; }
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]')
[ "$NODE_MAJOR" -ge 20 ] || { echo "Node.js $(node -v) is too old; version 20 or newer is needed."; exit 1; }
[ -x /usr/bin/node ] || echo "WARNING: node is not at /usr/bin/node; change ExecStart in /etc/systemd/system/aarohi.service to $(command -v node)."
command -v nginx >/dev/null 2>&1 || echo "WARNING: nginx is not installed yet (docs/DEPLOYMENT.md step 2)."

id aarohi >/dev/null 2>&1 || useradd --system --home-dir /opt/aarohi --shell /usr/sbin/nologin aarohi
install -d -o aarohi -g aarohi -m 755 /opt/aarohi /opt/aarohi/releases
install -d -o aarohi -g aarohi -m 750 /var/lib/aarohi /var/lib/aarohi/uploads /var/backups/aarohi
install -d -o aarohi -g aarohi -m 700 /var/lib/aarohi/private
install -d -o root -g aarohi -m 750 /etc/aarohi
if [ ! -f /etc/aarohi/aarohi.env ]; then
  install -o root -g aarohi -m 640 "$HERE/aarohi.env.example" /etc/aarohi/aarohi.env
  echo "Created /etc/aarohi/aarohi.env: edit it now (address, SMTP, ...)."
fi
install -o root -g root -m 644 "$HERE/aarohi.service" /etc/systemd/system/aarohi.service
install -o root -g root -m 644 "$HERE/aarohi.cron" /etc/cron.d/aarohi
if [ -d /etc/nginx/snippets ]; then install -o root -g root -m 644 "$HERE/nginx/aarohi-proxy.conf" /etc/nginx/snippets/aarohi-proxy.conf; fi
systemctl daemon-reload
systemctl enable aarohi >/dev/null 2>&1 || true
echo "Done. Next: edit /etc/aarohi/aarohi.env, then: sudo sh deploy/update.sh <aarohi-app.zip or this folder>"
