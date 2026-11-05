const test = require('node:test');
const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const { createApp, seed, createAdmin, client, mailer, request } = require('./helpers');

let app, owner;
test.before(async () => {
  app = createApp({ limitScale: 100 });
  await seed({ quiet: true });
  await createAdmin('owner@dsf.example', 'Owner2026x', { temporary: false });
  owner = await client(app).init();
  await owner.post('/api/auth/login', { email: 'owner@dsf.example', password: 'Owner2026x' });
});

test('owner adds an editor; editor can manage products but not people or the customer list', async () => {
  let r = await owner.post('/api/admin/staff', { full_name: 'Priya Editor', email: 'priya@dsf.example', role: 'editor' });
  assert.equal(r.status, 201);
  const mail = mailer.outbox.at(-1);
  assert.equal(mail.to, 'priya@dsf.example');
  const temp = /Temporary password: (\S+)/.exec(mail.text)[1];
  const ed = await client(app).init();
  r = await ed.post('/api/auth/login', { email: 'priya@dsf.example', password: temp });
  assert.equal(r.body.user.staff_role, 'editor'); assert.equal(r.body.user.must_change_password, true);
  await ed.post('/api/auth/change-password', { current_password: temp, new_password: 'Editor2026x' });
  assert.equal((await ed.get('/api/admin/products')).status, 200);
  assert.equal((await ed.patch('/api/admin/variants/AAR-044', { price: 36 })).status, 200);
  assert.equal((await ed.get('/api/admin/staff')).status, 403);
  assert.equal((await ed.get('/api/admin/customers')).status, 403);
  assert.equal((await ed.get('/api/admin/export/customers')).status, 403);
  // last owner cannot be switched off; the editor can be
  const staff = (await owner.get('/api/admin/staff')).body.staff;
  const me = staff.find((s) => s.email === 'owner@dsf.example');
  assert.equal((await owner.patch(`/api/admin/staff/${me.id}`, { disabled: true })).status, 400);
  const p = staff.find((s) => s.email === 'priya@dsf.example');
  assert.equal((await owner.patch(`/api/admin/staff/${p.id}`, { disabled: true })).status, 200);
  assert.equal((await ed.get('/api/admin/products')).status, 401, 'switched-off editor is logged out');
});

test('spreadsheet: download products, change price/stock/status, preview, apply, logged', async () => {
  const res = await owner.getBinary('/api/admin/export/products');
  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /spreadsheetml/);
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(res.body);
  const ws = wb.getWorksheet('Products');
  const header = ws.getRow(1).values.map(String);
  assert.ok(header.includes('Product ID') && header.includes('Price') && header.includes('Stock'));
  const col = (n) => header.indexOf(n);
  let changed = 0;
  ws.eachRow((row, n) => {
    const id = row.getCell(col('Product ID')).value;
    if (id === 'AAR-013') { row.getCell(col('Price')).value = 410; row.getCell(col('Stock')).value = 4; changed++; }
    if (id === 'AAR-014') { row.getCell(col('Status')).value = 'archived'; changed++; }
    if (id === 'AAR-015') { row.getCell(col('Price')).value = 'abc'; changed++; }
  });
  assert.equal(changed, 3);
  const data = (await wb.xlsx.writeBuffer()).toString('base64');
  let r = await owner.post('/api/admin/import/products', { data });
  assert.equal(r.status, 200); assert.equal(r.body.applied, false);
  assert.deepEqual(r.body.changes.map((c) => c.product_code).sort(), ['AAR-013', 'AAR-014']);
  assert.equal(r.body.problems.length, 1); assert.match(r.body.problems[0], /AAR-015.*whole number/);
  const before = (await owner.get('/api/admin/products')).body.products.flatMap((p) => p.variants).find((v) => v.product_code === 'AAR-013');
  assert.equal(before.price, 400, 'preview changes nothing');
  r = await owner.post('/api/admin/import/products', { data, apply: true });
  assert.equal(r.body.applied, true);
  const after = (await owner.get('/api/admin/products')).body.products.flatMap((p) => p.variants);
  assert.equal(after.find((v) => v.product_code === 'AAR-013').price, 410);
  assert.equal(after.find((v) => v.product_code === 'AAR-013').quantity, 4);
  assert.equal(after.find((v) => v.product_code === 'AAR-014').status, 'archived');
  const log = (await owner.get('/api/admin/change-log?entity=variant&ref=AAR-013')).body.entries[0];
  assert.equal(log.action, 'import'); assert.deepEqual(log.changes.price, [400, 410]);
  r = await owner.post('/api/admin/import/products', { data: Buffer.from('not a spreadsheet').toString('base64') });
  assert.equal(r.status, 400);
  for (const what of ['enquiries', 'bulk', 'customers']) assert.equal((await owner.get(`/api/admin/export/${what}`)).status, 200, what);
});

test('occasions: admin tags products; public list carries them', async () => {
  assert.equal((await owner.patch('/api/admin/products/diya', { occasions: ['Diwali', 'Diwali', 'Housewarming'] })).status, 200);
  const anon = await client(app).init();
  assert.deepEqual((await anon.get('/api/products/diya')).body.product.occasions, ['Diwali', 'Housewarming']);
});

test('fabric and colour: admin sets them per variant (tidied), public product lists those of published variants only', async () => {
  const tote = (await owner.get('/api/admin/products')).body.products.find((p) => p.slug === 'tote-bag');
  const [a, b] = tote.variants.filter((v) => v.status === 'published');
  let r = await owner.patch(`/api/admin/variants/${a.product_code}`, { fabric: ' cotton , Zari; COTTON ', colours: 'red, gold' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.variant.fabrics, ['Cotton', 'Zari']);
  assert.deepEqual(r.body.variant.colours, ['Red', 'Gold']);
  await owner.patch(`/api/admin/variants/${b.product_code}`, { fabric: 'Canvas', colours: 'Red' });
  const log = (await owner.get(`/api/admin/change-log?entity=variant&ref=${a.product_code}`)).body.entries[0];
  assert.deepEqual(log.changes.fabric, [null, 'Cotton, Zari']);
  const anon = await client(app).init();
  let pub = (await anon.get('/api/products/tote-bag')).body.product;
  assert.deepEqual(pub.fabrics, ['Cotton', 'Zari', 'Canvas']);
  assert.deepEqual(pub.colours, ['Red', 'Gold']);
  assert.ok(pub.variants.find((v) => v.product_code === a.product_code).fabrics.includes('Zari'));
  // an unpublished variant's fabric is not offered as a filter
  await owner.post(`/api/admin/variants/${b.product_code}/unpublish`);
  pub = (await anon.get('/api/products/tote-bag')).body.product;
  assert.deepEqual(pub.fabrics, ['Cotton', 'Zari']);
  await owner.post(`/api/admin/variants/${b.product_code}/publish`);
  // clearing
  r = await owner.patch(`/api/admin/variants/${b.product_code}`, { fabric: '', colours: null });
  assert.deepEqual([r.body.variant.fabrics, r.body.variant.colours], [[], []]);
  // products without any are listed with empty arrays
  const all = (await anon.get('/api/products')).body.products;
  assert.ok(all.every((p) => Array.isArray(p.fabrics) && Array.isArray(p.colours)));
  assert.deepEqual(all.find((p) => p.slug === 'diya').fabrics, []);
});

test('spreadsheet: Fabric and Colour columns download and upload', async () => {
  const res = await owner.getBinary('/api/admin/export/products');
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(res.body);
  const ws = wb.getWorksheet('Products');
  const header = ws.getRow(1).values.map(String);
  assert.ok(header.includes('Fabric') && header.includes('Colour'));
  const col = (n) => header.indexOf(n);
  ws.eachRow((row) => {
    if (row.getCell(col('Product ID')).value === 'AAR-001') { row.getCell(col('Fabric')).value = 'cotton, jute'; row.getCell(col('Colour')).value = 'Multicolour'; }
  });
  const data = (await wb.xlsx.writeBuffer()).toString('base64');
  let r = await owner.post('/api/admin/import/products', { data });
  const c = r.body.changes.find((x) => x.product_code === 'AAR-001');
  assert.deepEqual(c.changes.fabric, [null, 'Cotton, Jute']);
  assert.deepEqual(c.changes.colours, [null, 'Multicolour']);
  r = await owner.post('/api/admin/import/products', { data, apply: true });
  const v = (await owner.get('/api/admin/products')).body.products.flatMap((p) => p.variants).find((x) => x.product_code === 'AAR-001');
  assert.deepEqual(v.fabrics, ['Cotton', 'Jute']);
  // uploading the same file again changes nothing
  r = await owner.post('/api/admin/import/products', { data });
  assert.equal(r.body.changes.find((x) => x.product_code === 'AAR-001'), undefined);
});

test('uploaded photos get smaller copies for phones', async () => {
  const sharp = require('sharp');
  const png = await sharp({ create: { width: 2000, height: 1500, channels: 3, background: '#1e3a8a' } }).png().toBuffer();
  const r = await owner.post('/api/admin/products/card-holder/photo', { data: 'data:image/png;base64,' + png.toString('base64') });
  assert.equal(r.status, 200);
  const anon = await client(app).init();
  const p = (await anon.get('/api/products/card-holder')).body.product;
  assert.match(p.photo_srcset, /-480\.webp 480w, .*-960\.webp 960w, .*\.webp 1600w/);
  const small = await anon.getBinary(p.photo_srcset.split(' ')[0]);
  assert.equal(small.status, 200);
  assert.equal((await sharp(small.body).metadata()).width, 480);
});

test('analytics off by default: no measurement ID, no Google hosts in the CSP', async () => {
  const anon = await client(app).init();
  assert.equal((await anon.get('/api/config')).body.analyticsId, null);
  const csp = (await anon.get('/')).headers['content-security-policy'];
  assert.doesNotMatch(csp, /google-analytics|googletagmanager/);
  assert.match(csp, /script-src 'self'(;|$)/);
});

test('Instagram off by default: no handle, no posts', async () => {
  const anon = await client(app).init();
  assert.deepEqual((await anon.get('/api/instagram')).body, { handle: null, profile_url: null, posts: [] });
  assert.equal((await anon.get('/api/config')).body.instagram, null);
});

test('sitemap lists the pages and published products', async () => {
  const r = await request(app).get('/sitemap.xml');
  assert.equal(r.status, 200); assert.match(r.headers['content-type'], /xml/);
  assert.match(r.text, /<loc>http:\/\/localhost:3000\/product\/tote-bag<\/loc>/);
  assert.match(r.text, /<loc>http:\/\/localhost:3000\/corporate-orders<\/loc>/);
});
