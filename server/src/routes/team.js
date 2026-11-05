// Admin: team members (owner / editor) and spreadsheets (download everything, upload price/stock/status changes).
const express = require('express');
const ExcelJS = require('exceljs');
const { z } = require('zod');
const db = require('../db');
const config = require('../config');
const audit = require('../lib/audit');
const mailer = require('../lib/mailer');
const { hashPassword, randomToken } = require('../lib/security');
const { destroyAllSessions } = require('../middleware/auth');
const { tagList } = require('../lib/text');

const isOwner = (u) => u.role === 'admin' && (u.staff_role || 'owner') === 'owner';
function ownerOnly(req, res, next) {
  if (!isOwner(req.user)) return res.status(403).json({ error: 'OWNER_ONLY', message: 'Only owners can do this.' });
  next();
}
const staffOut = (u) => ({ id: u.id, full_name: u.full_name, email: u.email, role: u.staff_role || 'owner', disabled: !!u.is_disabled,
  must_change_password: !!u.must_change_password, created_at: u.created_at });

// ---------- spreadsheets ----------
const HEAD_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6DFD1' } };
function sheet(wb, name, columns, rows, note) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = columns.map(([header, key, width]) => ({ header, key, width }));
  ws.getRow(1).font = { bold: true }; ws.getRow(1).fill = HEAD_FILL;
  rows.forEach((r) => ws.addRow(r));
  if (note) { const n = wb.addWorksheet('Read me'); note.forEach((l) => n.addRow([l])); n.getColumn(1).width = 110; }
  return ws;
}
const EXPORTS = {
  products: (wb) => {
    const rows = db.get().prepare(`SELECT v.*, p.name AS product_name, p.category FROM variants v JOIN products p ON p.id=v.product_id
      WHERE v.status!='deleted' ORDER BY p.sort_order, p.name, v.sort_order, v.product_code`).all();
    const ws = sheet(wb, 'Products', [['Product ID', 'code', 12], ['SKU', 'sku', 24], ['Product', 'product', 22], ['Variant', 'details', 30], ['Category', 'category', 18],
      ['Price', 'price', 10], ['Stock', 'quantity', 10], ['Status', 'status', 12], ['Fabric', 'fabric', 22], ['Colour', 'colours', 22], ['Short description', 'short', 70], ['Photo', 'photo', 8]],
      rows.map((v) => ({ code: v.product_code, sku: v.sku, product: v.product_name, details: v.details, category: v.category, price: v.price, quantity: v.quantity,
        status: v.status, fabric: v.fabric || '', colours: v.colours || '', short: v.short_description || '', photo: v.photo ? 'yes' : 'no' })),
      ['How to update prices and stock with this file:',
        '1. Change only the columns Price, Stock, Status, Fabric, Colour or Short description. Do not change Product ID (it says which row is which).',
        '   Fabric and Colour: one or more words separated by commas, e.g. "Cotton, Zari" or "Red, Gold". They feed the Fabric and Colour filters on the home page.',
        '2. Status can be: published, draft, archived. Price and Stock are whole numbers.',
        '3. Save as .xlsx and upload it in Admin → Spreadsheet. You will see every change before it is applied.',
        'New products are added in Admin → Add (they get their Product ID and SKU automatically).']);
    ws.getColumn('price').numFmt = '"₹"#,##0';
  },
  enquiries: (wb) => {
    const rows = db.get().prepare(`SELECT e.*, l.description, l.sku, l.quantity, l.unit_price, l.line_total FROM enquiries e JOIN enquiry_lines l ON l.enquiry_id=e.id ORDER BY e.id DESC, l.id`).all();
    sheet(wb, 'Enquiries', [['Reference', 'reference', 12], ['Date', 'date', 12], ['Status', 'status', 12], ['Via', 'channel', 10], ['Customer', 'name', 24], ['E-mail', 'email', 28],
      ['Mobile', 'mobile', 16], ['Piece', 'description', 44], ['SKU', 'sku', 22], ['Qty', 'quantity', 6], ['Unit price', 'unit', 10], ['Line total', 'line', 11], ['Estimated total', 'total', 14], ['Message', 'message', 40]],
      rows.map((e) => ({ reference: e.reference, date: e.created_at.slice(0, 10), status: e.status, channel: e.channel, name: e.customer_name, email: e.customer_email,
        mobile: e.customer_mobile, description: e.description, sku: e.sku, quantity: e.quantity, unit: e.unit_price, line: e.line_total, total: e.estimated_total, message: e.message || '' })));
  },
  bulk: (wb) => {
    const rows = db.get().prepare(`SELECT * FROM bulk_enquiries ORDER BY id DESC`).all();
    sheet(wb, 'Bulk requests', [['Reference', 'reference', 12], ['Date', 'date', 12], ['Status', 'status', 12], ['Organisation', 'organisation', 24], ['Name', 'contact_name', 22],
      ['E-mail', 'email', 28], ['Mobile', 'mobile', 16], ['Pieces', 'products', 40], ['Quantity', 'quantity', 10], ['Budget', 'budget', 16], ['Needed by', 'needed_by', 12],
      ['Customisation', 'customisation', 30], ['Message', 'message', 40]], rows.map((b) => ({ ...b, date: b.created_at.slice(0, 10) })));
  },
  custom: (wb) => {
    const rows = db.get().prepare(`SELECT * FROM custom_orders ORDER BY id DESC`).all();
    sheet(wb, 'Custom orders', [['Reference', 'reference', 12], ['Date', 'date', 12], ['Status', 'status', 12], ['Name', 'name', 22], ['E-mail', 'email', 28],
      ['Phone', 'mobile', 16], ['Product', 'product_type', 22], ['Size', 'size', 18], ['Colours / fabric', 'colours_fabric', 26], ['Quantity', 'quantity', 10],
      ['Needed by', 'needed_by', 12], ['Budget', 'budget', 16], ['Notes', 'notes', 40], ['Picture', 'pic', 8]],
      rows.map((o) => ({ ...o, date: o.created_at.slice(0, 10), pic: o.image ? 'yes' : 'no' })));
  },
  customers: (wb) => {
    const rows = db.get().prepare(`SELECT * FROM users WHERE role='customer' AND is_disabled=0 ORDER BY id DESC`).all();
    sheet(wb, 'Customers', [['Name', 'full_name', 26], ['E-mail', 'email', 30], ['Mobile', 'mobile', 16], ['Mobile confirmed', 'mob', 16], ['E-mail confirmed', 'em', 16], ['Registered', 'date', 12]],
      rows.map((u) => ({ full_name: u.full_name, email: u.email, mobile: u.mobile, mob: u.mobile_verified_at ? 'yes' : 'no', em: u.email_verified_at ? 'yes' : 'no', date: u.created_at.slice(0, 10) })));
  },
};

// read an uploaded products sheet and work out what would change
async function planImport(base64) {
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(Buffer.from(base64, 'base64')); } catch { throw Object.assign(new Error('That file could not be read. Upload the .xlsx file downloaded from Admin → Spreadsheet.'), { status: 400 }); }
  const ws = wb.getWorksheet('Products') || wb.worksheets[0];
  const header = (ws.getRow(1).values || []).map((v) => String(v || '').trim().toLowerCase());
  const col = (name) => header.indexOf(name.toLowerCase());
  const c = { id: col('Product ID'), price: col('Price'), stock: col('Stock'), status: col('Status'), short: col('Short description'), fabric: col('Fabric'), colours: col('Colour') };
  if (c.id < 0) throw Object.assign(new Error('The sheet needs a “Product ID” column (use the downloaded products sheet).'), { status: 400 });
  const changes = [], problems = [];
  const get = db.get().prepare(`SELECT * FROM variants WHERE product_code=?`);
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const val = (i) => { if (i < 0) return undefined; const v = row.getCell(i).value; return v && typeof v === 'object' && 'result' in v ? v.result : v; };
    const code = String(val(c.id) || '').trim().toUpperCase();
    if (!code) return;
    const v = get.get(code);
    if (!v || v.status === 'deleted') { problems.push(`Row ${n}: ${code} not found — skipped`); return; }
    const ch = {};
    const num = (x, field) => { if (x === undefined || x === null || x === '') return undefined; const k = Number(x); if (!Number.isInteger(k) || k < 0) { problems.push(`Row ${n} (${code}): ${field} must be a whole number — skipped`); return null; } return k; };
    const price = num(val(c.price), 'Price'), stock = num(val(c.stock), 'Stock');
    if (price === null || stock === null) return;
    if (price !== undefined && price !== v.price) ch.price = [v.price, price];
    if (stock !== undefined && stock !== v.quantity) ch.quantity = [v.quantity, stock];
    const st = val(c.status); if (st !== undefined && st !== null && st !== '') {
      const s = String(st).trim().toLowerCase();
      if (!['published', 'draft', 'archived'].includes(s)) { problems.push(`Row ${n} (${code}): Status “${st}” must be published, draft or archived — skipped`); return; }
      if (s !== v.status) ch.status = [v.status, s];
    }
    const sh = val(c.short); if (sh !== undefined && sh !== null && String(sh).trim() !== (v.short_description || '')) ch.short_description = [v.short_description || '', String(sh).trim().slice(0, 500)];
    for (const k of ['fabric', 'colours']) {   // an empty cell clears the value; a missing column changes nothing
      if (c[k] < 0) continue;
      const nv = tagList(row.getCell(c[k]).text);   // .text also reads formatted (rich text) cells
      if (nv !== (v[k] || null)) ch[k] = [v[k] || null, nv];
    }
    if (Object.keys(ch).length) changes.push({ product_code: code, name: `${v.name} — ${v.details}`, changes: ch });
  });
  return { changes, problems };
}

module.exports = function teamRoutes() {
  const r = express.Router();

  // ----- spreadsheets -----
  r.get('/export/:what(products|enquiries|bulk|custom|customers)', async (req, res, next) => {
    try {
      if (req.params.what === 'customers' && !isOwner(req.user)) return res.status(403).json({ error: 'OWNER_ONLY', message: 'Only owners can download the customer list.' });
      const wb = new ExcelJS.Workbook(); wb.creator = 'Aarohi website';
      EXPORTS[req.params.what](wb);
      audit.log(req.user, 'export', req.params.what, 'download');
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="Aarohi-${req.params.what}-${new Date().toISOString().slice(0, 10)}.xlsx"`);
      res.send(Buffer.from(await wb.xlsx.writeBuffer()));
    } catch (e) { next(e); }
  });
  r.post('/import/products', async (req, res, next) => {
    try {
      const p = z.object({ data: z.string().min(10), apply: z.boolean().default(false) }).safeParse(req.body || {});
      if (!p.success) return res.status(400).json({ error: 'VALIDATION', message: 'Choose the .xlsx file to upload.' });
      const plan = await planImport(p.data.data.replace(/^data:[^,]*,/, ''));
      if (p.data.apply) {
        const d = db.get();
        d.transaction(() => {
          for (const c of plan.changes) {
            const sets = Object.entries(c.changes).map(([k]) => `${k}=@${k}`).join(',');
            const vals = Object.fromEntries(Object.entries(c.changes).map(([k, [, after]]) => [k, after]));
            d.prepare(`UPDATE variants SET ${sets}, updated_at=@now, updated_by=@by WHERE product_code=@code`).run({ ...vals, now: db.now(), by: req.user.email, code: c.product_code });
            audit.log(req.user, 'variant', c.product_code, 'import', c.changes);
          }
        })();
      }
      res.json({ applied: p.data.apply, ...plan });
    } catch (e) { if (e.status) return res.status(e.status).json({ error: 'IMPORT', message: e.message }); next(e); }
  });

  // ----- team members -----
  r.get('/staff', ownerOnly, (req, res) => res.json({ staff: db.get().prepare(`SELECT * FROM users WHERE role='admin' ORDER BY id`).all().map(staffOut) }));
  r.post('/staff', ownerOnly, async (req, res, next) => {
    try {
      const p = z.object({ full_name: z.string().trim().min(2).max(100), email: z.string().trim().toLowerCase().email('Enter a valid e-mail address'), role: z.enum(['owner', 'editor']) }).safeParse(req.body || {});
      if (!p.success) return res.status(400).json({ error: 'VALIDATION', message: p.error.issues[0].message });
      const d = db.get();
      if (d.prepare(`SELECT 1 FROM users WHERE email=?`).get(p.data.email)) return res.status(409).json({ error: 'EXISTS', message: 'Someone with this e-mail already has an account.' });
      const temp = randomToken(9);   // sent once by e-mail; must be changed at first login
      const info = d.prepare(`INSERT INTO users (role,staff_role,full_name,email,password_hash,email_verified_at,must_change_password) VALUES ('admin',?,?,?,?,?,1)`)
        .run(p.data.role, p.data.full_name, p.data.email, await hashPassword(temp), db.now());
      audit.log(req.user, 'user', info.lastInsertRowid, 'staff_create', { role: [null, p.data.role] });
      await mailer.send({ to: p.data.email, subject: 'Your Aarohi admin account',
        text: `Hello ${p.data.full_name},\n\n${req.user.full_name} added you to the Aarohi website team (${p.data.role === 'owner' ? 'owner' : 'editor'}).\n\nLog in at ${config.appUrl}/login\nE-mail: ${p.data.email}\nTemporary password: ${temp}\n\nYou will be asked to choose your own password.\n\nAarohi — Dream School Foundation` });
      res.status(201).json({ staff: staffOut(d.prepare(`SELECT * FROM users WHERE id=?`).get(info.lastInsertRowid)) });
    } catch (e) { next(e); }
  });
  r.patch('/staff/:id', ownerOnly, (req, res) => {
    const p = z.object({ role: z.enum(['owner', 'editor']).optional(), disabled: z.boolean().optional() }).safeParse(req.body || {});
    if (!p.success) return res.status(400).json({ error: 'VALIDATION', message: 'Nothing to change.' });
    const d = db.get();
    const u = d.prepare(`SELECT * FROM users WHERE id=? AND role='admin'`).get(Number(req.params.id));
    if (!u) return res.status(404).json({ error: 'NOT_FOUND', message: 'Team member not found.' });
    if (u.id === req.user.id) return res.status(400).json({ error: 'SELF', message: 'You cannot change your own role or switch yourself off.' });
    const owners = d.prepare(`SELECT COUNT(*) n FROM users WHERE role='admin' AND is_disabled=0 AND COALESCE(staff_role,'owner')='owner' AND id!=?`).get(u.id).n;
    const losingOwner = (u.staff_role || 'owner') === 'owner' && (p.data.role === 'editor' || p.data.disabled === true);
    if (losingOwner && owners < 1) return res.status(400).json({ error: 'LAST_OWNER', message: 'There must always be at least one active owner.' });
    if (p.data.role) d.prepare(`UPDATE users SET staff_role=?, updated_at=? WHERE id=?`).run(p.data.role, db.now(), u.id);
    if (p.data.disabled !== undefined) { d.prepare(`UPDATE users SET is_disabled=?, updated_at=? WHERE id=?`).run(p.data.disabled ? 1 : 0, db.now(), u.id); if (p.data.disabled) destroyAllSessions(u.id); }
    audit.log(req.user, 'user', u.id, 'staff_update', { role: [u.staff_role || 'owner', p.data.role || u.staff_role || 'owner'], disabled: [!!u.is_disabled, p.data.disabled ?? !!u.is_disabled] });
    res.json({ staff: staffOut(d.prepare(`SELECT * FROM users WHERE id=?`).get(u.id)) });
  });
  return r;
};
module.exports.isOwner = isOwner;
