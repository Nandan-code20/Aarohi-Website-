// First start without a command line (GoDaddy Node.js Apps): AUTO_SEED and INITIAL_ADMIN_* (26 Nov 2026).
const test = require('node:test');
const assert = require('node:assert/strict');
require('./helpers');   // temporary database for this file
const db = require('../src/db');
const config = require('../src/config');
const { firstRun } = require('../src/lib/first-run');

test('empty database: fills the shop and creates the first admin (temporary password); a second start changes nothing', async () => {
  config.firstRun.autoSeed = true;
  config.firstRun.admin = { email: 'team@dsfindia.org', password: 'First-Start-2026' };
  const done = await firstRun({ log: () => {} });
  assert.equal(done.length, 2, JSON.stringify(done));
  const d = db.get();
  const variants = d.prepare('SELECT COUNT(*) FROM variants').pluck().get();
  assert.ok(variants > 40);
  const admin = d.prepare(`SELECT * FROM users WHERE role='admin'`).get();
  assert.equal(admin.email, 'team@dsfindia.org'); assert.equal(admin.must_change_password, 1);
  // restart: nothing seeded twice, no second admin, even with a different e-mail in the settings
  config.firstRun.admin = { email: 'other@dsfindia.org', password: 'Another-Pass-2026' };
  assert.deepEqual(await firstRun({ log: () => {} }), []);
  assert.equal(d.prepare('SELECT COUNT(*) FROM variants').pluck().get(), variants);
  assert.equal(d.prepare(`SELECT COUNT(*) FROM users WHERE role='admin'`).pluck().get(), 1);
});

test('nothing happens when the settings are not given', async () => {
  config.firstRun.autoSeed = false; config.firstRun.admin = { email: '', password: '' };
  assert.deepEqual(await firstRun({ log: () => {} }), []);
});
