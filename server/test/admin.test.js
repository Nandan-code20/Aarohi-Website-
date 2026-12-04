const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp, seed, createAdmin, client } = require('./helpers');

let app, admin;
test.before(async () => {
  app = createApp({ limitScale: 100 });
  await seed({ quiet: true });
  await createAdmin('admin123@gmail.com', 'admin@123');
  admin = await client(app).init();
});

test('seed refuses to run twice', async () => {
  await assert.rejects(seed({ quiet: true }), /already has products/);
});

test('temporary admin password must be changed before admin access', async () => {
  let r = await admin.post('/api/auth/login', { email: 'admin123@gmail.com', password: 'admin@123' });
  assert.equal(r.status, 200); assert.equal(r.body.user.must_change_password, true);
  r = await admin.get('/api/admin/products');
  assert.equal(r.status, 403); assert.equal(r.body.error, 'PASSWORD_CHANGE_REQUIRED');
  r = await admin.post('/api/auth/change-password', { current_password: 'admin@123', new_password: 'Aarohi2026x' });
  assert.equal(r.status, 200);
  r = await admin.get('/api/admin/products');
  assert.equal(r.status, 200);
});

test('seeded catalogue: 25 products, 54 variants, corrections applied, next ID AAR-055', async () => {
  const r = await admin.get('/api/admin/products');
  assert.equal(r.body.products.length, 25);
  const variants = r.body.products.flatMap((p) => p.variants);
  assert.equal(variants.length, 54);
  assert.equal(r.body.next_product_code, 'AAR-055');
  const tote = r.body.products.find((p) => p.slug === 'tote-bag');
  assert.deepEqual(tote.variants.filter((v) => v.options.design === 'Zari edition').map((v) => v.price), [400, 400]);
  assert.equal(variants.find((v) => v.product_code === 'AAR-039').sku, 'AAR-RNR-PW-038', 'existing SKUs unchanged');
  const json = JSON.stringify(r.body);
  for (const typo of ['Embridered', 'Dairies', 'Hand Painted-new', ' com ', 'torona']) assert.equal(json.includes(typo), false, typo);
});

test('public catalogue hides stock numbers', async () => {
  const anon = await client(app).init();
  const r = await anon.get('/api/products');
  assert.equal(r.body.products.length, 25);
  assert.equal(JSON.stringify(r.body).includes('"quantity"'), false);
  assert.equal(r.body.products[0].variants[0].stock_status, 'Available');
  const laptop = (await anon.get('/api/products/laptop-sleeve')).body.product;
  assert.deepEqual(laptop.extra_choices, [{ name: 'size', values: ['13"', '15"'] }]);
  assert.equal(laptop.price_from, 700);
});

test('new variant gets the next Product ID and an SKU from the pattern; numbers are never reused', async () => {
  let r = await admin.get('/api/admin/next-ids?product=tote-bag&design=ZR&modifiers=BG');
  assert.deepEqual(r.body, { next_product_code: 'AAR-055', sku_preview: 'AAR-TOT-BG-ZR-055' });
  r = await admin.post('/api/admin/products/tote-bag/variants', {
    details: 'Zari edition (test)', options: { size: 'Big', design: 'Zari edition' }, design_code: 'zr', modifier_codes: ['BG'],
    price: 420, quantity: 5, sku: 'HACK-1', product_code: 'AAR-999' });
  assert.equal(r.status, 201);
  assert.equal(r.body.variant.product_code, 'AAR-055');
  assert.equal(r.body.variant.sku, 'AAR-TOT-BG-ZR-055');
  assert.equal(r.body.variant.status, 'draft');
  const anon = await client(app).init();
  const pub = () => anon.get('/api/products/tote-bag').then((x) => x.body.product.variants.map((v) => v.product_code));
  assert.equal((await pub()).includes('AAR-055'), false, 'drafts are not public');
  assert.equal((await admin.post('/api/admin/variants/AAR-055/publish')).status, 200);
  assert.equal((await pub()).includes('AAR-055'), true);

  assert.equal((await admin.post('/api/admin/variants/AAR-055/delete')).status, 200);
  assert.equal((await pub()).includes('AAR-055'), false);
  assert.equal((await admin.post('/api/admin/variants/AAR-055/restore')).status, 409, 'deleted cannot be restored');
  const all = await admin.get('/api/admin/products?include_deleted=1');
  const kept = all.body.products.flatMap((p) => p.variants).find((v) => v.product_code === 'AAR-055');
  assert.equal(kept.status, 'deleted'); assert.ok(kept.deleted_at);

  r = await admin.post('/api/admin/products/tote-bag/variants', { details: 'Second', options: { size: 'Small', design: 'Quilt' }, design_code: 'QLT', modifier_codes: ['SM'], price: 500, quantity: 3 });
  assert.equal(r.body.variant.product_code, 'AAR-056', 'AAR-055 is not reused');
});

test('archive and restore; product-level archive hides the whole product', async () => {
  assert.equal((await admin.post('/api/admin/variants/AAR-001/archive')).status, 200);
  const anon = await client(app).init();
  assert.equal((await anon.get('/api/products/prosperity-purse')).status, 404);
  assert.equal((await admin.post('/api/admin/variants/AAR-001/restore')).status, 200);
  assert.equal((await admin.post('/api/admin/variants/AAR-001/publish')).status, 200);
  assert.equal((await anon.get('/api/products/prosperity-purse')).status, 200);
  assert.equal((await admin.post('/api/admin/products/diya/archive')).status, 200);
  assert.equal((await anon.get('/api/products/diya')).status, 404);
  assert.equal((await admin.post('/api/admin/products/diya/restore')).status, 200);
  assert.equal((await admin.post('/api/admin/products/diya/publish')).status, 200);
  assert.equal((await anon.get('/api/products/diya')).status, 200);
});

test('edits are logged with who changed what; SKU and ID cannot be edited', async () => {
  let r = await admin.patch('/api/admin/variants/AAR-044', { price: 40, sku: 'X', product_code: 'AAR-777' });
  assert.equal(r.status, 200);
  assert.equal(r.body.variant.price, 40); assert.equal(r.body.variant.sku, 'AAR-DYA-PT-043'); assert.equal(r.body.variant.product_code, 'AAR-044');
  r = await admin.get('/api/admin/change-log?entity=variant&ref=AAR-044');
  assert.equal(r.body.entries[0].user_email, 'admin123@gmail.com');
  assert.deepEqual(r.body.entries[0].changes.price, [35, 40]);
});

test('low stock report and customer-facing stock labels', async () => {
  await admin.patch('/api/admin/variants/AAR-012', { quantity: 2 });
  await admin.patch('/api/admin/variants/AAR-003', { quantity: 0 });
  const r = await admin.get('/api/admin/low-stock');
  assert.deepEqual(r.body.variants.map((v) => v.product_code).sort(), ['AAR-003', 'AAR-012', 'AAR-056'].sort());
  const anon = await client(app).init();
  assert.equal((await anon.get('/api/products/lunch-bag')).body.product.variants[0].stock_status, 'Available');
  assert.equal((await anon.get('/api/products/card-holder')).body.product.variants[0].stock_status, 'Made to order');
});

test('validation: unknown codes, bad prices, new product types need a code first', async () => {
  let r = await admin.post('/api/admin/products/tote-bag/variants', { details: 'x', design_code: 'ZZ', price: 1, quantity: 1 });
  assert.equal(r.status, 400); assert.equal(r.body.error, 'SKU_CODE');
  r = await admin.post('/api/admin/products/tote-bag/variants', { details: 'x', design_code: 'PT', price: -5, quantity: 1 });
  assert.equal(r.status, 400);
  r = await admin.post('/api/admin/products', { name: 'Bookmark', category: 'Stationery', sku_prefix: 'BKM' });
  assert.equal(r.status, 400); assert.equal(r.body.error, 'SKU_CODE');
  r = await admin.post('/api/admin/sku-codes', { kind: 'type', code: 'bkm', label: 'Bookmark' });
  assert.equal(r.status, 201);
  r = await admin.post('/api/admin/products', { name: 'Bookmark', category: 'Stationery', sku_prefix: 'BKM', option_axes: ['design'] });
  assert.equal(r.status, 201); assert.equal(r.body.product.slug, 'bookmark');
  r = await admin.post('/api/admin/products/bookmark/variants', { details: 'Hand painted', options: { design: 'Hand painted' }, design_code: 'PT', price: 50, quantity: 20, status: 'published' });
  assert.equal(r.status, 201); assert.equal(r.body.variant.sku, 'AAR-BKM-PT-057');
});

test('customer list never exposes password hashes', async () => {
  const r = await admin.get('/api/admin/customers');
  assert.equal(r.status, 200);
  assert.equal(JSON.stringify(r.body).includes('password'), false);
});

test('admin can upload, replace and remove photos; bad files are refused', async () => {
  const sharp = require('sharp');
  const png = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: '#c05a3b' } }).png().toBuffer();
  let r = await admin.post('/api/admin/variants/AAR-003/photo', { data: 'data:image/png;base64,' + png.toString('base64') });
  assert.equal(r.status, 200); assert.match(r.body.photo, /^\/uploads\/up-.*\.webp$/);
  const img = await admin.get(r.body.photo);
  assert.equal(img.status, 200);
  const meta = await sharp(img.body).metadata();
  assert.equal(meta.width, 1600, 'resized to 1600 px'); assert.equal(meta.height, 1600, 'a 2400 × 1200 photo becomes the 1600 × 1600 centre square'); assert.equal(meta.format, 'webp');
  const small = await sharp((await admin.get(r.body.photo.replace('.webp', '-480.webp'))).body).metadata();
  assert.equal(small.width, 480); assert.equal(small.height, 480, 'phone copies are square too');
  // a small photo is enlarged to the same size (owner: every product photo the same size)
  const tiny = await sharp({ create: { width: 300, height: 500, channels: 3, background: '#2f5d46' } }).png().toBuffer();
  r = await admin.post('/api/admin/variants/AAR-004/photo', { data: 'data:image/png;base64,' + tiny.toString('base64') });
  const m2 = await sharp((await admin.get(r.body.photo)).body).metadata();
  assert.deepEqual([m2.width, m2.height], [1600, 1600]);
  r = await admin.post('/api/products/x', {});
  r = await admin.post('/api/admin/products/thorana/photo', { data: 'data:image/png;base64,' + png.toString('base64') });
  assert.equal(r.status, 200);
  const anon = await client(app).init();
  assert.ok((await anon.get('/api/products/thorana')).body.product.photo.startsWith('/uploads/up-'));
  r = await admin.post('/api/admin/variants/AAR-003/photo', { data: 'data:image/png;base64,' + Buffer.from('not an image').toString('base64') });
  assert.equal(r.status, 400);
  r = await admin.post('/api/admin/variants/AAR-003/photo', { data: 'data:text/html;base64,PGgxPg==' });
  assert.equal(r.status, 400);
  r = await admin.post('/api/admin/variants/AAR-003/photo', { remove: true });
  assert.equal(r.body.photo, null);
  const log = await admin.get('/api/admin/change-log?entity=variant&ref=AAR-003');
  assert.equal(log.body.entries[0].action, 'photo_removed');
  const cust = await client(app).init();
  assert.equal((await cust.post('/api/admin/variants/AAR-003/photo', { remove: true })).status, 401);
});

test('single-piece photo (slideshow small picture): upload, shown publicly with smaller copies, main photo untouched, remove', async () => {
  const sharp = require('sharp');
  const png = await sharp({ create: { width: 1200, height: 1200, channels: 3, background: '#7a2b29' } }).png().toBuffer();
  const anon = await client(app).init();
  const before = (await anon.get('/api/products/tote-bag')).body.product;
  assert.equal(before.single_photo, null);
  // a real-sized photo (well over the 200 KB limit of ordinary requests) must be accepted
  const big = await sharp({ create: { width: 1600, height: 1600, channels: 3, noise: { type: 'gaussian', mean: 128, sigma: 60 } } }).jpeg({ quality: 95 }).toBuffer();
  assert.ok(big.length > 400 * 1024, `test photo is ${big.length} bytes`);
  let r = await admin.post('/api/admin/products/tote-bag/single-photo', { data: 'data:image/jpeg;base64,' + big.toString('base64') });
  assert.equal(r.status, 200, 'large single-piece photo accepted');
  r = await admin.post('/api/admin/products/tote-bag/single-photo', { data: 'data:image/png;base64,' + png.toString('base64') });
  assert.equal(r.status, 200); assert.match(r.body.single_photo, /^\/uploads\/up-.*\.webp$/);
  const after = (await anon.get('/api/products/tote-bag')).body.product;
  assert.equal(after.single_photo, r.body.single_photo);
  assert.match(after.single_photo_srcset, /-480\.webp 480w/);
  assert.equal(after.photo, before.photo, 'main photo unchanged');
  assert.ok((await anon.get('/api/products')).body.products.find((p) => p.slug === 'tote-bag').single_photo, 'in the listing the home page uses');
  const log = await admin.get('/api/admin/change-log?entity=product&ref=tote-bag');
  assert.equal(log.body.entries[0].action, 'single_photo');
  r = await admin.post('/api/admin/products/tote-bag/single-photo', { remove: true });
  assert.equal(r.body.single_photo, null);
  assert.equal((await admin.post('/api/admin/products/no-such/single-photo', { remove: true })).status, 404);
  assert.equal((await anon.post('/api/admin/products/tote-bag/single-photo', { remove: true })).status, 401);
});
