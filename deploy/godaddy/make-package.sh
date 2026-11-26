#!/bin/sh
# Builds the zip to upload to GoDaddy "Node.js Apps" (Web Hosting plan) for https://aarohi.dsfindia.org.
#   sh deploy/godaddy/make-package.sh [output.zip]        (default: ./aarohi-godaddy.zip)
# What GoDaddy needs (its upload guide): package.json at the top with a "start" script, the app listening on PORT,
# files that must survive updates under public/assets. So the zip holds:
#   package.json        start = node server/src/index.js; postinstall installs the server's libraries
#   server/             the server (no node_modules, no data, no .env from your computer)
#   server/.env         settings for GoDaddy (from deploy/godaddy/aarohi.env; no secrets in it)
#   client/dist/        the website, built here for the address's root (/), so GoDaddy does not need to build it
# The database, product photos and customers' pictures live in public/assets/aarohi-data/ on GoDaddy (kept
# between uploads); that folder is never in the zip, so an update cannot overwrite the shop's data.
set -eu
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
OUT=$(cd "$(dirname "${1:-./aarohi-godaddy.zip}")" && pwd)/$(basename "${1:-aarohi-godaddy.zip}")
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
echo "1/4 Building the website for the address root (/)"
(cd "$ROOT/client" && [ -d node_modules ] || npm ci --no-audit --no-fund --loglevel=error)
(cd "$ROOT/client" && VITE_BASE=/ npx vite build --outDir "$TMP/aarohi/client/dist" --emptyOutDir >/dev/null)
echo "2/4 Copying the server"
mkdir -p "$TMP/aarohi/server"
(cd "$ROOT/server" && tar --exclude=./node_modules --exclude=./data --exclude=./.env --exclude=./test --exclude='*.log' -cf - .) | tar -C "$TMP/aarohi/server" -xf -
cp "$ROOT/deploy/godaddy/aarohi.env" "$TMP/aarohi/server/.env"
echo "3/4 Writing package.json"
cat > "$TMP/aarohi/package.json" <<'JSON'
{
  "name": "aarohi",
  "private": true,
  "description": "Aarohi — handmade by the women artisans of Dream School Foundation (GoDaddy Node.js App).",
  "engines": { "node": ">=20.19" },
  "scripts": {
    "postinstall": "npm ci --prefix server --omit=dev --no-audit --no-fund",
    "start": "node server/src/index.js"
  }
}
JSON
(cd "$TMP/aarohi" && npm install --package-lock-only --ignore-scripts --no-audit --no-fund --loglevel=error >/dev/null)
echo "4/4 Zipping"
rm -f "$OUT"; (cd "$TMP/aarohi" && zip -qr "$OUT" . -x '*.DS_Store')
echo "Ready: $OUT ($(du -h "$OUT" | cut -f1)). Upload it in GoDaddy → Node.js Apps (see docs/GODADDY.md)."
