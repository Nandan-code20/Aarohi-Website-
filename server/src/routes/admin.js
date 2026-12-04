// Admin API: products (homepage items), variants (rows with AAR-### / SKU), SKU codes, low stock, customers, change log.
// Every route here requires an admin session (see app.js) and every change is written to change_log.
const express = require('express');
const { z } = require('zod');
const db = require('../db');
const audit = require('../lib/audit');
const cat = require('../lib/catalogue');
const config = require('../config');
const { tagList } = require('../lib/text');

const STATUSES = ['draft', 'published', 'archived', 'deleted'];
const optionsSchema = z.record(z.string().max(40), z.string().trim().min(1).max(80)).default({});
const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,6}$/, 'Codes are 1–6 capital letters/digits');

const productIn = z.object({
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(80),
  subcategory: z.string().trim().max(80).optional().nullable(),
  sku_prefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,6}(-[A-Z0-9]{1,6}){0,3}$/, 'SKU prefix like TOT or PCH-PN'),
  short_description: z.string().trim().max(500).optional().nullable(),
  long_description: z.string().trim().max(5000).optional().nullable(),
  option_axes: z.array(z.string().trim().min(1).max(40)).max(4).default([]),
  occasions: z.array(z.string().trim().min(2).max(30)).max(8).default([]),   // shop-by-occasion filters
  extra_choices: z.array(z.object({ name: z.string().min(1).max(40), values: z.array(z.string().min(1).max(40)).min(2).max(10) })).max(3).default([]),
  sort_order: z.number().int().min(0).max(9999).default(0),
  featured: z.number().int().min(0).max(99).default(0),   // front-page slideshow position (0 = not shown)
  status: z.enum(['draft', 'published']).default('draft'),
});
const variantIn = z.object({
  details: z.string().trim().min(1).max(120),
  name: z.string().trim().min(2).max(120).optional(),                 // defaults to the product name
  options: optionsSchema,
  design_code: code,
  modifier_codes: z.array(code).max(3).default([]),
  price: z.number().int('Price in whole rupees').min(0).max(1000000),
  quantity: z.number().int().min(0).max(100000),
  short_description: z.string().trim().max(500).optional().nullable(),
  long_description: z.string().trim().max(5000).optional().nullable(),
  search_tags: z.string().trim().max(500).optional().nullable(),
  fabric: z.string().max(300).optional().nullable(),    // comma-separated, e.g. "Cotton, Zari"
  colours: z.string().max(300).optional().nullable(),   // comma-separated, e.g. "Red, Gold"
  sort_order: z.number().int().min(0).max(9999).default(0),
  status: z.enum(['draft', 'published']).default('draft'),
});
// SKU, Product ID, design/modifier codes cannot be edited after creation (existing SKUs stay unchanged).
const variantPatch = variantIn.omit({ design_code: true, modifier_codes: true, status: true }).partial();
const productPatch = productIn.omit({ sku_prefix: true, status: true }).partial();

const bad = (res, err) => res.status(400).json({ error: 'VALIDATION', message: err.issues[0].path.join('.') + ': ' + err.issues[0].message,
  fields: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })) });

const getProduct = (slug) => db.get().prepare(`SELECT * FROM products WHERE slug=?`).get(slug);
const getVariant = (codeStr) => db.get().prepare(`SELECT * FROM variants WHERE product_code=?`).get(String(codeStr).toUpperCase());

// Status changes. archive = hidden but restorable; delete = hidden, record kept with deleted_at (not restorable here).
function transition(current, action) {
  const map = { publish: ['draft', 'archived'], unpublish: ['published'], archive: ['draft', 'published'], restore: ['archived'], delete: ['draft', 'published', 'archived'] };
  const to = { publish: 'published', unpublish: 'draft', archive: 'archived', restore: 'draft', delete: 'deleted' }[action];
  if (!map[action]) return { error: 'Unknown action' };
  if (!map[action].includes(current)) return { error: `Cannot ${action} an item that is ${current}` };
  return { to };
}

module.exports = function adminRoutes() {
  const r = express.Router();
  const d = () => db.get();

  // ---------- products ----------
  r.get('/products', (req, res) => res.json({ products: cat.listAdmin({ includeDeleted: req.query.include_deleted === '1' }), next_product_code: cat.peekNextCode() }));

  r.post('/products', (req, res) => {
    const p = productIn.safeParse(req.body || {});
    if (!p.success) return bad(res, p.error);
    const b = p.data;
    const err = cat.validatePrefix(b.sku_prefix);
    if (err) return res.status(400).json({ error: 'SKU_CODE', message: err + '. Add it under SKU codes first.' });
    const slug = cat.uniqueSlug('products', 'slug', b.name);
    d().prepare(`INSERT INTO products (slug,name,category,subcategory,sku_prefix,short_description,long_description,option_axes,extra_choices,sort_order,status,updated_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(slug, b.name, b.category, b.subcategory || null, b.sku_prefix, b.short_description || null, b.long_description || null,
      JSON.stringify(b.option_axes), JSON.stringify(b.extra_choices), b.sort_order, b.status, req.user.email);
    const row = getProduct(slug);
    audit.log(req.user, 'product', slug, 'create', audit.diff({}, row));
    res.status(201).json({ product: cat.listAdmin({ includeDeleted: true }).find((x) => x.slug === slug) });
  });

  r.patch('/products/:slug', (req, res) => {
    const before = getProduct(req.params.slug);
    if (!before || before.status === 'deleted') return res.status(404).json({ error: 'NOT_FOUND', message: 'Product not found.' });
    const p = productPatch.safeParse(req.body || {});
    if (!p.success) return bad(res, p.error);
    const b = { ...p.data };
    if (b.option_axes) b.option_axes = JSON.stringify(b.option_axes);
    if (b.extra_choices) b.extra_choices = JSON.stringify(b.extra_choices);
    if (b.occasions) b.occasions = JSON.stringify([...new Set(b.occasions)]);
    const keys = Object.keys(b);
    if (!keys.length) return res.status(400).json({ error: 'VALIDATION', message: 'Nothing to update.' });
    d().prepare(`UPDATE products SET ${keys.map((k) => `${k}=@${k}`).join(',')}, updated_at=@now, updated_by=@by WHERE id=@id`)
      .run({ ...b, now: db.now(), by: req.user.email, id: before.id });
    const after = getProduct(req.params.slug);
    audit.log(req.user, 'product', before.slug, 'update', audit.diff(before, after));
    res.json({ product: cat.listAdmin({ includeDeleted: true }).find((x) => x.slug === before.slug) });
  });

  r.post('/products/:slug/:action(publish|unpublish|archive|restore|delete)', (req, res) => {
    const before = getProduct(req.params.slug);
    if (!before) return res.status(404).json({ error: 'NOT_FOUND', message: 'Product not found.' });
    const t = transition(before.status, req.params.action);
    if (t.error) return res.status(409).json({ error: 'BAD_STATUS', message: t.error });
    d().prepare(`UPDATE products SET status=?, deleted_at=?, updated_at=?, updated_by=? WHERE id=?`)
      .run(t.to, t.to === 'deleted' ? db.now() : null, db.now(), req.user.email, before.id);
    audit.log(req.user, 'product', before.slug, req.params.action, { status: [before.status, t.to] });
    res.json({ ok: true, status: t.to });
  });

  // ---------- variants ----------
  r.get('/next-ids', (req, res) => {
    const prod = req.query.product ? getProduct(req.query.product) : null;
    const next = cat.peekNextCode();
    let sku_preview = null;
    if (prod && req.query.design) {
      const mods = String(req.query.modifiers || '').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
      sku_preview = cat.buildSku({ prefix: prod.sku_prefix, modifiers: mods, design: String(req.query.design).toUpperCase(), number: Number(next.slice(4)) });
    }
    res.json({ next_product_code: next, sku_preview });
  });

  r.post('/products/:slug/variants', (req, res) => {
    const prod = getProduct(req.params.slug);
    if (!prod || prod.status === 'deleted') return res.status(404).json({ error: 'NOT_FOUND', message: 'Product not found.' });
    const p = variantIn.safeParse(req.body || {});
    if (!p.success) return bad(res, p.error);
    const b = p.data;
    if (!cat.codeExists('design', b.design_code)) return res.status(400).json({ error: 'SKU_CODE', message: `Unknown design code "${b.design_code}". Add it under SKU codes first.` });
    for (const m of b.modifier_codes) if (!cat.codeExists('modifier', m)) return res.status(400).json({ error: 'SKU_CODE', message: `Unknown modifier code "${m}". Add it under SKU codes first.` });

    const create = d().transaction(() => {
      const n = cat.takeNextNumber();
      const product_code = cat.formatCode(n);
      const sku = cat.buildSku({ prefix: prod.sku_prefix, modifiers: b.modifier_codes, design: b.design_code, number: n });
      if (d().prepare(`SELECT 1 FROM variants WHERE sku=?`).get(sku)) throw Object.assign(new Error(`SKU ${sku} already exists`), { status: 409 });
      const name = b.name || prod.name;
      const url_slug = cat.uniqueSlug('variants', 'url_slug', `${name} ${b.details}`);
      d().prepare(`INSERT INTO variants (product_code,sku,product_id,name,details,options,price,quantity,short_description,url_slug,search_tags,long_description,fabric,colours,sort_order,status,updated_by)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(product_code, sku, prod.id, name, b.details, JSON.stringify(b.options), b.price, b.quantity,
        b.short_description || null, url_slug, b.search_tags || null, b.long_description || null, tagList(b.fabric), tagList(b.colours), b.sort_order, b.status, req.user.email);
      return product_code;
    });
    let product_code;
    try { product_code = create(); } catch (e) { return res.status(e.status || 500).json({ error: 'CREATE_FAILED', message: e.message }); }
    const row = getVariant(product_code);
    audit.log(req.user, 'variant', product_code, 'create', audit.diff({}, row));
    res.status(201).json({ variant: cat.variantAdmin(row) });
  });

  r.patch('/variants/:code', (req, res) => {
    const before = getVariant(req.params.code);
    if (!before || before.status === 'deleted') return res.status(404).json({ error: 'NOT_FOUND', message: 'Variant not found.' });
    const p = variantPatch.safeParse(req.body || {});
    if (!p.success) return bad(res, p.error);
    const b = { ...p.data };
    if (b.options) b.options = JSON.stringify(b.options);
    for (const k of ['fabric', 'colours']) if (k in b) b[k] = tagList(b[k]);
    const keys = Object.keys(b);
    if (!keys.length) return res.status(400).json({ error: 'VALIDATION', message: 'Nothing to update.' });
    d().prepare(`UPDATE variants SET ${keys.map((k) => `${k}=@${k}`).join(',')}, updated_at=@now, updated_by=@by WHERE id=@id`)
      .run({ ...b, now: db.now(), by: req.user.email, id: before.id });
    const after = getVariant(before.product_code);
    audit.log(req.user, 'variant', before.product_code, 'update', audit.diff(before, after));
    res.json({ variant: cat.variantAdmin(after) });
  });

  r.post('/variants/:code/:action(publish|unpublish|archive|restore|delete)', (req, res) => {
    const before = getVariant(req.params.code);
    if (!before) return res.status(404).json({ error: 'NOT_FOUND', message: 'Variant not found.' });
    const t = transition(before.status, req.params.action);
    if (t.error) return res.status(409).json({ error: 'BAD_STATUS', message: t.error });
    d().prepare(`UPDATE variants SET status=?, deleted_at=?, updated_at=?, updated_by=? WHERE id=?`)
      .run(t.to, t.to === 'deleted' ? db.now() : null, db.now(), req.user.email, before.id);
    audit.log(req.user, 'variant', before.product_code, req.params.action, { status: [before.status, t.to] });
    res.json({ ok: true, status: t.to });
  });

  // ---------- photos ----------
  // Body: { data: "data:image/jpeg;base64,..." } (JPEG, PNG or WebP, up to 10 MB) or { remove: true }.
  // Every product photo is saved the same size (owner, 4 Dec 2026): a square 1600 × 1600 px WebP, the shape of the
  // website's tiles and product page. Admin's crop window sends it square already; anything else is cut to the
  // centre square here, and small photos are enlarged. Old files are kept on disk (the change log points to them).
  const PHOTO_SIZE = 1600;   // px, square
  async function savePhoto(dataUrl) {
    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
    if (!m) throw Object.assign(new Error('Upload a JPEG, PNG or WebP photo.'), { status: 400 });
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 10 * 1024 * 1024) throw Object.assign(new Error('Photos can be up to 10 MB.'), { status: 413 });
    const sharp = require('sharp');
    let out;
    try {
      out = await sharp(buf, { limitInputPixels: 60e6 }).rotate().resize(PHOTO_SIZE, PHOTO_SIZE, { fit: 'cover', position: 'centre' }).webp({ quality: 82 }).toBuffer();
    } catch { throw Object.assign(new Error('That file is not a readable image.'), { status: 400 }); }
    const stem = `up-${Date.now().toString(36)}-${require('crypto').randomBytes(4).toString('hex')}`, name = `${stem}.webp`;
    const fsx = require('fs'), px = require('path');
    fsx.writeFileSync(px.join(config.uploadsDir, name), out);
    for (const w of [480, 960]) {   // smaller copies so phones download less
      fsx.writeFileSync(px.join(config.uploadsDir, `${stem}-${w}.webp`), await sharp(out).resize(w, w).webp({ quality: 80 }).toBuffer());
    }
    return name;
  }
  // column: 'photo' (main photo) or, for products, 'single_photo' (one piece on its own: the small picture on the
  // front-page slideshow, owner 21 Nov 2026). Only these two fixed names are ever used in the SQL.
  async function photoRoute(req, res, table, row, ref, entity, column = 'photo') {
    if (!['photo', 'single_photo'].includes(column)) throw new Error('bad photo column');
    if (!row || row.status === 'deleted') return res.status(404).json({ error: 'NOT_FOUND', message: 'Not found.' });
    try {
      const name = req.body && req.body.remove ? null : await savePhoto(req.body && req.body.data);
      d().prepare(`UPDATE ${table} SET ${column}=?, updated_at=?, updated_by=? WHERE id=?`).run(name, db.now(), req.user.email, row.id);
      const what = column === 'photo' ? 'photo' : 'single_photo';
      audit.log(req.user, entity, ref, name ? what : `${what}_removed`, { [column]: [row[column], name] });
      res.json({ ok: true, [column]: name ? `${config.basePath}/uploads/${name}` : null });
    } catch (e) { res.status(e.status || 500).json({ error: 'PHOTO', message: e.status ? e.message : 'Could not save the photo.' }); if (!e.status) console.error(e); }
  }
  r.post('/variants/:code/photo', (req, res) => { const v = getVariant(req.params.code); photoRoute(req, res, 'variants', v, v && v.product_code, 'variant'); });
  r.post('/products/:slug/photo', (req, res) => { const p = getProduct(req.params.slug); photoRoute(req, res, 'products', p, req.params.slug, 'product'); });
  r.post('/products/:slug/single-photo', (req, res) => { const p = getProduct(req.params.slug); photoRoute(req, res, 'products', p, req.params.slug, 'product', 'single_photo'); });

  // ---------- SKU code table ----------
  r.get('/sku-codes', (req, res) => res.json({ codes: d().prepare(`SELECT kind,code,label FROM sku_codes ORDER BY kind,code`).all() }));
  r.post('/sku-codes', (req, res) => {
    const p = z.object({ kind: z.enum(['type', 'modifier', 'design']), code, label: z.string().trim().min(2).max(60) }).safeParse(req.body || {});
    if (!p.success) return bad(res, p.error);
    if (cat.codeExists(p.data.kind, p.data.code)) return res.status(409).json({ error: 'EXISTS', message: 'That code already exists.' });
    d().prepare(`INSERT INTO sku_codes (kind,code,label) VALUES (?,?,?)`).run(p.data.kind, p.data.code, p.data.label);
    audit.log(req.user, 'sku_code', `${p.data.kind}:${p.data.code}`, 'create', { label: [null, p.data.label] });
    res.status(201).json({ ok: true });
  });

  // ---------- reports ----------
  r.get('/low-stock', (req, res) => {
    const rows = d().prepare(`SELECT v.*, p.name AS product_name FROM variants v JOIN products p ON p.id=v.product_id
      WHERE v.status IN ('draft','published') AND v.quantity <= ? ORDER BY v.quantity, v.product_code`).all(config.lowStockThreshold);
    res.json({ threshold: config.lowStockThreshold, variants: rows.map((v) => ({ ...cat.variantAdmin(v), product_name: v.product_name })) });
  });

  r.get('/customers', (req, res) => {
    if (req.user.staff_role === 'editor') return res.status(403).json({ error: 'OWNER_ONLY', message: 'Only owners can see the customer list.' });
    const rows = d().prepare(`SELECT id,full_name,email,mobile,date_of_birth,email_verified_at,mobile_verified_at,is_disabled,created_at
      FROM users WHERE role='customer' ORDER BY created_at DESC`).all();
    res.json({ customers: rows });
  });

  r.get('/change-log', (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 100, 1000);
    const where = [], args = [];
    if (req.query.entity) { where.push('entity=?'); args.push(String(req.query.entity)); }
    if (req.query.ref) { where.push('entity_ref=?'); args.push(String(req.query.ref)); }
    const rows = d().prepare(`SELECT * FROM change_log ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT ?`).all(...args, limit);
    res.json({ entries: rows.map((x) => ({ ...x, changes: x.changes ? JSON.parse(x.changes) : null })) });
  });

  return r;
};
module.exports.STATUSES = STATUSES;
