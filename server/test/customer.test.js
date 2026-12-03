const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp, seed, createAdmin, client, mailer, sms } = require('./helpers');

let app, cust;
const tokenFrom = (text) => /token=([A-Za-z0-9_-]+)/.exec(text)[1];
test.before(async () => {
  app = createApp({ limitScale: 100 });
  await seed({ quiet: true });
  cust = await client(app).init();
  await cust.post('/api/auth/register', { full_name: 'Asha Rao', email: 'asha@example.com', mobile: '9845012345', password: 'secret123', consent: true });
});

test('guests cannot use the wishlist or send enquiries', async () => {
  const anon = await client(app).init();
  assert.equal((await anon.get('/api/wishlist')).status, 401);
  assert.equal((await anon.post('/api/wishlist', { product_code: 'AAR-020', quantity: 1 })).status, 401);
  assert.equal((await anon.post('/api/enquiries', { channel: 'whatsapp', source: 'wishlist' })).status, 401);
});

test('photos: products and design-specific variants have them; some show "coming soon"', async () => {
  const anon = await client(app).init();
  const ps = (await anon.get('/api/products')).body.products;
  assert.equal(ps.find((p) => p.slug === 'tote-bag').photo, '/uploads/p10.webp');
  assert.equal(ps.find((p) => p.slug === 'thorana').photo, null);
  const img = await anon.get('/uploads/p10.webp');
  assert.equal(img.status, 200); assert.match(img.headers['content-type'], /webp/);
});

test('wishlist keeps option choices and quantities; laptop size is required', async () => {
  let r = await cust.post('/api/wishlist', { product_code: 'AAR-020', quantity: 2 });
  assert.equal(r.status, 201);
  r = await cust.post('/api/wishlist', { product_code: 'AAR-032', quantity: 1 });
  assert.equal(r.status, 400); assert.equal(r.body.error, 'CHOICE_REQUIRED');
  r = await cust.post('/api/wishlist', { product_code: 'AAR-032', quantity: 1, choices: { size: '15"' } });
  assert.equal(r.status, 201);
  r = await cust.post('/api/wishlist', { product_code: 'AAR-005', quantity: 1 });
  r = await cust.post('/api/wishlist', { product_code: 'AAR-005', quantity: 2 });
  const items = r.body.items;
  assert.equal(items.length, 3);
  assert.equal(items[0].description, 'Tote Bag – Big · Zari edition');
  assert.equal(items[1].description, 'Laptop Sleeve – Standard · Hand painted · Size 15"');
  assert.equal(items[2].quantity, 3, 'adding again increases quantity');
  r = await cust.patch(`/api/wishlist/${items[2].id}`, { quantity: 3 });
  assert.equal(r.body.items[2].line_total, 660);
});

test('enquiry needs a confirmed mobile number', async () => {
  const r = await cust.post('/api/enquiries', { channel: 'whatsapp', source: 'wishlist' });
  assert.equal(r.status, 403); assert.equal(r.body.error, 'VERIFY_REQUIRED');
});

test('enquiry message lists qty × ₹unit = ₹line and an estimated total, and is saved', async () => {
  await cust.post('/api/auth/verify-email', { token: tokenFrom(mailer.outbox.at(-1).text) });
  await cust.post('/api/auth/mobile/send-otp');
  await cust.post('/api/auth/mobile/verify', { code: /(\d{6})/.exec(sms.outbox.at(-1).text)[1] });
  const r = await cust.post('/api/enquiries', { channel: 'whatsapp', source: 'wishlist' });
  assert.equal(r.status, 201);
  assert.equal(r.body.estimated_total, 800 + 800 + 660);
  const t = r.body.text;
  assert.match(t, /^Hello Aarohi, I would like to enquire about:/);
  assert.match(t, /1\. Tote Bag – Big · Zari edition\n {3}Product ID: AAR-020 · SKU: AAR-TOT-BG-ZR-020\n {3}2 × ₹400 = ₹800/);
  assert.match(t, /3\. Pencil Pouch – Patch work\n {3}Product ID: AAR-005 · SKU: AAR-PCH-PN-PW-005\n {3}3 × ₹220 = ₹660/);
  // owner, 3 Dec 2026: every piece in the WhatsApp message carries its Product ID
  assert.equal((t.match(/Product ID: AAR-\d{3}/g) || []).length, (t.match(/^\d+\. /gm) || []).length);
  assert.match(t, /Estimated total: ₹2,260/);
  assert.match(t, /Reference: AR-[A-Z0-9]{6}/);
  assert.ok(r.body.whatsapp_url.startsWith('https://wa.me/917204783332?text=Hello%20Aarohi'));
  assert.ok(r.body.email_url.startsWith('mailto:aarohi@dsfindia.org?subject=Aarohi%20enquiry%20AR-'));
  const mine = await cust.get('/api/enquiries');
  assert.equal(mine.body.enquiries[0].lines.length, 3);
  assert.equal(mine.body.enquiries[0].status, 'New');
});

test('single-item enquiry from the product page; admin manages status', async () => {
  let r = await cust.post('/api/enquiries', { channel: 'email', items: [{ product_code: 'AAR-049', quantity: 1 }] });
  assert.equal(r.status, 201);
  assert.match(r.body.text, /1\. Thorana – Traditional edition\n {3}Product ID: AAR-049 · SKU: AAR-TRN-TRD-049\n {3}1 × ₹450 = ₹450/);
  await createAdmin('admin123@gmail.com', 'Aarohi2026x', { temporary: false });
  const admin = await client(app).init();
  await admin.post('/api/auth/login', { email: 'admin123@gmail.com', password: 'Aarohi2026x' });
  const list = await admin.get('/api/admin/enquiries');
  assert.equal(list.body.enquiries.length, 2);
  let s = await admin.patch(`/api/admin/enquiries/${r.body.reference}`, { status: 'Shipped' });
  assert.equal(s.status, 400);
  s = await admin.patch(`/api/admin/enquiries/${r.body.reference}`, { status: 'Contacted' });
  assert.equal(s.status, 200);
  assert.equal((await cust.get('/api/enquiries')).body.enquiries[0].status, 'Contacted');
  assert.equal((await cust.get('/api/admin/enquiries')).status, 403);
});

test('archived items become unavailable in the wishlist and are left out of enquiries', async () => {
  const admin = await client(app).init();
  await admin.post('/api/auth/login', { email: 'admin123@gmail.com', password: 'Aarohi2026x' });
  await admin.post('/api/admin/variants/AAR-005/archive');
  const w = await cust.get('/api/wishlist');
  assert.equal(w.body.items.find((i) => i.variant.product_code === 'AAR-005').available, false);
  const r = await cust.post('/api/enquiries', { channel: 'whatsapp', source: 'wishlist' });
  assert.equal(r.body.estimated_total, 1600);
});

test('bulk request: no account needed, validated, acknowledged, visible to admin', async () => {
  const anon = await client(app).init();
  let r = await anon.post('/api/bulk-enquiries', { contact_name: 'Priya', email: 'p@corp.example', mobile: '9811122233', products: 'Laptop sleeves', quantity: 0, consent: true });
  assert.equal(r.status, 400);
  r = await anon.post('/api/bulk-enquiries', { contact_name: 'Priya', email: 'p@corp.example', mobile: '9811122233', products: 'Laptop sleeves', quantity: 120 });
  assert.equal(r.status, 400, 'consent required');
  const before = mailer.outbox.length;
  r = await anon.post('/api/bulk-enquiries', { organisation: 'Acme India', contact_name: 'Priya', email: 'p@corp.example', mobile: '9811122233', products: 'Laptop sleeves with logo', quantity: 120, budget: '₹800 each', consent: true });
  assert.equal(r.status, 201); assert.match(r.body.reference, /^AB-[A-Z0-9]{6}$/);
  assert.equal(mailer.outbox.length, before + 2, 'receipt + team alert');
  r = await anon.post('/api/bulk-enquiries', { contact_name: 'Bot', email: 'b@x.co', mobile: '9811122233', products: 'x', quantity: 1, consent: true, website: 'spam' });
  assert.equal(r.status, 201); assert.equal(r.body.reference, 'AB-OK');
  const admin = await client(app).init();
  await admin.post('/api/auth/login', { email: 'admin123@gmail.com', password: 'Aarohi2026x' });
  const list = await admin.get('/api/admin/bulk-enquiries');
  assert.equal(list.body.requests.length, 1);
  assert.equal((await admin.patch(`/api/admin/bulk-enquiries/${list.body.requests[0].reference}`, { status: 'Quoted' })).status, 200);
  assert.equal((await anon.get('/api/admin/bulk-enquiries')).status, 401);
});

test('delete my account removes personal details and logs out', async () => {
  const c = await client(app).init();
  await c.post('/api/auth/register', { full_name: 'Temp User', email: 'temp@example.com', mobile: '9822233344', password: 'secret123', consent: true });
  assert.equal((await c.post('/api/auth/delete-account', { password: 'wrong123' })).status, 400);
  assert.equal((await c.post('/api/auth/delete-account', { password: 'secret123' })).status, 200);
  assert.equal((await c.get('/api/auth/me')).body.user, null);
  const again = await client(app).init();
  assert.equal((await again.post('/api/auth/login', { email: 'temp@example.com', password: 'secret123' })).status, 401);
  r = await again.post('/api/auth/register', { full_name: 'Temp User', email: 'temp@example.com', mobile: '9822233344', password: 'secret123', consent: true });
  assert.equal(r.status, 201, 'e-mail and mobile are free again');
});
let r;

test('feedback: customer sends, hidden until approved, admin approves or adds; shown per product', async () => {
  const anon = await client(app).init();
  assert.equal((await anon.post('/api/feedback', { rating: 5, text: 'Lovely bags!', display_name: 'X', consent_publish: true })).status, 401);
  const c = await client(app).init();
  await c.post('/api/auth/register', { full_name: 'Meera Shah', email: 'meera@example.com', mobile: '9844455566', password: 'secret123', consent: true });
  let r = await c.post('/api/feedback', { rating: 5, text: 'short', display_name: 'Meera S.', consent_publish: true });
  assert.equal(r.status, 400);
  r = await c.post('/api/feedback', { rating: 5, text: 'Beautiful tote, the painting is even nicer in person.', display_name: 'Meera S.', city: 'Bengaluru', product_slug: 'tote-bag' });
  assert.equal(r.status, 400, 'consent needed');
  r = await c.post('/api/feedback', { rating: 5, text: 'Beautiful tote, the painting is even nicer in person.', display_name: 'Meera S.', city: 'Bengaluru', product_slug: 'tote-bag', consent_publish: true });
  assert.equal(r.status, 201);
  assert.equal((await anon.get('/api/feedback')).body.count, 0, 'not public before approval');
  const admin = await client(app).init();
  await admin.post('/api/auth/login', { email: 'admin123@gmail.com', password: 'Aarohi2026x' });
  const list = await admin.get('/api/admin/feedback');
  const f = list.body.feedback.find((x) => x.display_name === 'Meera S.');
  assert.equal(f.status, 'pending');
  assert.equal((await admin.patch(`/api/admin/feedback/${f.id}`, { status: 'approved' })).status, 200);
  r = await admin.post('/api/admin/feedback', { rating: 4, text: 'Ordered 40 diaries for our team, delivered on time.', display_name: 'Ravi K.', source: 'whatsapp', product_slug: 'diaries' });
  assert.equal(r.status, 400, 'permission needed');
  r = await admin.post('/api/admin/feedback', { rating: 4, text: 'Ordered 40 diaries for our team, delivered on time.', display_name: 'Ravi K.', source: 'whatsapp', product_slug: 'diaries', permission: true });
  assert.equal(r.status, 201);
  const pubAll = (await anon.get('/api/feedback')).body;
  assert.equal(pubAll.count, 2); assert.equal(pubAll.average, 4.5);
  assert.equal(JSON.stringify(pubAll).includes('meera@example.com'), false, 'no e-mails in public feedback');
  const tote = (await anon.get('/api/feedback?product=tote-bag')).body;
  assert.equal(tote.count, 1); assert.equal(tote.feedback[0].product_name, 'Tote Bag');
  assert.equal((await admin.patch(`/api/admin/feedback/${f.id}`, { status: 'hidden' })).status, 200);
  assert.equal((await anon.get('/api/feedback?product=tote-bag')).body.count, 0);
});

test('front-page slideshow: featured products in order, changeable by admin', async () => {
  const anon = await client(app).init();
  const feat = (await anon.get('/api/products')).body.products.filter((p) => p.featured).sort((a, b) => a.featured - b.featured).map((p) => p.slug);
  assert.deepEqual(feat.slice(0, 3), ['sling-bag', 'tote-bag', 'laptop-sleeve']);
  const admin = await client(app).init();
  await admin.post('/api/auth/login', { email: 'admin123@gmail.com', password: 'Aarohi2026x' });
  assert.equal((await admin.patch('/api/admin/products/diya', { featured: 9 })).status, 200);
  assert.ok((await anon.get('/api/products/diya')).body.product.featured === 9);
});
