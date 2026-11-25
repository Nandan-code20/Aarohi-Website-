// Offline sales, the admin dashboard, the "needs attention" count and the Excel files (owner, 25 Nov 2026).
const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const { createApp, seed, createAdmin, client } = require('./helpers');
const db = require('../src/db');
const config = require('../src/config');

let app, owner, editor;
const stock = (c) => db.get().prepare('SELECT quantity FROM variants WHERE product_code=?').pluck().get(c);
const setStock = (c, n) => db.get().prepare('UPDATE variants SET quantity=? WHERE product_code=?').run(n, c);
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString();
const xlsxBase64 = async (rows) => {
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('Sales');
  ws.addRow(['Product ID', 'Quantity', 'Date (YYYY-MM-DD)', 'Place', 'Price each (₹)', 'Buyer name', 'Buyer phone', 'Note']);
  rows.forEach((r) => ws.addRow(r));
  return Buffer.from(await wb.xlsx.writeBuffer()).toString('base64');
};

test.before(async () => {
  app = createApp({ limitScale: 100 });
  await seed({ quiet: true });
  await createAdmin('owner@dsf.example', 'Owner2026x', { temporary: false });
  owner = await client(app).init();
  await owner.post('/api/auth/login', { email: 'owner@dsf.example', password: 'Owner2026x' });
  await createAdmin('editor@dsf.example', 'Editor2026x', { temporary: false });
  db.get().prepare(`UPDATE users SET staff_role='editor' WHERE email='editor@dsf.example'`).run();
  editor = await client(app).init();
  await editor.post('/api/auth/login', { email: 'editor@dsf.example', password: 'Editor2026x' });
});

test('recording an offline sale lowers stock at once; several pieces in one go; logged', async () => {
  setStock('AAR-001', 10); setStock('AAR-013', 5);
  const r = await owner.post('/api/admin/sales', { sold_on: today(), place: 'Diwali mela, Malleswaram', buyer_name: 'Lakshmi', buyer_phone: '98450 12345',
    note: 'gift wrap', lines: [{ product_code: 'aar-001', quantity: 2, price_each: 380 }, { product_code: 'AAR-013', quantity: 1 }] });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.sales.length, 2); assert.deepEqual(r.body.warnings, []);
  assert.equal(stock('AAR-001'), 8); assert.equal(stock('AAR-013'), 4);
  const list = (await owner.get('/api/admin/sales')).body;
  const s = list.sales.find((x) => x.product_code === 'AAR-001');
  assert.equal(s.place, 'Diwali mela, Malleswaram'); assert.equal(s.price_each, 380); assert.equal(s.buyer_phone, '+919845012345');
  assert.ok(list.places.includes('Diwali mela, Malleswaram'), 'places offered for next time');
  const log = (await owner.get('/api/admin/change-log?entity=variant&ref=AAR-001')).body.entries[0];
  assert.equal(log.action, 'offline_sale');
});

test('a sale above the stock is saved, stock goes to 0, and it is flagged until "Checked"', async () => {
  setStock('AAR-002', 3);
  const r = await owner.post('/api/admin/sales', { sold_on: today(), lines: [{ product_code: 'AAR-002', quantity: 5 }] });
  assert.equal(r.status, 201);
  assert.equal(stock('AAR-002'), 0);
  assert.deepEqual(r.body.warnings.map((w) => [w.product_code, w.sold, w.in_stock, w.short]), [['AAR-002', 5, 3, 2]]);
  let a = (await owner.get('/api/admin/attention')).body;
  assert.ok(a.stock_warnings.some((w) => w.reference === r.body.sales[0].reference));
  const before = a.total;
  assert.equal((await owner.post(`/api/admin/sales/${r.body.sales[0].reference}/checked`, {})).status, 200);
  a = (await owner.get('/api/admin/attention')).body;
  assert.ok(!a.stock_warnings.some((w) => w.reference === r.body.sales[0].reference)); assert.equal(a.total, before - 1);
  // undo gives back only what was taken from the count (3), not the 5 sold
  assert.equal((await owner.post(`/api/admin/sales/${r.body.sales[0].reference}/undo`, {})).body.stock_after, 3);
});

test('undo puts the stock back once; the sale stays listed as undone', async () => {
  setStock('AAR-003', 4);
  const r = await owner.post('/api/admin/sales', { sold_on: today(), lines: [{ product_code: 'AAR-003', quantity: 3 }] });
  const ref = r.body.sales[0].reference;
  assert.equal(stock('AAR-003'), 1);
  assert.equal((await owner.post(`/api/admin/sales/${ref}/undo`, {})).status, 200);
  assert.equal(stock('AAR-003'), 4);
  assert.equal((await owner.post(`/api/admin/sales/${ref}/undo`, {})).status, 409);
  assert.equal(stock('AAR-003'), 4);
  assert.equal((await owner.get('/api/admin/sales')).body.sales.find((x) => x.reference === ref).undone, true);
});

test('bad sales are refused with field messages; nothing changes', async () => {
  setStock('AAR-001', 8);
  const bad = async (body, field) => { const r = await owner.post('/api/admin/sales', body); assert.equal(r.status, 400, JSON.stringify(r.body)); if (field) assert.ok(r.body.fields.some((f) => f.field.startsWith(field)), JSON.stringify(r.body.fields)); };
  const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  await bad({ sold_on: tomorrow, lines: [{ product_code: 'AAR-001', quantity: 1 }] }, 'sold_on');
  await bad({ sold_on: today(), lines: [] }, 'lines');
  await bad({ sold_on: today(), lines: [{ product_code: 'AAR-001', quantity: 0 }] }, 'lines.0.quantity');
  await bad({ sold_on: today(), buyer_phone: '12', lines: [{ product_code: 'AAR-001', quantity: 1 }] }, 'buyer_phone');
  await bad({ sold_on: today(), lines: [{ product_code: 'AAR-999', quantity: 1 }] });
  assert.equal(stock('AAR-001'), 8);
  assert.equal((await (await client(app).init()).post('/api/admin/sales', { sold_on: today(), lines: [{ product_code: 'AAR-001', quantity: 1 }] })).status, 401);
});

test('editors record and see sales but not buyers\' names or phone numbers', async () => {
  setStock('AAR-001', 8);
  const r = await editor.post('/api/admin/sales', { sold_on: today(), buyer_name: 'Ravi', lines: [{ product_code: 'AAR-001', quantity: 1 }] });
  assert.equal(r.status, 201);
  const mine = (await editor.get('/api/admin/sales')).body.sales.find((x) => x.reference === r.body.sales[0].reference);
  assert.equal(mine.buyer_name, undefined); assert.equal(mine.has_buyer, true);
  assert.equal((await owner.get('/api/admin/sales')).body.sales.find((x) => x.reference === r.body.sales[0].reference).buyer_name, 'Ravi');
  assert.equal((await editor.get('/api/admin/dashboard')).status, 200, 'editors see the dashboard');
});

test('Excel: template, preview with problems (nothing saved), then a clean upload saves and lowers stock', async () => {
  const t = await owner.getBinary('/api/admin/sales/template');
  assert.equal(t.status, 200);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(t.body);
  assert.ok(wb.getWorksheet('Sales') && wb.getWorksheet('Pieces') && wb.getWorksheet('Read me'));
  setStock('AAR-001', 8); setStock('AAR-013', 4);
  let data = await xlsxBase64([['AAR-001', 2, today(), 'Office', 400, '', '', ''], ['AAR-999', 1, today()], ['AAR-013', 0, today()], ['AAR-013', 1, '2099-01-01']]);
  let r = await owner.post('/api/admin/sales/import', { data });
  assert.equal(r.status, 200); assert.equal(r.body.rows.length, 1); assert.equal(r.body.problems.length, 3, JSON.stringify(r.body.problems));
  r = await owner.post('/api/admin/sales/import', { data, apply: true });
  assert.equal(r.status, 400); assert.equal(stock('AAR-001'), 8, 'nothing saved while there are problems');
  const day = today().split('-').reverse().join('/');   // 25/11/2026 is understood too
  data = await xlsxBase64([['AAR-001', 2, today(), 'Office', 400], ['AAR-013', 6, day, 'Office']]);
  r = await owner.post('/api/admin/sales/import', { data });
  assert.deepEqual(r.body.problems, []); assert.equal(r.body.rows[1].short, 2, 'preview warns: 6 sold, 4 in stock');
  r = await owner.post('/api/admin/sales/import', { data, apply: true });
  assert.equal(r.status, 200); assert.equal(r.body.count, 2); assert.equal(r.body.warnings.length, 1);
  assert.equal(stock('AAR-001'), 6); assert.equal(stock('AAR-013'), 0);
});

test('dashboard: enquiries and pieces vs the previous period, offline pieces, top products, restock, periods', async () => {
  const anon = await client(app).init();
  const send = (code, q) => anon.post('/api/enquiries/guest', { channel: 'whatsapp', items: [{ product_code: code, quantity: q, choices: {} }], name: 'Test Person', mobile: '9845099999', consent: true });
  const a = (await send('AAR-013', 3)).body.reference;
  const b = (await send('AAR-013', 2)).body.reference;
  const old = (await send('AAR-001', 1)).body.reference;
  db.get().prepare('UPDATE enquiries SET created_at=? WHERE reference=?').run(daysAgo(40), old);   // in the previous 30 days
  // reply: one enquiry answered 5 hours after it came in
  db.get().prepare('UPDATE enquiries SET created_at=? WHERE reference=?').run(daysAgo(1), a);
  await owner.patch(`/api/admin/enquiries/${a}`, { status: 'Contacted' });
  db.get().prepare(`UPDATE change_log SET at=? WHERE entity='enquiry' AND entity_ref=? AND action='status'`).run(new Date(Date.parse(daysAgo(1)) + 5 * 36e5).toISOString(), a);

  const dsh = (await owner.get('/api/admin/dashboard?period=30')).body;
  assert.equal(dsh.period.key, '30');
  assert.ok(dsh.enquiries.count >= 2 && dsh.enquiries.pieces >= 5, JSON.stringify(dsh.enquiries));
  assert.ok(dsh.enquiries.prev_count >= 1);
  assert.equal(dsh.enquiries.median_reply_hours, 5);
  assert.ok(dsh.enquiries.statuses.Contacted >= 1 && dsh.enquiries.without_account >= 2);
  assert.ok(dsh.offline.pieces >= 6, 'offline pieces in the period'); assert.ok(dsh.offline.places.some((p) => p.place === 'Office'));
  assert.equal(dsh.series.length, 5, '30 days in weeks');
  assert.equal(dsh.series.reduce((s, x) => s + x.enquiries, 0), dsh.enquiries.count, 'chart adds up');
  assert.equal(dsh.series.reduce((s, x) => s + x.sold_pieces, 0), dsh.offline.pieces, 'chart adds up (offline)');
  const tote = dsh.popular.top.find((p) => p.slug === 'tote-bag');   // AAR-013 is a Tote Bag variant
  assert.ok(tote && tote.asked >= 5 && tote.sold >= 6, JSON.stringify(dsh.popular.top));
  assert.equal(dsh.popular.top[0].slug, 'tote-bag', 'most asked-for and sold comes first');
  assert.ok(dsh.popular.not_asked.length > 0);
  assert.ok(dsh.inventory.restock.some((r) => r.product_code === 'AAR-013' && r.stock === 0 && r.demand > 0));
  assert.ok(dsh.inventory.categories.length >= 3 && dsh.inventory.pieces > 0);
  assert.ok(!JSON.stringify(dsh).includes('"price'), 'no money on the dashboard');
  assert.equal((await owner.get('/api/admin/dashboard?period=7')).body.series.length, 7);
  assert.equal((await owner.get('/api/admin/dashboard?period=year')).body.series.length, new Date().getUTCMonth() + 1);
  assert.equal((await anon.get('/api/admin/dashboard')).status, 401);
});

test('attention count: new enquiries, requests, feedback, low and out-of-stock pieces, stock warnings', async () => {
  const a = (await owner.get('/api/admin/attention')).body;
  assert.equal(a.total, a.enquiries_new + a.bulk_new + a.custom_new + a.feedback_pending + a.out_of_stock + a.low_stock + a.stock_warnings.length);
  assert.ok(a.enquiries_new >= 1 && a.out_of_stock >= 1);
  assert.equal(a.follow_up_days, config.enquiryFollowUpDays);
});

test('Excel report: summary, top products, enquiries, offline sales with prices; buyers only for owners', async () => {
  const r = await owner.getBinary('/api/admin/dashboard/report?period=30');
  assert.equal(r.status, 200);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(r.body);
  for (const n of ['Summary', 'Top products', 'Enquiries', 'Offline sales', 'Stock', 'Restock']) assert.ok(wb.getWorksheet(n), n);
  const head = (w) => w.getWorksheet('Offline sales').getRow(1).values.join('|');
  assert.match(head(wb), /Price each/); assert.match(head(wb), /Buyer/);
  const e = await editor.getBinary('/api/admin/dashboard/report?period=30');
  const wb2 = new ExcelJS.Workbook(); await wb2.xlsx.load(e.body);
  assert.doesNotMatch(head(wb2), /Buyer/);
});
