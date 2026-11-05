#!/bin/sh
# Mac / Linux: first run installs everything, builds the website, fills the database and creates the admin.
# Later runs just start the site.  Usage:  sh start.sh   then open http://localhost:3000/aarohi
set -e
cd "$(dirname "$0")"
command -v node >/dev/null 2>&1 || { echo "Node.js is not installed. Get the LTS version from https://nodejs.org and run this again."; exit 1; }
[ -d client/node_modules ] || (cd client && npm install)
(cd client && npm run build)
[ -d server/node_modules ] || (cd server && npm install)
[ -f server/.env ] || cp server/.env.example server/.env
if [ ! -f server/data/aarohi.db ]; then
  (cd server && npm run seed && npm run create-admin -- admin123@gmail.com 'admin@123')
fi
(cd server && npm run --silent add-testimonials)   # safe to repeat: adds the website.zip quotes once, as pending
echo ""
echo "Aarohi is running at http://localhost:3000/aarohi  (admin: admin123@gmail.com / admin@123 — you will be asked to change it)"
echo "E-mail links and SMS codes appear in this window. Press Ctrl+C to stop."
cd server && npm start
