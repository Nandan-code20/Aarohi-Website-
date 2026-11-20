// Launch readiness (20 Nov 2026, recommendations 23 and 27): launch-check, backup report, safe create-admin.
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os'), fs = require('fs'), path = require('path');
const Database = require('better-sqlite3');
const { seed, createAdmin, mailer } = require('./helpers');
const db = require('../src/db');
const config = require('../src/config');
const { check } = require('../scripts/launch-check');
const { report, inspect } = require('../scripts/backup-report');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'aarohi-launch-'));
const levels = (items, area) => items.filter((i) => i.area === area).map((i) => i.level);
const live = { ...config, nodeEnv: 'production', appUrl: 'https://www.dsfindia.org/aarohi', cookieSecure: true, trustProxy: '1', host: '127.0.0.1',
  mail: { ...config.mail, transport: 'smtp', host: 'smtp.example.org', user: 'aarohi' }, sms: { provider: 'msg91' } };

test.before(async () => { await seed({ quiet: true }); });

test('launch-check: local test settings and the test admin are marked FIX; real settings pass', async () => {
  await createAdmin('admin123@gmail.com', 'admin@123', { production: false });
  const d = db.get();
  const local = check({ d, config, backupDir: tmp() });
  for (const area of ['Settings', 'E-mail', 'SMS', 'Admins']) assert.ok(levels(local, area).includes('fix'), `${area} should need fixing`);
  assert.ok(local.some((i) => i.level === 'fix' && /admin123@gmail\.com/.test(i.text)));
  // a fresh live database: real admin, no test data
  d.prepare(`DELETE FROM users WHERE email='admin123@gmail.com'`).run();
  await createAdmin('team@dsfindia.org', 'Long-enough-2026', { production: true });
  const dir = tmp(); fs.mkdirSync(path.join(dir, 'db'));
  fs.writeFileSync(path.join(dir, 'db', 'aarohi-20261120-0217.db'), 'x');
  const ready = check({ d, config: live, backupDir: dir });
  assert.deepEqual(ready.filter((i) => i.level === 'fix'), [], JSON.stringify(ready.filter((i) => i.level === 'fix')));
  assert.ok(ready.some((i) => i.area === 'Admins' && i.level === 'ok' && /team@dsfindia\.org/.test(i.text)));
});

test('launch-check: test e-mail addresses left in enquiries are found; old backups are a FIX', () => {
  const d = db.get();
  d.prepare(`INSERT INTO enquiries (reference,channel,customer_name,customer_email,estimated_total) VALUES ('AR-TEST01','whatsapp','Try','try@example.com',400)`).run();
  const dir = tmp(); fs.mkdirSync(path.join(dir, 'db'));
  const f = path.join(dir, 'db', 'aarohi-20261101-0217.db'); fs.writeFileSync(f, 'x');
  const old = (Date.now() - 3 * 864e5) / 1000; fs.utimesSync(f, old, old);
  const items = check({ d, config: live, backupDir: dir });
  assert.ok(items.some((i) => i.area === 'Test data' && i.level === 'fix' && /1 in enquiries/.test(i.text)));
  assert.ok(items.some((i) => i.area === 'Backups' && i.level === 'fix'));
  d.prepare(`DELETE FROM enquiries WHERE reference='AR-TEST01'`).run();
});

test('create-admin on the live site refuses the test login, test addresses and short passwords', async () => {
  await assert.rejects(createAdmin('admin123@gmail.com', 'Long-enough-2026', { production: true }), /test address/);
  await assert.rejects(createAdmin('someone@example.com', 'Long-enough-2026', { production: true }), /test address/);
  await assert.rejects(createAdmin('team@dsfindia.org', 'admin@123', { production: true }), /12 or more/);
  await assert.rejects(createAdmin('team@dsfindia.org', 'Short2026', { production: true }), /12 or more/);
  assert.ok((await createAdmin('local@example.com', 'admin@123', { production: false })).id, 'still fine on your own computer');
});

// a real, checkable backup copy
function backupCopy(dir, name, ageHours = 2) {
  fs.mkdirSync(path.join(dir, 'db'), { recursive: true });
  const f = path.join(dir, 'db', name);
  const c = new Database(f); c.exec('CREATE TABLE products (id INTEGER); INSERT INTO products VALUES (1),(2);'); c.close();
  const t = (Date.now() - ageHours * 36e5) / 1000; fs.utimesSync(f, t, t);
  return f;
}

test('backup report: weekly OK report goes to the team; daily check stays quiet when all is well', async () => {
  const dir = tmp(); backupCopy(dir, 'aarohi-20261120-0217.db'); fs.mkdirSync(path.join(dir, 'files', 'uploads'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'files', 'uploads', 'p.webp'), Buffer.alloc(2048));
  let before = mailer.outbox.length;
  const quiet = await report({ backupDir: dir, onlyProblems: true });
  assert.equal(quiet.ok, true); assert.equal(quiet.sent, false); assert.equal(mailer.outbox.length, before);
  const weekly = await report({ backupDir: dir });
  assert.equal(weekly.sent, true);
  const m = mailer.outbox.at(-1);
  assert.equal(m.to, config.notifyEmail); assert.equal(m.subject, 'Aarohi backups: OK');
  assert.match(m.text, /aarohi-20261120-0217\.db/); assert.match(m.text, /2 products/); assert.match(m.text, /2 KB mirrored/);
});

test('backup report: missing, old or damaged backups send a PROBLEM mail and fail', async () => {
  for (const [setup, why] of [
    [(dir) => {}, /No database backups/],
    [(dir) => backupCopy(dir, 'aarohi-20261117-0217.db', 50), /50 hours old/],
    [(dir) => { fs.mkdirSync(path.join(dir, 'db')); fs.writeFileSync(path.join(dir, 'db', 'aarohi-20261120-0217.db'), 'not a database at all'); }, /cannot be opened|integrity/],
  ]) {
    const dir = tmp(); setup(dir);
    const r = await report({ backupDir: dir, onlyProblems: true });
    assert.equal(r.ok, false); assert.equal(r.sent, true);
    const m = mailer.outbox.at(-1);
    assert.match(m.subject, /PROBLEM/); assert.match(m.text, why);
  }
  assert.equal(inspect(tmp()).ok, false);
});

test('deploy files: the timetable runs the backup and both reports; run.sh offers the new commands', () => {
  const root = path.join(__dirname, '..', '..');
  const cron = fs.readFileSync(path.join(root, 'deploy', 'aarohi.cron'), 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#'));
  assert.equal(cron.length, 3);
  for (const l of cron) assert.match(l, /^\d+ \d+ \* \* [\d*] aarohi /, l);
  assert.ok(cron.some((l) => /backup-report\.js --only-problems/.test(l)) && cron.some((l) => /backup-report\.js 2>&1/.test(l)));
  for (const s of ['backup-report.js', 'launch-check.js']) assert.ok(fs.existsSync(path.join(__dirname, '..', 'scripts', s)));
  const run = fs.readFileSync(path.join(root, 'deploy', 'run.sh'), 'utf8');
  assert.match(run, /seed\|create-admin\|launch-check\|backup-report\|add-testimonials\)/);
  const pkg = require('../package.json').scripts;
  assert.ok(pkg['launch-check'] && pkg['backup-report']);
});
