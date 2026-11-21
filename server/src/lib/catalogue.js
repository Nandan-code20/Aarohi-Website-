// Product ID / SKU generation and catalogue read helpers.
const db = require('../db');
const config = require('../config');
const { slugify, splitTags } = require('./text');

// ---- Product ID: AAR-### from a counter that only ever goes up (deleted numbers are never reused) ----
function formatCode(n) { return 'AAR-' + String(n).padStart(3, '0'); }

function highestIssued() {
  const d = db.get();
  const counter = d.prepare(`SELECT value FROM id_counter WHERE name='variant'`).get();
  const fromRows = d.prepare(`SELECT MAX(CAST(substr(product_code,5) AS INTEGER)) m FROM variants`).get().m || 0;
  return Math.max(counter ? counter.value : 0, fromRows);
}
function peekNextCode() { return formatCode(highestIssued() + 1); }
// Must run inside a transaction together with the INSERT that uses the number.
function takeNextNumber() {
  const n = highestIssued() + 1;
  db.get().prepare(`INSERT INTO id_counter(name,value) VALUES('variant',?) ON CONFLICT(name) DO UPDATE SET value=excluded.value`).run(n);
  return n;
}
function bumpCounterTo(n) {
  db.get().prepare(`INSERT INTO id_counter(name,value) VALUES('variant',?) ON CONFLICT(name) DO UPDATE SET value=MAX(value,excluded.value)`).run(n);
}

// ---- SKU: AAR-<PREFIX>[-<MODIFIER>...]-<DESIGN>-<NNN> ; NNN = the Product ID number ----
function codeExists(kind, code) {
  return !!db.get().prepare(`SELECT 1 FROM sku_codes WHERE kind=? AND code=?`).get(kind, code);
}
function validatePrefix(prefix) {
  const parts = String(prefix || '').split('-').filter(Boolean);
  if (!parts.length) return 'SKU prefix is required';
  if (!codeExists('type', parts[0])) return `Unknown product type code "${parts[0]}"`;
  for (const p of parts.slice(1)) if (!codeExists('modifier', p)) return `Unknown modifier code "${p}"`;
  return null;
}
function buildSku({ prefix, modifiers = [], design, number }) {
  return ['AAR', prefix, ...modifiers, design, String(number).padStart(3, '0')].join('-');
}

// ---- stock shown to customers never includes numbers ----
// Customers see only "Available" or "Made to order" (nothing is sold online; the team confirms quantities).
function stockStatus(qty) {
  return qty > 0 ? 'Available' : 'Made to order';
}

// Uploaded photos have smaller copies (name-480.webp, name-960.webp) for phones; seed photos do not.
const fsys = require('fs'), pathm = require('path');
const sizeCache = new Map();
function photoSizes(file) {
  if (!file) return null;
  if (!sizeCache.has(file)) {
    const stem = file.replace(/\.webp$/, '');
    const found = [480, 960].filter((w) => fsys.existsSync(pathm.join(config.uploadsDir, `${stem}-${w}.webp`)));
    sizeCache.set(file, found.length ? found.map((w) => `${config.basePath}/uploads/${stem}-${w}.webp ${w}w`).join(', ') : null);
  }
  const s = sizeCache.get(file);
  return s ? `${s}, ${config.basePath}/uploads/${file} 1600w` : null;
}

const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

function variantPublic(v) {
  return {
    product_code: v.product_code, sku: v.sku, name: v.name, details: v.details, options: parse(v.options, {}),
    price: v.price, stock_status: stockStatus(v.quantity), short_description: v.short_description,
    url_slug: v.url_slug, long_description: v.long_description, fabrics: splitTags(v.fabric), colours: splitTags(v.colours),
    photo: v.photo ? `${config.basePath}/uploads/${v.photo}` : null, photo_srcset: photoSizes(v.photo),
  };
}
function variantAdmin(v) {
  return { ...variantPublic(v), id: v.id, quantity: v.quantity, search_tags: v.search_tags, status: v.status,
    sort_order: v.sort_order, created_at: v.created_at, updated_at: v.updated_at, updated_by: v.updated_by, deleted_at: v.deleted_at,
    low_stock: v.quantity <= config.lowStockThreshold };
}
function productBase(p) {
  return { slug: p.slug, name: p.name, category: p.category, subcategory: p.subcategory,
    short_description: p.short_description, long_description: p.long_description,
    option_axes: parse(p.option_axes, []), extra_choices: parse(p.extra_choices, []),
    photo: p.photo ? `${config.basePath}/uploads/${p.photo}` : null, photo_srcset: photoSizes(p.photo), featured: p.featured || 0,
    // one piece on its own (small picture on the front-page slideshow); null = the slideshow crops the main photo
    single_photo: p.single_photo ? `${config.basePath}/uploads/${p.single_photo}` : null, single_photo_srcset: photoSizes(p.single_photo),
    occasions: parse(p.occasions, []) };
}

// A product's fabrics and colours = those of its variants (only the variants passed in, i.e. published ones on the public site).
function tagsOf(variants) {
  const uniq = (key) => { const m = new Map(); for (const v of variants) for (const t of v[key]) if (!m.has(t.toLowerCase())) m.set(t.toLowerCase(), t); return [...m.values()]; };
  return { fabrics: uniq('fabrics'), colours: uniq('colours') };
}

function listPublic() {
  const d = db.get();
  const products = d.prepare(`SELECT * FROM products WHERE status='published' ORDER BY sort_order, name`).all();
  const vs = d.prepare(`SELECT * FROM variants WHERE status='published' AND product_id=? ORDER BY sort_order, product_code`);
  return products.map((p) => {
    const variants = vs.all(p.id).map(variantPublic);
    if (!variants.length) return null;
    const prices = variants.map((v) => v.price);
    return { ...productBase(p), price_from: Math.min(...prices), price_to: Math.max(...prices), ...tagsOf(variants), variants };
  }).filter(Boolean);
}
function getPublic(slug) { return listPublic().find((p) => p.slug === slug) || null; }

function listAdmin({ includeDeleted = false } = {}) {
  const d = db.get();
  const where = includeDeleted ? '' : `WHERE status!='deleted'`;
  const products = d.prepare(`SELECT * FROM products ${where} ORDER BY sort_order, name`).all();
  const vs = d.prepare(`SELECT * FROM variants WHERE product_id=? ${includeDeleted ? '' : `AND status!='deleted'`} ORDER BY sort_order, product_code`);
  return products.map((p) => ({ ...productBase(p), id: p.id, sku_prefix: p.sku_prefix, status: p.status, sort_order: p.sort_order,
    created_at: p.created_at, updated_at: p.updated_at, updated_by: p.updated_by, deleted_at: p.deleted_at,
    variants: vs.all(p.id).map(variantAdmin) }));
}

function uniqueSlug(table, column, base) {
  const d = db.get(); let s = slugify(base) || 'item', i = 2;
  const q = d.prepare(`SELECT 1 FROM ${table} WHERE ${column}=?`);
  const root = s;
  while (q.get(s)) s = `${root}-${i++}`;
  return s;
}

module.exports = { formatCode, peekNextCode, takeNextNumber, bumpCounterTo, validatePrefix, codeExists, buildSku,
  stockStatus, variantPublic, variantAdmin, listPublic, getPublic, listAdmin, uniqueSlug, parse };
