-- Aarohi database schema (SQLite). Applied by src/db.js on start-up; every statement is idempotent.
PRAGMA foreign_keys = ON;

-- ---------- people ----------
CREATE TABLE IF NOT EXISTS users (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  role                  TEXT    NOT NULL CHECK (role IN ('customer','admin')),
  full_name             TEXT    NOT NULL,
  email                 TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  mobile                TEXT,                       -- E.164, e.g. +919876543210
  date_of_birth         TEXT,                       -- YYYY-MM-DD, optional
  password_hash         TEXT    NOT NULL,
  email_verified_at     TEXT,
  mobile_verified_at    TEXT,
  must_change_password  INTEGER NOT NULL DEFAULT 0,
  is_disabled           INTEGER NOT NULL DEFAULT 0,
  failed_logins         INTEGER NOT NULL DEFAULT 0,
  locked_until          TEXT,
  created_at            TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at            TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE UNIQUE INDEX IF NOT EXISTS users_mobile_unique ON users(mobile) WHERE mobile IS NOT NULL;

CREATE TABLE IF NOT EXISTS sessions (
  id_hash     TEXT PRIMARY KEY,                     -- SHA-256 of the cookie value; raw token never stored
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  expires_at  TEXT NOT NULL,
  user_agent  TEXT,
  ip          TEXT
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

-- one-time tokens for e-mail verification and password reset (stored hashed)
CREATE TABLE IF NOT EXISTS user_tokens (
  token_hash  TEXT PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose     TEXT NOT NULL CHECK (purpose IN ('verify_email','reset_password')),
  expires_at  TEXT NOT NULL,
  used_at     TEXT
);

-- mobile OTP codes (stored hashed, limited attempts)
CREATE TABLE IF NOT EXISTS otp_codes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mobile      TEXT NOT NULL,
  code_hash   TEXT NOT NULL,
  attempts    INTEGER NOT NULL DEFAULT 0,
  expires_at  TEXT NOT NULL,
  used_at     TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- ---------- catalogue ----------
-- A "product" is what the homepage shows (e.g. Tote Bag). Each sellable row of the master
-- spreadsheet is a "variant" with its own Product ID (AAR-###) and SKU.
CREATE TABLE IF NOT EXISTS products (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  slug             TEXT NOT NULL UNIQUE,
  name             TEXT NOT NULL,
  category         TEXT NOT NULL,
  subcategory      TEXT,
  sku_prefix       TEXT NOT NULL,                  -- SKU codes shared by its variants, e.g. TOT or PCH-PN
  extra_choices    TEXT NOT NULL DEFAULT '[]',     -- JSON: choices that don't change SKU/price, e.g. laptop size 13"/15"
  short_description TEXT,
  long_description TEXT,
  option_axes      TEXT NOT NULL DEFAULT '[]',     -- JSON: ["size","design","style"] order for the picker
  photo            TEXT,                           -- cover photo file name under uploads/
  single_photo     TEXT,                           -- one piece on its own (front-page slideshow small picture)
  sort_order       INTEGER NOT NULL DEFAULT 0,
  status           TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived','deleted')),
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_by       TEXT,
  deleted_at       TEXT
);

CREATE TABLE IF NOT EXISTS variants (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  product_code       TEXT NOT NULL UNIQUE,          -- "Product ID (System)": AAR-###, never reused
  sku                TEXT NOT NULL UNIQUE,
  product_id         INTEGER NOT NULL REFERENCES products(id),
  name               TEXT NOT NULL,                 -- "Product Name (Website)"
  details            TEXT,                          -- "Product Details / Variant (Website)"
  options            TEXT NOT NULL DEFAULT '{}',    -- JSON: {"size":"Small","design":"Hand painted"}
  price              INTEGER NOT NULL CHECK (price >= 0),   -- whole rupees
  quantity           INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0), -- internal, never shown to customers
  short_description  TEXT,
  url_slug           TEXT UNIQUE,
  search_tags        TEXT,
  long_description   TEXT,
  photo              TEXT,                          -- file name under uploads/ (null = "Photo coming soon")
  sort_order         INTEGER NOT NULL DEFAULT 0,
  status             TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived','deleted')),
  created_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_by         TEXT,
  deleted_at         TEXT
);
CREATE INDEX IF NOT EXISTS variants_product ON variants(product_id);

-- Highest Product ID number ever issued. IDs come from here, so deleted numbers are never reused.
CREATE TABLE IF NOT EXISTS id_counter (
  name   TEXT PRIMARY KEY,
  value  INTEGER NOT NULL
);

-- Code table used to build SKUs: AAR-<TYPE>[-<MODIFIER>...]-<DESIGN>-<NNN>
CREATE TABLE IF NOT EXISTS sku_codes (
  kind   TEXT NOT NULL CHECK (kind IN ('type','modifier','design')),
  code   TEXT NOT NULL,
  label  TEXT NOT NULL,
  PRIMARY KEY (kind, code)
);

-- ---------- customer activity (used from phase c) ----------
CREATE TABLE IF NOT EXISTS wishlist_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  variant_id  INTEGER NOT NULL REFERENCES variants(id),
  quantity    INTEGER NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 999),
  note        TEXT NOT NULL DEFAULT '',            -- e.g. Size 13"
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (user_id, variant_id, note)
);

CREATE TABLE IF NOT EXISTS enquiries (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  reference     TEXT NOT NULL UNIQUE,
  user_id       INTEGER REFERENCES users(id),        -- null = sent without an account (since 17 Nov 2026)
  channel       TEXT NOT NULL CHECK (channel IN ('whatsapp','email')),
  status        TEXT NOT NULL DEFAULT 'New',
  customer_name TEXT NOT NULL,
  customer_email TEXT,                              -- optional when sent without an account
  customer_mobile TEXT,
  message       TEXT,
  estimated_total INTEGER NOT NULL,
  notes         TEXT,                               -- team-only notes (Admin → Enquiries), never shown to the customer
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS enquiry_lines (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  enquiry_id   INTEGER NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
  variant_id   INTEGER REFERENCES variants(id),
  product_code TEXT NOT NULL,
  sku          TEXT NOT NULL,
  description  TEXT NOT NULL,                       -- snapshot: name + options at the time of enquiry
  quantity     INTEGER NOT NULL,
  unit_price   INTEGER NOT NULL,
  line_total   INTEGER NOT NULL
);

-- ---------- audit ----------
CREATE TABLE IF NOT EXISTS change_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  user_id     INTEGER,
  user_email  TEXT,
  entity      TEXT NOT NULL,                       -- product | variant | user | enquiry | system
  entity_ref  TEXT NOT NULL,                       -- AAR-### / slug / id
  action      TEXT NOT NULL,                       -- create | update | publish | archive | restore | delete | seed
  changes     TEXT                                 -- JSON {field: [before, after]}
);
CREATE INDEX IF NOT EXISTS change_log_entity ON change_log(entity, entity_ref);

-- ---------- bulk and corporate requests (no account needed) ----------
CREATE TABLE IF NOT EXISTS bulk_enquiries (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  reference     TEXT NOT NULL UNIQUE,
  organisation  TEXT,
  contact_name  TEXT NOT NULL,
  email         TEXT NOT NULL,
  mobile        TEXT NOT NULL,
  products      TEXT NOT NULL,      -- what they are interested in, free text
  quantity      INTEGER NOT NULL,
  budget        TEXT,
  needed_by     TEXT,               -- YYYY-MM-DD
  customisation TEXT,
  message       TEXT,
  status        TEXT NOT NULL DEFAULT 'New',
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- ---------- customer feedback (shown only after the team approves it) ----------
CREATE TABLE IF NOT EXISTS feedback (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id       INTEGER REFERENCES users(id),        -- null when the team adds feedback received elsewhere
  display_name  TEXT NOT NULL,                       -- what the customer agreed to show, e.g. "Asha R."
  city          TEXT,
  rating        INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  text          TEXT NOT NULL,
  product_slug  TEXT,                                -- optional: which piece it is about
  source        TEXT NOT NULL DEFAULT 'website',     -- website | whatsapp | email | in person
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','hidden')),
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  reviewed_at   TEXT,
  reviewed_by   TEXT
);
CREATE INDEX IF NOT EXISTS feedback_status ON feedback(status, product_slug);

-- ---------- custom orders: a piece made to the customer's own idea (no account needed) ----------
CREATE TABLE IF NOT EXISTS custom_orders (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  reference      TEXT NOT NULL UNIQUE,              -- CO-XXXXXX
  name           TEXT NOT NULL,
  email          TEXT NOT NULL,
  mobile         TEXT NOT NULL,                     -- E.164
  product_type   TEXT NOT NULL,                     -- e.g. Tote bag, Laptop sleeve, Something else
  size           TEXT,
  colours_fabric TEXT,
  quantity       INTEGER NOT NULL,
  needed_by      TEXT,                              -- YYYY-MM-DD
  budget         TEXT,
  notes          TEXT,
  image          TEXT,                              -- file name under PRIVATE_UPLOADS_DIR/custom-orders (never public)
  status         TEXT NOT NULL DEFAULT 'New',
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- ---------- offline sales (stalls, events, walk-ins), recorded in Admin (owner, 25 Nov 2026) ----------
-- One row per piece line. Recording lowers the variant's stock by what was there (stock_taken); stock_short says how
-- many more were sold than the stock showed (the stock count was wrong; shown on the dashboard until "Checked").
-- Undo puts stock_taken back and keeps the row (undone_at). Prices are kept for records and the Excel report only.
CREATE TABLE IF NOT EXISTS offline_sales (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  reference       TEXT NOT NULL UNIQUE,              -- OS-XXXXXX
  batch           TEXT NOT NULL,                     -- lines recorded together share it
  variant_id      INTEGER REFERENCES variants(id),
  product_code    TEXT NOT NULL,
  description     TEXT NOT NULL,                     -- snapshot: product — variant
  quantity        INTEGER NOT NULL CHECK (quantity > 0),
  sold_on         TEXT NOT NULL,                     -- YYYY-MM-DD
  place           TEXT,
  price_each      INTEGER,                           -- whole rupees; optional
  buyer_name      TEXT,
  buyer_phone     TEXT,
  note            TEXT,
  stock_before    INTEGER NOT NULL,
  stock_taken     INTEGER NOT NULL,
  stock_short     INTEGER NOT NULL DEFAULT 0,
  short_checked_at TEXT,
  short_checked_by TEXT,
  created_by      TEXT,
  created_at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  undone_at       TEXT,
  undone_by       TEXT
);
CREATE INDEX IF NOT EXISTS offline_sales_day ON offline_sales(sold_on);
