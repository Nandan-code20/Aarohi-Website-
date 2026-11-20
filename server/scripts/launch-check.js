// Before going live (and any time after): what is ready, what must be fixed, what to look at. Read-only.
//   npm run launch-check                 (on the server: cd /opt/aarohi/current/server && sudo -u aarohi npm run launch-check)
// Exit code 1 while anything is marked FIX. See docs/LAUNCH-CHECKLIST.md.
const fs = require('fs');
const path = require('path');

const TEST_ADMIN = 'admin123@gmail.com';   // the documented local test login (CLAUDE.md, README): never on the live site
// Addresses that only exist in tests and demos (example.com/.org/.net, *.test, *.local, *.invalid, test.* domains).
const TEST_EMAIL = /@(example\.(com|org|net)|[^@]*\.(test|local|invalid)|test\.[^@]+)$/i;

function check({ d, config, contentDir = path.join(__dirname, '..', '..', 'client', 'src', 'content'),
  backupDir = process.env.BACKUP_DIR || '/var/backups/aarohi', now = Date.now() }) {
  const out = [];
  const add = (level, area, text) => out.push({ level, area, text });
  const cols = (t) => d.prepare(`PRAGMA table_info(${t})`).all().map((c) => c.name);

  // ---------- settings ----------
  const prod = config.nodeEnv === 'production';
  add(prod ? 'ok' : 'fix', 'Settings', prod ? 'NODE_ENV=production' : `NODE_ENV is "${config.nodeEnv}": set NODE_ENV=production`);
  const url = config.appUrl;
  if (!/^https:\/\//.test(url) || /localhost|127\.0\.0\.1/.test(url)) add('fix', 'Settings', `APP_URL is ${url}: set the real https address (e-mail links and link previews use it)`);
  else add('ok', 'Settings', `APP_URL ${url}`);
  add(config.cookieSecure ? 'ok' : 'fix', 'Settings', config.cookieSecure ? 'Login cookies are https-only' : 'COOKIE_SECURE is false: login cookies could travel without https');
  if (String(config.trustProxy) === '0') add('check', 'Settings', 'TRUST_PROXY=0: behind nginx set TRUST_PROXY=1 so rate limits see visitors, not nginx');
  if (config.host !== '127.0.0.1') add('check', 'Settings', `HOST is ${config.host || 'all addresses'}: behind nginx use HOST=127.0.0.1`);

  if (config.mail.transport !== 'smtp') add('fix', 'E-mail', 'MAIL_TRANSPORT=console: e-mails (receipts, password resets, team alerts) are only written to the log. Set up SMTP_*');
  else if (!config.mail.host || !config.mail.user) add('fix', 'E-mail', 'MAIL_TRANSPORT=smtp but SMTP_HOST or SMTP_USER is empty');
  else add('ok', 'E-mail', `SMTP ${config.mail.host}, from ${config.mail.from}; team alerts to ${config.notifyEmail}`);
  if (config.sms.provider === 'console') add('fix', 'SMS', 'SMS_PROVIDER=console: customers who create an account cannot confirm their mobile (codes go to the log). Enquiries without an account still work');
  else add('ok', 'SMS', `SMS provider: ${config.sms.provider}`);
  add('check', 'Contact', `WhatsApp number on the site: +${config.contact.whatsapp}; e-mail: ${config.contact.email}. Are both right?`);
  add(config.analyticsId ? 'ok' : 'check', 'Analytics', config.analyticsId ? `Google Analytics ${config.analyticsId} (only after visitor consent)` : 'GA_MEASUREMENT_ID empty: no visitor statistics (optional)');
  add(config.instagram.token ? 'ok' : 'check', 'Instagram', config.instagram.token ? `Instagram feed @${config.instagram.handle}` : config.instagram.handle ? `Instagram: "Follow @${config.instagram.handle}" link only (no access token)` : 'Instagram not set (optional)');

  // ---------- data ----------
  const published = d.prepare(`SELECT COUNT(*) FROM products WHERE status='published'`).pluck().get();
  add(published ? 'ok' : 'fix', 'Products', published ? `${published} products published` : 'No published products: the shop is empty');
  const noPhoto = d.prepare(`SELECT name FROM products WHERE status='published' AND (photo IS NULL OR photo='')
    AND NOT EXISTS (SELECT 1 FROM variants v WHERE v.product_id=products.id AND v.photo IS NOT NULL AND v.photo<>'') ORDER BY name`).pluck().all();
  if (noPhoto.length) add('check', 'Products', `${noPhoto.length} published without a photo ("Photo coming soon"): ${noPhoto.join(', ')}`);

  const admins = d.prepare(`SELECT email, must_change_password, is_disabled, staff_role FROM users WHERE role='admin'`).all();
  const active = admins.filter((a) => !a.is_disabled);
  if (!active.length) add('fix', 'Admins', 'No admin account: npm run create-admin -- <dsf e-mail>');
  if (active.some((a) => a.email === TEST_ADMIN)) add('fix', 'Admins', `The test login ${TEST_ADMIN} exists: remove it (start from a fresh database) and create a real admin`);
  const testAdmins = active.filter((a) => a.email !== TEST_ADMIN && TEST_EMAIL.test(a.email)).map((a) => a.email);
  if (testAdmins.length) add('fix', 'Admins', `Test admin accounts: ${testAdmins.join(', ')}`);
  const real = active.filter((a) => a.email !== TEST_ADMIN && !TEST_EMAIL.test(a.email));
  if (real.length) add('ok', 'Admins', `${real.length} admin${real.length > 1 ? 's' : ''}: ${real.map((a) => a.email + (a.must_change_password ? ' (has not logged in yet)' : '')).join(', ')}`);

  // test accounts and test requests left over from trying the site
  const found = [];
  for (const [table, col] of [['users', 'email'], ['enquiries', 'customer_email'], ['bulk_enquiries', 'email'], ['custom_orders', 'email'], ['feedback', 'email']]) {
    if (!cols(table).includes(col)) continue;
    const n = d.prepare(`SELECT ${col} FROM ${table} WHERE ${col} IS NOT NULL`).pluck().all().filter((e) => TEST_EMAIL.test(e) && e !== TEST_ADMIN).length;
    if (n) found.push(`${n} in ${table}`);
  }
  if (found.length) add('fix', 'Test data', `Records with test e-mail addresses (${found.join(', ')}): go live with a fresh database (docs/LAUNCH-CHECKLIST.md)`);
  const enq = d.prepare(`SELECT COUNT(*) FROM enquiries`).pluck().get();
  if (enq) add('check', 'Test data', `${enq} enquiries in the database. Before launch these should be none (or only real ones)`);
  else add('ok', 'Test data', 'No enquiries yet');

  // ---------- wording only DSF can confirm ----------
  try {
    const site = fs.readFileSync(path.join(contentDir, 'site.js'), 'utf8');
    if (/LEGAL\s*=\s*\{[^}]*approved:\s*false/.test(site)) add('check', 'Wording', 'Privacy policy and terms not yet approved by DSF (content/site.js LEGAL.approved)');
    const n = fs.readdirSync(contentDir).filter((f) => f.endsWith('.js'))
      .reduce((s, f) => s + (fs.readFileSync(path.join(contentDir, f), 'utf8').match(/CONFIRM/g) || []).length, 0);
    if (n) add('check', 'Wording', `${n} CONFIRM notes in client/src/content: claims kept hidden until DSF confirms them (docs/CONFIRM-CONTENT.md)`);
  } catch { add('check', 'Wording', 'client/src/content not found here; check docs/CONFIRM-CONTENT.md by hand'); }

  // ---------- backups ----------
  const dbDir = path.join(backupDir, 'db');
  let files = [];
  try { files = fs.readdirSync(dbDir).filter((f) => /^aarohi-\d{8}-\d{4}\.db$/.test(f)).map((f) => ({ f, t: fs.statSync(path.join(dbDir, f)).mtimeMs })); } catch { /* no folder yet */ }
  if (!files.length) add('check', 'Backups', `No backups in ${dbDir} yet (the daily backup runs at 02:17; run deploy/backup.sh once by hand to try it)`);
  else {
    const last = files.sort((a, b) => b.t - a.t)[0], hours = Math.round((now - last.t) / 36e5);
    add(hours <= 26 ? 'ok' : 'fix', 'Backups', `Last backup ${last.f}, ${hours} hours ago${hours > 26 ? ': the daily backup is not running' : ''}`);
    add('check', 'Backups', 'Is a copy of /var/backups/aarohi also kept on another machine or cloud storage? (docs/DEPLOYMENT.md)');
  }
  return out;
}

module.exports = { check, TEST_EMAIL, TEST_ADMIN };

if (require.main === module) {
  const config = require('../src/config');
  const db = require('../src/db');
  const d = db.open();
  const items = check({ d, config });
  db.close();
  const mark = { ok: ' OK ', fix: 'FIX ', check: 'LOOK' };
  let area = '';
  for (const i of items) { if (i.area !== area) { area = i.area; console.log(`\n${area}`); } console.log(`  [${mark[i.level]}] ${i.text}`); }
  const fixes = items.filter((i) => i.level === 'fix').length, looks = items.filter((i) => i.level === 'check').length;
  console.log(`\n${fixes ? `${fixes} to FIX before going live` : 'Nothing to fix'}; ${looks} to LOOK at.`);
  process.exit(fixes ? 1 : 0);
}
