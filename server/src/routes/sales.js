// Admin: offline sales, the dashboard, the "needs attention" count (badge) and the dashboard's Excel report.
// Owner decisions, 25 Nov 2026 (docs/DECISIONS.md): no money on screen (counts and pieces; sale prices only in Excel);
// offline sales lower stock at once; a sale above the stock is saved (stock goes to 0) and flagged until "Checked";
// editors see everything except buyers' names and phone numbers.
const express = require('express');
const crypto = require('crypto');
const ExcelJS = require('exceljs');
const { z } = require('zod');
const db = require('../db');
const config = require('../config');
const audit = require('../lib/audit');
const { normaliseMobile } = require('../lib/text');

const isOwner = (u) => u.role === 'admin' && (u.staff_role || 'owner') === 'owner';
const d = () => db.get();
const code = (prefix) => prefix + '-' + Array.from(crypto.randomBytes(6), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
const ACTIVE = `('draft','published')`;               // variants that count as stock
const today = () => new Date().toISOString().slice(0, 10);
const validationError = (res, issues) => res.status(400).json({ error: 'VALIDATION', message: issues[0].message,
  fields: issues.map((x) => ({ field: x.path.join('.'), message: x.message })) });

// ---------- recording sales ----------
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-11-25')
  .refine((s) => !Number.isNaN(Date.parse(s + 'T00:00:00Z')), 'Not a real date')
  .refine((s) => s <= today(), 'The date cannot be in the future')
  .refine((s) => s >= '2020-01-01', 'The date is too far back');
const lineIn = z.object({
  product_code: z.string().trim().toUpperCase().regex(/^AAR-\d{3,}$/, 'Choose a piece'),
  quantity: z.coerce.number().int('Whole pieces only').min(1, 'At least 1 piece').max(10000),
  price_each: z.union([z.coerce.number().int('Whole rupees only').min(0).max(1000000), z.literal(''), z.null()]).optional(),
});
const saleIn = z.object({
  sold_on: dateStr,
  place: z.string().trim().max(120).optional().default(''),
  buyer_name: z.string().trim().max(100).optional().default(''),
  buyer_phone: z.string().trim().max(20).optional().default(''),
  note: z.string().trim().max(500).optional().default(''),
  lines: z.array(lineIn).min(1, 'Add at least one piece').max(100, 'Up to 100 pieces at a time'),
});

// Saves the lines (each may have its own date/place, for the Excel import) in one transaction.
function recordSales(user, rows) {
  const batch = code('B'), out = [], warnings = [];
  const getV = d().prepare(`SELECT v.*, p.name AS product_name FROM variants v JOIN products p ON p.id=v.product_id WHERE v.product_code=?`);
  const ins = d().prepare(`INSERT INTO offline_sales (reference,batch,variant_id,product_code,description,quantity,sold_on,place,price_each,buyer_name,buyer_phone,note,stock_before,stock_taken,stock_short,created_by)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const setStock = d().prepare(`UPDATE variants SET quantity=?, updated_at=?, updated_by=? WHERE id=?`);
  d().transaction(() => {
    for (const r of rows) {
      const v = getV.get(r.product_code);
      if (!v || v.status === 'deleted') throw Object.assign(new Error(`${r.product_code} is not a piece in the catalogue.`), { status: 400 });
      const before = v.quantity, taken = Math.min(before, r.quantity), short = r.quantity - taken, after = before - taken;
      const ref = code('OS');
      const description = `${v.product_name} — ${v.details || v.name}`;
      ins.run(ref, batch, v.id, v.product_code, description, r.quantity, r.sold_on, r.place || null,
        r.price_each === '' || r.price_each === undefined || r.price_each === null ? null : r.price_each,
        r.buyer_name || null, r.buyer_phone || null, r.note || null, before, taken, short, user.email);
      setStock.run(after, db.now(), user.email, v.id);
      audit.log(user, 'sale', ref, 'create', { quantity: [null, r.quantity], sold_on: [null, r.sold_on], place: [null, r.place || null] });
      audit.log(user, 'variant', v.product_code, 'offline_sale', { quantity: [before, after] });
      if (short) warnings.push({ reference: ref, product_code: v.product_code, description, sold: r.quantity, in_stock: before, short });
      out.push({ reference: ref, product_code: v.product_code, description, quantity: r.quantity, stock_after: after });
    }
  })();
  return { batch, sales: out, warnings };
}

const saleOut = (s, owner) => ({ reference: s.reference, batch: s.batch, product_code: s.product_code, description: s.description,
  quantity: s.quantity, sold_on: s.sold_on, place: s.place, price_each: s.price_each, note: s.note,
  buyer_name: owner ? s.buyer_name : undefined, buyer_phone: owner ? s.buyer_phone : undefined, has_buyer: !!(s.buyer_name || s.buyer_phone),
  stock_before: s.stock_before, stock_taken: s.stock_taken, stock_short: s.stock_short, short_checked: !!s.short_checked_at,
  created_by: s.created_by, created_at: s.created_at, undone: !!s.undone_at, undone_at: s.undone_at, undone_by: s.undone_by });

// ---------- Excel: template and import ----------
const COLS = [['Product ID', 'code', 13], ['Quantity', 'qty', 10], ['Date (YYYY-MM-DD)', 'date', 18], ['Place', 'place', 26],
  ['Price each (₹)', 'price', 14], ['Buyer name', 'buyer', 22], ['Buyer phone', 'phone', 16], ['Note', 'note', 30]];
const HEAD_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6DFD1' } };
function addSheet(wb, name, cols, rows) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = cols.map(([header, key, width]) => ({ header, key, width }));
  ws.getRow(1).font = { bold: true }; ws.getRow(1).fill = HEAD_FILL;
  rows.forEach((r) => ws.addRow(r));
  return ws;
}
async function templateBook() {
  const wb = new ExcelJS.Workbook(); wb.creator = 'Aarohi website';
  addSheet(wb, 'Sales', COLS, [{ code: 'AAR-001', qty: 1, date: today(), place: 'Example: Diwali mela, Malleswaram', price: 400, buyer: '', phone: '', note: 'Delete this example row' }]);
  const pieces = d().prepare(`SELECT v.product_code, p.name, v.details, v.price, v.quantity FROM variants v JOIN products p ON p.id=v.product_id
    WHERE v.status IN ${ACTIVE} ORDER BY p.sort_order, p.name, v.sort_order, v.product_code`).all();
  addSheet(wb, 'Pieces', [['Product ID', 'code', 13], ['Product', 'name', 24], ['Variant', 'details', 34], ['Price (₹)', 'price', 10], ['In stock', 'qty', 10]],
    pieces.map((p) => ({ code: p.product_code, name: p.name, details: p.details, price: p.price, qty: p.quantity })));
  const n = wb.addWorksheet('Read me');
  ['How to record many offline sales at once (for example after a stall or an event):',
    '1. On the "Sales" sheet, one row per piece: Product ID (see the "Pieces" sheet), Quantity and Date are needed.',
    '   Place, Price each, Buyer name, Buyer phone and Note are optional. Delete the example row.',
    '2. Save as .xlsx and upload it in Admin → Sales → "Upload sales from Excel".',
    '3. You see every row and any problem before anything is saved. Saving lowers the stock of each piece.',
    'A sale can be undone in Admin → Sales; that puts the stock back.'].forEach((l) => n.addRow([l]));
  n.getColumn(1).width = 110;
  return wb;
}
function cellText(cell) {
  const v = cell.value;
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object' && 'result' in v) return v.result instanceof Date ? v.result.toISOString().slice(0, 10) : String(v.result ?? '');
  if (typeof v === 'object' && v.richText) return v.richText.map((t) => t.text).join('');
  if (typeof v === 'object' && v.text) return String(v.text);
  return String(v).trim();
}
const toIso = (s) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);   // 25/11/2026 (day first, as in India)
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : s;
};
async function planImport(base64) {
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(Buffer.from(base64, 'base64')); } catch { throw Object.assign(new Error('That file could not be read. Use the template from Admin → Sales.'), { status: 400 }); }
  const ws = wb.getWorksheet('Sales') || wb.worksheets[0];
  const header = Array.from(ws.getRow(1).values || [], (v) => String(v || '').trim().toLowerCase());   // values is sparse (cell 0 is empty)
  const col = (start) => header.findIndex((h) => h.startsWith(start.toLowerCase()));
  const c = { code: col('Product ID'), qty: col('Quantity'), date: col('Date'), place: col('Place'), price: col('Price'), buyer: col('Buyer name'), phone: col('Buyer phone'), note: col('Note') };
  if (c.code < 0 || c.qty < 0 || c.date < 0) throw Object.assign(new Error('The sheet needs the columns Product ID, Quantity and Date (use the template from Admin → Sales).'), { status: 400 });
  const rows = [], problems = [];
  const getV = d().prepare(`SELECT v.*, p.name AS product_name FROM variants v JOIN products p ON p.id=v.product_id WHERE v.product_code=?`);
  const stockLeft = new Map();
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const t = (i) => (i < 0 ? '' : cellText(row.getCell(i)));
    if (!t(c.code) && !t(c.qty)) return;   // empty row
    const raw = { product_code: t(c.code), quantity: t(c.qty), price_each: t(c.price) || null };
    const parsed = lineIn.safeParse(raw);
    const date = dateStr.safeParse(toIso(t(c.date)));
    const phoneRaw = t(c.phone), phone = phoneRaw ? normaliseMobile(phoneRaw) : '';
    const errs = [];
    if (!parsed.success) errs.push(parsed.error.issues[0].message);
    if (!date.success) errs.push(`Date: ${date.error.issues[0].message}`);
    if (phoneRaw && !phone) errs.push('Buyer phone is not a phone number');
    const v = parsed.success ? getV.get(parsed.data.product_code) : null;
    if (parsed.success && (!v || v.status === 'deleted')) errs.push(`${parsed.data.product_code} is not a piece in the catalogue`);
    if (errs.length) { problems.push(`Row ${n}: ${errs.join('; ')}`); return; }
    const left = stockLeft.has(v.product_code) ? stockLeft.get(v.product_code) : v.quantity;
    const short = Math.max(0, parsed.data.quantity - left);
    stockLeft.set(v.product_code, Math.max(0, left - parsed.data.quantity));
    rows.push({ row: n, product_code: v.product_code, description: `${v.product_name} — ${v.details || v.name}`, quantity: parsed.data.quantity,
      sold_on: date.data, place: t(c.place).slice(0, 120), price_each: parsed.data.price_each ?? null,
      buyer_name: t(c.buyer).slice(0, 100), buyer_phone: phone || '', note: t(c.note).slice(0, 500), in_stock: left, short });
  });
  if (!rows.length && !problems.length) problems.push('The sheet has no sales rows.');
  return { rows, problems };
}

// ---------- dashboard ----------
const PERIODS = { 7: 7, 30: 30, 90: 90 };
function periodOf(p, now = new Date()) {
  if (p === 'year') {
    const start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    const prevStart = new Date(Date.UTC(now.getUTCFullYear() - 1, 0, 1));
    const prevEnd = new Date(now); prevEnd.setUTCFullYear(now.getUTCFullYear() - 1);
    return { key: 'year', label: `This year (since 1 January ${now.getUTCFullYear()})`, start, end: now, prevStart, prevEnd };
  }
  const days = PERIODS[p] || 30;
  const start = new Date(now.getTime() - days * 864e5), prevStart = new Date(start.getTime() - days * 864e5);
  return { key: String(days), label: `Last ${days} days`, start, end: now, prevStart, prevEnd: start, days };
}
const inRange = (iso, a, b) => iso >= a.toISOString() && iso < b.toISOString();
const dayIn = (day, a, b) => day >= a.toISOString().slice(0, 10) && day <= b.toISOString().slice(0, 10);

function attention() {
  const q = (sql, ...a) => d().prepare(sql).pluck().get(...a);
  const cutoff = new Date(Date.now() - config.enquiryFollowUpDays * 864e5).toISOString();
  const lowRows = d().prepare(`SELECT v.product_code, p.name, v.details, v.quantity FROM variants v JOIN products p ON p.id=v.product_id
    WHERE v.status IN ${ACTIVE} AND v.quantity <= ? ORDER BY v.quantity, p.name`).all(config.lowStockThreshold);
  const noPhoto = d().prepare(`SELECT name FROM products p WHERE status='published' AND (photo IS NULL OR photo='')
    AND NOT EXISTS (SELECT 1 FROM variants v WHERE v.product_id=p.id AND v.photo IS NOT NULL AND v.photo<>'') ORDER BY name`).pluck().all();
  const warnings = d().prepare(`SELECT * FROM offline_sales WHERE stock_short>0 AND short_checked_at IS NULL AND undone_at IS NULL ORDER BY id DESC`).all()
    .map((s) => ({ reference: s.reference, product_code: s.product_code, description: s.description, sold: s.quantity, in_stock: s.stock_before, short: s.stock_short, sold_on: s.sold_on }));
  const a = {
    enquiries_new: q(`SELECT COUNT(*) FROM enquiries WHERE status='New'`),
    enquiries_waiting: q(`SELECT COUNT(*) FROM enquiries WHERE status='New' AND created_at < ?`, cutoff),
    follow_up_days: config.enquiryFollowUpDays,
    bulk_new: q(`SELECT COUNT(*) FROM bulk_enquiries WHERE status='New'`),
    custom_new: q(`SELECT COUNT(*) FROM custom_orders WHERE status='New'`),
    feedback_pending: q(`SELECT COUNT(*) FROM feedback WHERE status='pending'`),
    out_of_stock: lowRows.filter((v) => v.quantity === 0).length,
    low_stock: lowRows.filter((v) => v.quantity > 0).length,
    low_threshold: config.lowStockThreshold,
    stock_warnings: warnings,
    no_photo: noPhoto,
  };
  // the badge: things someone has to act on
  a.total = a.enquiries_new + a.bulk_new + a.custom_new + a.feedback_pending + a.out_of_stock + a.low_stock + warnings.length;
  return a;
}

function dashboard(periodKey, now = new Date()) {
  const P = periodOf(periodKey, now);
  const enq = d().prepare(`SELECT * FROM enquiries`).all();
  const lines = d().prepare(`SELECT enquiry_id, product_code, quantity FROM enquiry_lines`).all();
  const linesBy = new Map(); for (const l of lines) { if (!linesBy.has(l.enquiry_id)) linesBy.set(l.enquiry_id, []); linesBy.get(l.enquiry_id).push(l); }
  const sales = d().prepare(`SELECT * FROM offline_sales WHERE undone_at IS NULL`).all();
  const variants = d().prepare(`SELECT v.id, v.product_code, v.details, v.name AS vname, v.quantity, v.status, p.slug, p.name, p.category, p.status AS pstatus
    FROM variants v JOIN products p ON p.id=v.product_id WHERE v.status!='deleted'`).all();
  const vByCode = new Map(variants.map((v) => [v.product_code, v]));

  const cur = enq.filter((e) => inRange(e.created_at, P.start, P.end)), prev = enq.filter((e) => inRange(e.created_at, P.prevStart, P.prevEnd));
  const pieces = (list) => list.reduce((s, e) => s + (linesBy.get(e.id) || []).reduce((t, l) => t + l.quantity, 0), 0);
  const curSales = sales.filter((s) => dayIn(s.sold_on, P.start, P.end)), prevSales = sales.filter((s) => dayIn(s.sold_on, P.prevStart, P.prevEnd));
  const soldPieces = (list) => list.reduce((s, x) => s + x.quantity, 0);

  // reply time: from the enquiry arriving to its first status change away from New
  const firstChange = new Map();
  for (const r of d().prepare(`SELECT entity_ref, at, changes FROM change_log WHERE entity='enquiry' AND action='status' ORDER BY id`).all()) {
    if (firstChange.has(r.entity_ref)) continue;
    try { const c = JSON.parse(r.changes || '{}'); if (c.status && c.status[0] === 'New') firstChange.set(r.entity_ref, r.at); } catch { /* ignore */ }
  }
  const hours = cur.filter((e) => firstChange.has(e.reference)).map((e) => (Date.parse(firstChange.get(e.reference)) - Date.parse(e.created_at)) / 36e5).sort((a, b) => a - b);
  const median = hours.length ? (hours.length % 2 ? hours[(hours.length - 1) / 2] : (hours[hours.length / 2 - 1] + hours[hours.length / 2]) / 2) : null;
  const statuses = {}; for (const e of cur) statuses[e.status] = (statuses[e.status] || 0) + 1;

  // buckets for the chart: days (7), weeks (30, 90) or months (year)
  const buckets = [];
  if (P.key === 'year') {
    for (let m = 0; m <= now.getUTCMonth(); m++) {
      const a = new Date(Date.UTC(now.getUTCFullYear(), m, 1)), b = new Date(Date.UTC(now.getUTCFullYear(), m + 1, 1));
      buckets.push({ label: a.toLocaleString('en-IN', { month: 'short', timeZone: 'UTC' }), a, b });
    }
  } else {
    const step = P.days === 7 ? 1 : 7, n = Math.ceil(P.days / step);
    for (let k = n - 1; k >= 0; k--) {
      const b = new Date(now.getTime() - k * step * 864e5), a = new Date(Math.max(b.getTime() - step * 864e5, P.start.getTime()));
      const lab = step === 1 ? a.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', timeZone: 'UTC' })
        : `${a.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })}`;
      buckets.push({ label: lab, a, b });
    }
  }
  const series = buckets.map(({ label, a, b }, k) => {
    const aDay = a.toISOString().slice(0, 10), bDay = b.toISOString().slice(0, 10), last = k === buckets.length - 1;
    const inB = (s) => s.sold_on >= aDay && (last ? s.sold_on <= bDay : s.sold_on < bDay);   // sales have a day, not a time
    const e = cur.filter((x) => inRange(x.created_at, a, last ? new Date(b.getTime() + 1) : b));
    return { label, enquiries: e.length, enquiry_pieces: pieces(e), sold_pieces: soldPieces(curSales.filter(inB)) };
  });

  // demand per variant and per product in the period
  const demandV = new Map();
  const add = (codeV, k, n) => { const x = demandV.get(codeV) || { asked: 0, sold: 0 }; x[k] += n; demandV.set(codeV, x); };
  for (const e of cur) for (const l of linesBy.get(e.id) || []) add(l.product_code, 'asked', l.quantity);
  for (const s of curSales) add(s.product_code, 'sold', s.quantity);
  const byProduct = new Map();
  for (const [c, x] of demandV) {
    const v = vByCode.get(c); if (!v) continue;
    const p = byProduct.get(v.slug) || { slug: v.slug, name: v.name, category: v.category, asked: 0, sold: 0 };
    p.asked += x.asked; p.sold += x.sold; byProduct.set(v.slug, p);
  }
  const top = [...byProduct.values()].map((p) => ({ ...p, total: p.asked + p.sold })).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)).slice(0, 10);
  const cats = {}; for (const p of byProduct.values()) { cats[p.category] = cats[p.category] || { category: p.category, asked: 0, sold: 0 }; cats[p.category].asked += p.asked; cats[p.category].sold += p.sold; }
  const published = [...new Map(variants.filter((v) => v.pstatus === 'published' && v.status === 'published').map((v) => [v.slug, v.name])).entries()];
  const notAsked = published.filter(([slug]) => !byProduct.has(slug)).map(([, name]) => name).sort();

  // inventory
  const active = variants.filter((v) => ['draft', 'published'].includes(v.status));
  const byCat = {};
  for (const v of active) { byCat[v.category] = byCat[v.category] || { category: v.category, pieces: 0, variants: 0, out: 0 }; byCat[v.category].pieces += v.quantity; byCat[v.category].variants++; if (!v.quantity) byCat[v.category].out++; }
  const restock = active.map((v) => { const x = demandV.get(v.product_code) || { asked: 0, sold: 0 };
    return { product_code: v.product_code, name: v.name, details: v.details || v.vname, stock: v.quantity, demand: x.asked + x.sold }; })
    .filter((r) => r.stock === 0 || r.stock <= config.lowStockThreshold || (r.demand > 0 && r.demand >= r.stock))
    .sort((a, b) => ((b.stock === 0 && b.demand > 0) - (a.stock === 0 && a.demand > 0)) || (b.demand - b.stock) - (a.demand - a.stock) || a.stock - b.stock || a.name.localeCompare(b.name))
    .slice(0, 20);

  const count = (table) => { const o = {}; for (const r of d().prepare(`SELECT status, COUNT(*) n FROM ${table} GROUP BY status`).all()) o[r.status] = r.n; return o; };
  const places = {}; for (const s of curSales) { const k = s.place || 'Place not given'; places[k] = (places[k] || 0) + s.quantity; }

  return {
    period: { key: P.key, label: P.label, from: P.start.toISOString().slice(0, 10), to: P.end.toISOString().slice(0, 10) },
    attention: attention(),
    enquiries: { count: cur.length, pieces: pieces(cur), prev_count: prev.length, prev_pieces: pieces(prev),
      whatsapp: cur.filter((e) => e.channel === 'whatsapp').length, email: cur.filter((e) => e.channel === 'email').length,
      with_account: cur.filter((e) => e.user_id).length, without_account: cur.filter((e) => !e.user_id).length,
      statuses, replied: hours.length, median_reply_hours: median === null ? null : Math.round(median * 10) / 10 },
    offline: { pieces: soldPieces(curSales), prev_pieces: soldPieces(prevSales), lines: curSales.length,
      places: Object.entries(places).map(([place, n]) => ({ place, pieces: n })).sort((a, b) => b.pieces - a.pieces) },
    series,
    popular: { top, categories: Object.values(cats).map((c) => ({ ...c, total: c.asked + c.sold })).sort((a, b) => b.total - a.total), not_asked: notAsked },
    inventory: { pieces: active.reduce((s, v) => s + v.quantity, 0), variants: active.length, out_of_stock: active.filter((v) => !v.quantity).length,
      low: active.filter((v) => v.quantity > 0 && v.quantity <= config.lowStockThreshold).length, low_threshold: config.lowStockThreshold,
      categories: Object.values(byCat).sort((a, b) => b.pieces - a.pieces), restock },
    requests: { bulk: count('bulk_enquiries'), custom: count('custom_orders') },
  };
}

async function reportBook(dash, owner) {
  const wb = new ExcelJS.Workbook(); wb.creator = 'Aarohi website';
  const P = dash.period, E = dash.enquiries, O = dash.offline, I = dash.inventory;
  const s = wb.addWorksheet('Summary'); s.getColumn(1).width = 46; s.getColumn(2).width = 18; s.getColumn(3).width = 18;
  [[`Aarohi — ${P.label} (${P.from} to ${P.to})`], [], ['', 'This period', 'Previous period'],
    ['Enquiries', E.count, E.prev_count], ['Pieces asked for in enquiries', E.pieces, E.prev_pieces], ['Pieces sold offline', O.pieces, O.prev_pieces],
    ['Places / events with offline sales', O.places.length], ['Enquiries on WhatsApp', E.whatsapp], ['Enquiries by e-mail', E.email],
    ['Enquiries without an account', E.without_account], ['Median reply time (hours)', E.median_reply_hours ?? '—'],
    ...Object.entries(E.statuses).map(([k, n]) => [`Enquiries now "${k}"`, n]), [],
    ['Pieces in stock now', I.pieces], ['Variants out of stock', I.out_of_stock], [`Variants with ${I.low_threshold} or fewer`, I.low]]
    .forEach((r) => s.addRow(r));
  s.getRow(1).font = { bold: true, size: 13 }; s.getRow(3).font = { bold: true };
  addSheet(wb, 'Top products', [['Product', 'name', 26], ['Category', 'category', 20], ['Pieces asked for', 'asked', 16], ['Pieces sold offline', 'sold', 18], ['Total', 'total', 10]], dash.popular.top);
  const from = P.from, to = P.to + 'T99';
  const enq = d().prepare(`SELECT e.*, l.description, l.quantity FROM enquiries e JOIN enquiry_lines l ON l.enquiry_id=e.id WHERE e.created_at >= ? AND e.created_at <= ? ORDER BY e.id DESC, l.id`).all(from, to);
  addSheet(wb, 'Enquiries', [['Reference', 'reference', 12], ['Date', 'date', 12], ['Status', 'status', 12], ['Via', 'channel', 10], ['Account', 'acc', 9], ['Piece', 'description', 44], ['Qty', 'quantity', 6]],
    enq.map((e) => ({ reference: e.reference, date: e.created_at.slice(0, 10), status: e.status, channel: e.channel, acc: e.user_id ? 'yes' : 'no', description: e.description, quantity: e.quantity })));
  const sales = d().prepare(`SELECT * FROM offline_sales WHERE sold_on >= ? AND sold_on <= ? ORDER BY sold_on DESC, id DESC`).all(from, P.to);
  const sw = addSheet(wb, 'Offline sales', [['Reference', 'reference', 13], ['Date', 'sold_on', 12], ['Place', 'place', 26], ['Product ID', 'product_code', 12], ['Piece', 'description', 40],
    ['Qty', 'quantity', 6], ['Price each', 'price_each', 11], ['Line total', 'line', 11], ...(owner ? [['Buyer', 'buyer_name', 20], ['Buyer phone', 'buyer_phone', 15]] : []), ['Note', 'note', 30], ['Undone', 'undone', 8]],
    sales.map((x) => ({ ...x, line: x.price_each === null ? null : x.price_each * x.quantity, undone: x.undone_at ? 'yes' : '' })));
  sw.getColumn('price_each').numFmt = '"₹"#,##0'; sw.getColumn('line').numFmt = '"₹"#,##0';
  const stock = d().prepare(`SELECT v.product_code, p.name, p.category, v.details, v.quantity FROM variants v JOIN products p ON p.id=v.product_id WHERE v.status IN ${ACTIVE} ORDER BY p.category, p.name, v.product_code`).all();
  addSheet(wb, 'Stock', [['Product ID', 'product_code', 12], ['Product', 'name', 24], ['Category', 'category', 18], ['Variant', 'details', 36], ['In stock', 'quantity', 10]], stock);
  addSheet(wb, 'Restock', [['Product ID', 'product_code', 12], ['Product', 'name', 24], ['Variant', 'details', 36], ['In stock', 'stock', 10], ['Demand this period', 'demand', 18]], I.restock);
  return wb;
}

module.exports = function salesAdmin() {
  const r = express.Router();
  const owner = (req) => isOwner(req.user);
  const sendBook = async (res, wb, name) => {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.send(Buffer.from(await wb.xlsx.writeBuffer()));
  };

  r.get('/attention', (req, res) => res.json(attention()));
  r.get('/dashboard', (req, res) => res.json(dashboard(String(req.query.period || '30'))));
  r.get('/dashboard/report', async (req, res, next) => {
    try {
      const dash = dashboard(String(req.query.period || '30'));
      audit.log(req.user, 'export', 'dashboard', 'download', { period: [null, dash.period.key] });
      await sendBook(res, await reportBook(dash, owner(req)), `Aarohi-report-${dash.period.from}-to-${dash.period.to}.xlsx`);
    } catch (e) { next(e); }
  });

  r.get('/sales', (req, res) => {
    const from = /^\d{4}-\d{2}-\d{2}$/.test(req.query.from || '') ? req.query.from : '0000';
    const to = /^\d{4}-\d{2}-\d{2}$/.test(req.query.to || '') ? req.query.to : '9999';
    const rows = d().prepare(`SELECT * FROM offline_sales WHERE sold_on >= ? AND sold_on <= ? ORDER BY sold_on DESC, id DESC LIMIT 1000`).all(from, to);
    const places = d().prepare(`SELECT place FROM offline_sales WHERE place IS NOT NULL AND place<>'' GROUP BY place ORDER BY MAX(id) DESC LIMIT 50`).pluck().all();
    res.json({ sales: rows.map((s) => saleOut(s, owner(req))), places, owner: owner(req) });
  });
  r.post('/sales', (req, res, next) => {
    const p = saleIn.safeParse(req.body || {});
    if (!p.success) return validationError(res, p.error.issues);
    const b = p.data;
    const phone = b.buyer_phone ? normaliseMobile(b.buyer_phone) : '';
    if (b.buyer_phone && !phone) return res.status(400).json({ error: 'VALIDATION', message: 'Enter a valid phone number or leave it empty.', fields: [{ field: 'buyer_phone', message: 'Enter a valid phone number or leave it empty.' }] });
    try {
      const out = recordSales(req.user, b.lines.map((l) => ({ ...l, sold_on: b.sold_on, place: b.place, buyer_name: b.buyer_name, buyer_phone: phone, note: b.note })));
      res.status(201).json(out);
    } catch (e) { if (e.status) return res.status(e.status).json({ error: 'VALIDATION', message: e.message }); next(e); }
  });
  r.post('/sales/:ref/undo', (req, res) => {
    const s = d().prepare(`SELECT * FROM offline_sales WHERE reference=?`).get(req.params.ref);
    if (!s) return res.status(404).json({ error: 'NOT_FOUND', message: 'Sale not found.' });
    if (s.undone_at) return res.status(409).json({ error: 'ALREADY_UNDONE', message: 'This sale was already undone.' });
    let after = null;
    d().transaction(() => {
      const v = d().prepare(`SELECT id, quantity FROM variants WHERE product_code=?`).get(s.product_code);
      if (v) { after = v.quantity + s.stock_taken; d().prepare(`UPDATE variants SET quantity=?, updated_at=?, updated_by=? WHERE id=?`).run(after, db.now(), req.user.email, v.id);
        audit.log(req.user, 'variant', s.product_code, 'offline_sale_undone', { quantity: [v.quantity, after] }); }
      d().prepare(`UPDATE offline_sales SET undone_at=?, undone_by=? WHERE id=?`).run(db.now(), req.user.email, s.id);
      audit.log(req.user, 'sale', s.reference, 'undo', { quantity: [s.quantity, null] });
    })();
    res.json({ ok: true, stock_after: after });
  });
  r.post('/sales/:ref/checked', (req, res) => {
    const s = d().prepare(`SELECT * FROM offline_sales WHERE reference=?`).get(req.params.ref);
    if (!s) return res.status(404).json({ error: 'NOT_FOUND', message: 'Sale not found.' });
    d().prepare(`UPDATE offline_sales SET short_checked_at=?, short_checked_by=? WHERE id=?`).run(db.now(), req.user.email, s.id);
    audit.log(req.user, 'sale', s.reference, 'stock_checked', null);
    res.json({ ok: true });
  });
  r.get('/sales/template', async (req, res, next) => { try { await sendBook(res, await templateBook(), 'Aarohi-offline-sales-template.xlsx'); } catch (e) { next(e); } });
  r.post('/sales/import', async (req, res, next) => {
    try {
      const p = z.object({ data: z.string().min(10), apply: z.boolean().default(false) }).safeParse(req.body || {});
      if (!p.success) return res.status(400).json({ error: 'VALIDATION', message: 'Choose the .xlsx file to upload.' });
      const plan = await planImport(p.data.data.replace(/^data:[^,]*,/, ''));
      if (!p.data.apply) return res.json({ ...plan, applied: false });
      if (plan.problems.length) return res.status(400).json({ error: 'VALIDATION', message: `Fix the ${plan.problems.length === 1 ? 'row' : `${plan.problems.length} rows`} with problems, then upload again. Nothing was saved.`, problems: plan.problems });
      const out = recordSales(req.user, plan.rows);
      audit.log(req.user, 'import', 'sales', 'apply', { rows: [null, plan.rows.length] });
      res.json({ ...out, applied: true, count: plan.rows.length });
    } catch (e) { if (e.status) return res.status(e.status).json({ error: 'VALIDATION', message: e.message }); next(e); }
  });
  return r;
};
module.exports.dashboard = dashboard;
module.exports.attention = attention;
