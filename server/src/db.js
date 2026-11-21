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
  // 17 Nov 2026: enquiries may be sent without an account, so user_id and customer_email may be empty. SQLite cannot
  // relax NOT NULL in place: the table is rebuilt once, keeping every row (enquiry_lines keep pointing at the same ids).
  const uid = d.prepare(`PRAGMA table_info(enquiries)`).all().find((c) => c.name === 'user_id');
  if (uid && uid.notnull) {
    const cols = 'id,reference,user_id,channel,status,customer_name,customer_email,customer_mobile,message,estimated_total,created_at,updated_at';
    d.pragma('foreign_keys = OFF');
    d.transaction(() => {
      d.exec(`CREATE TABLE enquiries_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT, reference TEXT NOT NULL UNIQUE, user_id INTEGER REFERENCES users(id),
        channel TEXT NOT NULL CHECK (channel IN ('whatsapp','email')), status TEXT NOT NULL DEFAULT 'New',
        customer_name TEXT NOT NULL, customer_email TEXT, customer_mobile TEXT, message TEXT, estimated_total INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
        INSERT INTO enquiries_new (${cols}) SELECT ${cols} FROM enquiries;
        DROP TABLE enquiries;
        ALTER TABLE enquiries_new RENAME TO enquiries;`);
      const bad = d.pragma('foreign_key_check');
      if (bad.length) throw new Error('enquiries migration: foreign key check failed');
    })();
    d.pragma('foreign_keys = ON');
  }
  if (!has('products', 'single_photo')) d.exec(`ALTER TABLE products ADD COLUMN single_photo TEXT`);   // slideshow small picture
  if (!has('enquiries', 'notes')) d.exec(`ALTER TABLE enquiries ADD COLUMN notes TEXT`);   // team-only notes (Admin → Enquiries)
  // Databases seeded before 31 Oct 2026 have no product descriptions: fill empty ones from the printed catalogue.
  const copy = require('../seed/catalogue_map').PRODUCT_COPY;
  const fill = d.prepare(`UPDATE products SET short_description=? WHERE slug=? AND short_description IS NULL`); // an admin who clears it (empty text) is not overridden
  for (const [slug, text] of Object.entries(copy)) fill.run(text, slug);
}
function get() { return db || open(); }
function close() { if (db) { db.close(); db = undefined; } }
const now = () => new Date().toISOString();

module.exports = { open, get, close, now };
