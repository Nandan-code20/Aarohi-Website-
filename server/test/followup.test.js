// Admin → Enquiries follow-up (17 Nov 2026, recommendation 22): team notes, and "waiting for a reply"
// (still New after ENQUIRY_FOLLOW_UP_DAYS days).
const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp, seed, createAdmin, client } = require('./helpers');
const db = require('../src/db');
const config = require('../src/config');

let app, admin;
const send = (anon, name, mobile) => anon.post('/api/enquiries/guest', { channel: 'whatsapp', items: [{ product_code: 'AAR-013', quantity: 1, choices: {} }], name, mobile, consent: true });
const row = async (ref) => (await admin.get('/api/admin/enquiries')).body.enquiries.find((e) => e.reference === ref);

test.before(async () => {
  app = createApp({ limitScale: 100 });
  await seed({ quiet: true });
  await createAdmin('owner@dsf.example', 'Owner2026x', { temporary: false });
  admin = await client(app).init();
  await admin.post('/api/auth/login', { email: 'owner@dsf.example', password: 'Owner2026x' });
});

test('team notes: saved, trimmed, cleared; change log says they changed but not what they say', async () => {
  const anon = await client(app).init();
  const ref = (await send(anon, 'Notes Person', '9845033333')).body.reference;
  let r = await admin.patch(`/api/admin/enquiries/${ref}`, { notes: '  Called on Monday, wants red zari  ' });
  assert.equal(r.status, 200); assert.equal(r.body.notes, 'Called on Monday, wants red zari'); assert.equal(r.body.status, 'New', 'status unchanged');
  assert.equal((await row(ref)).notes, 'Called on Monday, wants red zari');
  r = await admin.patch(`/api/admin/enquiries/${ref}`, { status: 'Contacted' });
  assert.equal((await row(ref)).notes, 'Called on Monday, wants red zari', 'a status change keeps the notes');
  r = await admin.patch(`/api/admin/enquiries/${ref}`, { notes: '   ' });
  assert.equal(r.body.notes, null);
  const log = (await admin.get('/api/admin/change-log?limit=50')).body.entries.filter((e) => e.entity_id === ref || e.ref === ref || JSON.stringify(e).includes(ref));
  assert.ok(log.some((e) => JSON.stringify(e).includes('notes')), 'notes change is logged');
  assert.ok(!JSON.stringify(log).includes('red zari'), 'the log does not copy the notes');
  // the customer never sees the notes
  const mine = await anon.get('/api/enquiries');
  assert.ok(!JSON.stringify(mine.body).includes('red zari'));
});

test('notes: too long, empty body and unknown status are refused; guests and customers cannot write', async () => {
  const anon = await client(app).init();
  const ref = (await send(anon, 'Check Person', '9845044444')).body.reference;
  let r = await admin.patch(`/api/admin/enquiries/${ref}`, { notes: 'x'.repeat(2001) });
  assert.equal(r.status, 400); assert.equal(r.body.fields[0].field, 'notes');
  assert.equal((await admin.patch(`/api/admin/enquiries/${ref}`, {})).status, 400);
  assert.equal((await admin.patch(`/api/admin/enquiries/${ref}`, { status: 'Shipped' })).status, 400);
  assert.equal((await admin.patch('/api/admin/enquiries/AR-NOSUCH', { notes: 'x' })).status, 404);
  assert.equal((await anon.patch(`/api/admin/enquiries/${ref}`, { notes: 'x' })).status, 401);
});

test(`waiting for a reply: New and older than ${config.enquiryFollowUpDays} days; counted; answered ones drop out`, async () => {
  const anon = await client(app).init();
  const old = (await send(anon, 'Old Person', '9845055555')).body.reference;
  const fresh = (await send(anon, 'Fresh Person', '9845066666')).body.reference;
  const longAgo = new Date(Date.now() - (config.enquiryFollowUpDays + 1) * 864e5).toISOString();
  db.get().prepare('UPDATE enquiries SET created_at=? WHERE reference=?').run(longAgo, old);
  let list = (await admin.get('/api/admin/enquiries')).body;
  assert.equal(list.follow_up_days, config.enquiryFollowUpDays);
  assert.equal(list.enquiries.find((e) => e.reference === old).waiting, true);
  assert.equal(list.enquiries.find((e) => e.reference === fresh).waiting, false);
  const before = list.waiting_count; assert.ok(before >= 1);
  await admin.patch(`/api/admin/enquiries/${old}`, { status: 'Contacted' });
  list = (await admin.get('/api/admin/enquiries')).body;
  assert.equal(list.enquiries.find((e) => e.reference === old).waiting, false, 'answered → not waiting');
  assert.equal(list.waiting_count, before - 1);
});
