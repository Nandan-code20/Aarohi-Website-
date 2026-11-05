const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const config = require('./config');

let db;
function open(file = config.dbFile) {
  if (db) return db;
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  migrate(db);
  return db;
}
// Small additive migrations for databases created by an earlier version.
function migrate(d) {
  const has = (table, col) => d.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col);
  if (!has('products', 'photo')) d.exec(`ALTER TABLE products ADD COLUMN photo TEXT`);
  if (!has('products', 'featured')) d.exec(`ALTER TABLE products ADD COLUMN featured INTEGER NOT NULL DEFAULT 0`);   // 1..n = slideshow order, 0 = not shown
  if (!has('products', 'occasions')) d.exec(`ALTER TABLE products ADD COLUMN occasions TEXT NOT NULL DEFAULT '[]'`);   // e.g. ["Diwali","Office"]
  if (!has('variants', 'fabric')) d.exec(`ALTER TABLE variants ADD COLUMN fabric TEXT`);     // "Cotton, Zari" (comma-separated) — shop filter
  if (!has('variants', 'colours')) d.exec(`ALTER TABLE variants ADD COLUMN colours TEXT`);   // "Red, Gold" (comma-separated) — shop filter
  if (!has('users', 'staff_role')) d.exec(`ALTER TABLE users ADD COLUMN staff_role TEXT`);   // admins: 'owner' (default) or 'editor'
  if (!has('users', 'consent_at')) d.exec(`ALTER TABLE users ADD COLUMN consent_at TEXT`);   // privacy consent given at sign-up
  // Databases seeded before 31 Oct 2026 have no product descriptions: fill empty ones from the printed catalogue.
  const copy = require('../seed/catalogue_map').PRODUCT_COPY;
  const fill = d.prepare(`UPDATE products SET short_description=? WHERE slug=? AND short_description IS NULL`); // an admin who clears it (empty text) is not overridden
  for (const [slug, text] of Object.entries(copy)) fill.run(text, slug);
}
function get() { return db || open(); }
function close() { if (db) { db.close(); db = undefined; } }
const now = () => new Date().toISOString();

module.exports = { open, get, close, now };
