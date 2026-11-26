// First start on hosting without a command line (e.g. GoDaddy Node.js Apps, owner 26 Nov 2026):
// - AUTO_SEED=true: an empty database is filled from the master spreadsheet (same as `npm run seed`, which refuses to
//   run twice, so this never touches a shop that already has products);
// - INITIAL_ADMIN_EMAIL + INITIAL_ADMIN_PASSWORD: when there is no admin yet, that admin is created with a temporary
//   password that must be changed at the first login (in production: a real e-mail and 12+ characters, as create-admin).
// Once an admin exists the two INITIAL_ADMIN_* settings are ignored, so they can (and should) then be removed.
const config = require('../config');
const db = require('../db');

async function firstRun({ log = console.log } = {}) {
  const d = db.get();
  const done = [];
  if (config.firstRun.autoSeed && d.prepare('SELECT COUNT(*) FROM variants').pluck().get() === 0) {
    await require('../../scripts/seed').seed({ quiet: true });
    done.push('shop filled from the master spreadsheet');
  }
  const { email, password } = config.firstRun.admin;
  if (email && password && d.prepare(`SELECT COUNT(*) FROM users WHERE role='admin'`).pluck().get() === 0) {
    try {
      await require('../../scripts/create-admin').createAdmin(email, password, { temporary: true });
      done.push(`admin ${email} created (must choose a new password at the first login; remove INITIAL_ADMIN_PASSWORD now)`);
    } catch (e) { log(`[first-run] admin not created: ${e.message}`); }
  }
  if (done.length) log(`[first-run] ${done.join('; ')}`);
  return done;
}
module.exports = { firstRun };
