// Runs after `npm install` at the top of the project (GoDaddy Node.js Apps does that after each GitHub update):
// 1. installs the server's libraries, 2. builds the website (client/) for its own address (VITE_BASE=/; set
// AAROHI_BASE=/aarohi/ for a /aarohi folder), 3. puts GoDaddy's settings in server/.env when there is none.
// The shop's data stays in public/assets/aarohi-data/ (never in git). Set AAROHI_SKIP_INSTALL=1 to skip all of this.
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

if (process.env.AAROHI_SKIP_INSTALL) { console.log('[aarohi] AAROHI_SKIP_INSTALL set: nothing to do.'); process.exit(0); }
const root = path.join(__dirname, '..', '..');
const run = (cmd, cwd, env = {}) => { console.log(`[aarohi] ${path.relative(root, cwd) || '.'}: ${cmd}`); execSync(cmd, { cwd, stdio: 'inherit', env: { ...process.env, ...env } }); };

run('npm ci --omit=dev --no-audit --no-fund', path.join(root, 'server'));
// the build tools are "dev" libraries; NODE_ENV=production would otherwise leave them out
run('npm ci --include=dev --no-audit --no-fund', path.join(root, 'client'), { NODE_ENV: 'development' });
run('npm run build', path.join(root, 'client'), { VITE_BASE: process.env.AAROHI_BASE || '/', NODE_ENV: 'production' });
fs.rmSync(path.join(root, 'client', 'node_modules'), { recursive: true, force: true });   // not needed to run; saves space

const env = path.join(root, 'server', '.env');
if (!fs.existsSync(env)) { fs.copyFileSync(path.join(__dirname, 'aarohi.env'), env); console.log('[aarohi] server/.env created from deploy/godaddy/aarohi.env'); }
console.log('[aarohi] ready: npm start');
