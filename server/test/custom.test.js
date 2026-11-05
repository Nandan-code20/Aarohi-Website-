// Custom orders: public form (no account), private reference picture, e-mails, admin list / status / picture / export.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { createApp, seed, createAdmin, client, mailer } = require('./helpers');
const config = require('../src/config');

let app, admin;
const future = () => new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
const good = (extra = {}) => ({ name: 'Meera K', mobile: '98450 12345', email: 'Meera@Example.com', product_type: 'Tote bag', size: '40 × 35 cm',
  colours_fabric: 'Indigo cotton with a zari border', quantity: 12, needed_by: future(), budget: '₹500 each', notes: 'Names of my team painted on each bag', consent: true, ...extra });

test.before(async () => {
  app = createApp({ limitScale: 100 });
  await seed({ quiet: true });
  await createAdmin('owner@dsf.example', 'Owner2026x', { temporary: false });
  admin = await client(app).init();
  await admin.post('/api/auth/login', { email: 'owner@dsf.example', password: 'Owner2026x' });
});

test('custom order: options list, validation, consent, past date, honeypot', async () => {
  const anon = await client(app).init();
  const opts = (await anon.get('/api/custom-orders/options')).body.product_types;
  assert.ok(opts.includes('Tote bag') && opts.includes('Something else'));
  let r = await anon.post('/api/custom-orders', good({ consent: false }));
  assert.equal(r.status, 400); assert.ok(r.body.fields.some((f) => f.field === 'consent'));
  r = await anon.post('/api/custom-orders', good({ product_type: 'Spaceship' }));
  assert.equal(r.status, 400); assert.ok(r.body.fields.some((f) => f.field === 'product_type'));
  r = await anon.post('/api/custom-orders', good({ quantity: 0, email: 'nope', name: '' }));
  assert.deepEqual(r.body.fields.map((f) => f.field).sort(), ['email', 'name', 'quantity']);
  r = await anon.post('/api/custom-orders', good({ mobile: '12345' }));
  assert.equal(r.status, 400); assert.equal(r.body.fields[0].field, 'mobile');
  r = await anon.post('/api/custom-orders', good({ needed_by: '2020-01-01' }));
  assert.equal(r.status, 400); assert.equal(r.body.fields[0].field, 'needed_by');
  r = await anon.post('/api/custom-orders', good({ website: 'http://spam' }));
  assert.equal(r.status, 201); assert.equal(r.body.reference, 'CO-OK');
  assert.equal((await admin.get('/api/admin/custom-orders')).body.orders.length, 0, 'bots and invalid forms are not saved');
});

test('custom order without a picture: saved, receipt + team alert, WhatsApp link', async () => {
  const anon = await client(app).init();
  const before = mailer.outbox.length;
  const r = await anon.post('/api/custom-orders', good({ needed_by: '', image: '' }));
  assert.equal(r.status, 201); assert.match(r.body.reference, /^CO-[A-Z0-9]{6}$/);
  assert.match(decodeURIComponent(r.body.whatsapp_url), /custom order request \(CO-.*Tote bag × 12/);
  const mails = mailer.outbox.slice(before);
  assert.equal(mails.length, 2);
  assert.equal(mails[0].to, 'meera@example.com'); assert.match(mails[0].text, /Indigo cotton/);
  assert.equal(mails[1].to, config.notifyEmail); assert.match(mails[1].subject, /Tote bag × 12/); assert.equal(mails[1].attachments, undefined);
  const row = (await admin.get('/api/admin/custom-orders')).body.orders.find((o) => o.reference === r.body.reference);
  assert.equal(row.mobile, '+919845012345'); assert.equal(row.status, 'New'); assert.equal(row.has_image, false);
});

test('reference picture: re-encoded without photo data, private, attached to the team e-mail, admin-only', async () => {
  const jpeg = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: '#b5502e' } })
    .withMetadata({ exif: { IFD0: { Copyright: 'secret-gps-owner' } } }).jpeg().toBuffer();
  assert.ok((await sharp(jpeg).metadata()).exif, 'test picture has EXIF');
  const anon = await client(app).init();
  const before = mailer.outbox.length;
  let r = await anon.post('/api/custom-orders', good({ image: `data:image/jpeg;base64,${jpeg.toString('base64')}` }));
  assert.equal(r.status, 201);
  const ref = r.body.reference;
  const team = mailer.outbox.slice(before).find((m) => m.to === config.notifyEmail);
  assert.equal(team.attachments.length, 1); assert.equal(team.attachments[0].filename, `${ref}.webp`);
  const files = fs.readdirSync(path.join(config.privateDir, 'custom-orders')).filter((f) => f.startsWith(ref));
  assert.equal(files.length, 1);
  const meta = await sharp(path.join(config.privateDir, 'custom-orders', files[0])).metadata();
  assert.equal(meta.format, 'webp'); assert.equal(meta.width, 1600); assert.equal(meta.exif, undefined);
  assert.ok(!fs.existsSync(path.join(config.uploadsDir, files[0])), 'not in the public uploads folder');
  assert.equal((await anon.get(`/uploads/${files[0]}`)).status, 404);
  assert.equal((await anon.get(`/api/admin/custom-orders/${ref}/image`)).status, 401);
  const img = await admin.getBinary(`/api/admin/custom-orders/${ref}/image`);
  assert.equal(img.status, 200); assert.equal(img.headers['content-type'], 'image/webp');
  assert.match(img.headers['cache-control'], /no-store/);
  assert.equal((await admin.get('/api/admin/custom-orders')).body.orders.find((o) => o.reference === ref).has_image, true);
  // bad pictures
  r = await anon.post('/api/custom-orders', good({ image: 'data:application/pdf;base64,JVBERi0=' }));
  assert.equal(r.status, 400); assert.equal(r.body.fields[0].field, 'image');
  r = await anon.post('/api/custom-orders', good({ image: `data:image/png;base64,${Buffer.from('not an image').toString('base64')}` }));
  assert.equal(r.status, 400); assert.match(r.body.message, /not a readable picture/);
  r = await anon.post('/api/custom-orders', good({ image: `data:image/jpeg;base64,${Buffer.alloc(5.5 * 1024 * 1024).toString('base64')}` }));
  assert.equal(r.status, 400); assert.match(r.body.message, /up to 5 MB/);
});

test('admin: status changes are validated and logged; export; guests and customers are refused', async () => {
  const ref = (await admin.get('/api/admin/custom-orders')).body.orders[0].reference;
  assert.equal((await admin.patch(`/api/admin/custom-orders/${ref}`, { status: 'Shipped to Mars' })).status, 400);
  assert.equal((await admin.patch('/api/admin/custom-orders/CO-NOPE00', { status: 'Quoted' })).status, 404);
  const r = await admin.patch(`/api/admin/custom-orders/${ref}`, { status: 'Quoted' });
  assert.equal(r.status, 200);
  const log = (await admin.get(`/api/admin/change-log?entity=custom_order&ref=${ref}`)).body.entries[0];
  assert.deepEqual(log.changes.status, ['New', 'Quoted']);
  const x = await admin.getBinary('/api/admin/export/custom');
  assert.equal(x.status, 200); assert.match(x.headers['content-type'], /spreadsheetml/);
  const anon = await client(app).init();
  assert.equal((await anon.get('/api/admin/custom-orders')).status, 401);
  assert.equal((await anon.get('/sitemap.xml')).text.includes('/custom-orders'), true);
});
