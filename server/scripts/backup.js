// Consistent copy of the SQLite database while the site is running (SQLite online backup), checked and pruned.
//   npm run backup -- /var/backups/aarohi          (folder; default ./data/backups)
// Keeps BACKUP_KEEP_DAYS days of copies (default 14). Uploaded photos and private pictures are files: copy those
// folders with the deploy/backup.sh script (or any file backup). Backups contain customers' details: keep them private.
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const config = require('../src/config');

async function backup(dir = path.join(path.dirname(config.dbFile), 'backups'), { keepDays = Number(process.env.BACKUP_KEEP_DAYS || 14), now = new Date() } = {}) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stamp = now.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 13);   // 20261105-1030
  const file = path.join(dir, `aarohi-${stamp}.db`);
  const src = new Database(config.dbFile, { readonly: true, fileMustExist: true });
  try { await src.backup(file); } finally { src.close(); }
  // one self-contained file: switch the copy out of WAL mode (otherwise -wal/-shm files appear beside it)
  const copy = new Database(file);
  copy.pragma('journal_mode = DELETE');
  const check = copy.prepare('PRAGMA integrity_check').pluck().get();
  const products = copy.prepare('SELECT COUNT(*) FROM products').pluck().get();
  copy.close();
  fs.chmodSync(file, 0o600);
  if (check !== 'ok') throw new Error(`Backup ${file} failed the integrity check: ${check}`);
  const cutoff = now.getTime() - keepDays * 864e5, removed = [];
  for (const f of fs.readdirSync(dir)) {
    if (!/^aarohi-\d{8}-\d{4}\.db$/.test(f) || path.join(dir, f) === file) continue;
    if (fs.statSync(path.join(dir, f)).mtimeMs < cutoff) { fs.unlinkSync(path.join(dir, f)); removed.push(f); }
  }
  return { file, bytes: fs.statSync(file).size, products, removed };
}
module.exports = { backup };

if (require.main === module) {
  backup(process.argv[2] ? path.resolve(process.argv[2]) : undefined)
    .then((r) => console.log(`Backup OK: ${r.file} (${Math.round(r.bytes / 1024)} KB, ${r.products} products)${r.removed.length ? `; removed ${r.removed.length} older than ${process.env.BACKUP_KEEP_DAYS || 14} days` : ''}`))
    .catch((e) => { console.error('Backup FAILED:', e.message); process.exit(1); });
}
