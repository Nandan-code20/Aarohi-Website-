// E-mails the team about the backups (deploy/aarohi.cron):
//   npm run backup-report                    weekly: always sends a short report (latest copy, its age and size, how many kept)
//   npm run backup-report -- --only-problems daily, after the 02:17 backup: sends only when something is wrong
// A problem = no database copy in BACKUP_DIR/db, the newest is older than 26 hours, or it fails SQLite's integrity check.
// Goes to NOTIFY_EMAIL. Needs real e-mail (MAIL_TRANSPORT=smtp); with console it is only written to the log.
// Exit code 1 when there is a problem, so it also shows in the system log (journalctl -t aarohi-backup).
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const MAX_AGE_HOURS = 26;
const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function inspect(backupDir, now = Date.now()) {
  const dbDir = path.join(backupDir, 'db');
  let files = [];
  try {
    files = fs.readdirSync(dbDir).filter((f) => /^aarohi-\d{8}-\d{4}\.db$/.test(f))
      .map((f) => { const st = fs.statSync(path.join(dbDir, f)); return { f, t: st.mtimeMs, size: st.size }; }).sort((a, b) => b.t - a.t);
  } catch { /* folder missing */ }
  const problems = [];
  if (!files.length) return { ok: false, problems: [`No database backups in ${dbDir}.`], files };
  const last = files[0], hours = (now - last.t) / 36e5;
  if (hours > MAX_AGE_HOURS) problems.push(`The newest backup is ${Math.round(hours)} hours old: the daily backup has not run since ${new Date(last.t).toISOString().slice(0, 16).replace('T', ' ')} UTC.`);
  let products = null;
  try {
    const c = new Database(path.join(dbDir, last.f), { readonly: true, fileMustExist: true });
    try {
      const r = c.prepare('PRAGMA integrity_check').pluck().get();
      if (r !== 'ok') problems.push(`The newest backup ${last.f} fails the integrity check (${r}).`);
      products = c.prepare('SELECT COUNT(*) FROM products').pluck().get();
    } finally { c.close(); }
  } catch (e) { problems.push(`The newest backup ${last.f} cannot be opened (${e.message}).`); }
  let filesSize = null;
  const walk = (dir) => { let n = 0; for (const e of fs.readdirSync(dir, { withFileTypes: true })) n += e.isDirectory() ? walk(path.join(dir, e.name)) : fs.statSync(path.join(dir, e.name)).size; return n; };
  try { filesSize = walk(path.join(backupDir, 'files')); } catch { /* no photo mirror yet */ }
  return { ok: !problems.length, problems, files, last, hours, products, filesSize };
}

async function report({ backupDir = process.env.BACKUP_DIR || '/var/backups/aarohi', onlyProblems = false, now = Date.now(),
  mailer = require('../src/lib/mailer'), config = require('../src/config') } = {}) {
  const r = inspect(backupDir, now);
  if (r.ok && onlyProblems) return { ...r, sent: false };
  const lines = r.ok ? [
    `Backups are working.`, '',
    `Newest database copy: ${r.last.f} (${kb(r.last.size)}, ${r.products} products), ${Math.round(r.hours)} hours ago.`,
    `Copies kept: ${r.files.length} (one a day, ${process.env.BACKUP_KEEP_DAYS || 14} days).`,
    r.filesSize !== null ? `Photos and customers' reference pictures: ${kb(r.filesSize)} mirrored.` : 'Photos: no mirror folder yet.',
  ] : ['Something is wrong with the Aarohi backups:', '', ...r.problems.map((p) => `• ${p}`), '',
    'What to do: ask whoever looks after the server to run',
    '  sudo -u aarohi sh /opt/aarohi/current/deploy/backup.sh',
    'and read the error (also in: journalctl -t aarohi-backup). See docs/DEPLOYMENT.md, Backups.'];
  lines.push('', `Folder: ${backupDir} on the server. Keep a copy on another machine too.`, '', `Sent by the Aarohi website (${config.appUrl}).`);
  await mailer.send({ to: config.notifyEmail, subject: r.ok ? 'Aarohi backups: OK' : 'Aarohi backups: PROBLEM — please check', text: lines.join('\n') });
  return { ...r, sent: true };
}
module.exports = { inspect, report, MAX_AGE_HOURS };

if (require.main === module) {
  const dir = process.argv.slice(2).find((a) => !a.startsWith('--'));
  report({ backupDir: dir ? path.resolve(dir) : undefined, onlyProblems: process.argv.includes('--only-problems') })
    .then((r) => { console.log(r.ok ? `Backups OK${r.sent ? ' (report e-mailed)' : ''}` : `Backup PROBLEM (e-mailed): ${r.problems.join(' ')}`); process.exit(r.ok ? 0 : 1); })
    .catch((e) => { console.error('Backup report failed:', e.message); process.exit(1); });
}
