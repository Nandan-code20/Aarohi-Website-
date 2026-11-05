const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp, seed, createAdmin, client, mailer, sms } = require('./helpers');

let app;
test.before(async () => { app = createApp({ limitScale: 100 }); await seed({ quiet: true }); });

const good = { full_name: 'Asha Rao', email: 'asha@example.com', mobile: '98450 12345', password: 'secret123', date_of_birth: '1990-05-17', consent: true };
const tokenFrom = (text) => /token=([A-Za-z0-9_-]+)/.exec(text)[1];

test('registration validates input', async () => {
  const c = await client(app).init();
  let r = await c.post('/api/auth/register', { ...good, email: 'nope' });
  assert.equal(r.status, 400); assert.match(r.body.message, /e-mail/i);
  r = await c.post('/api/auth/register', { ...good, password: 'short', consent: true });
  assert.equal(r.status, 400);
  r = await c.post('/api/auth/register', { ...good, password: 'onlyletters', consent: true });
  assert.equal(r.status, 400); assert.match(r.body.message, /letter and a number/);
  r = await c.post('/api/auth/register', { ...good, mobile: '12345' });
  assert.equal(r.status, 400); assert.match(r.body.message, /mobile/i);
  r = await c.post('/api/auth/register', { ...good, date_of_birth: '2999-01-01' });
  assert.equal(r.status, 400);
});

test('CSRF token and origin are enforced', async () => {
  const c = await client(app).init();
  let r = await c.post('/api/auth/login', { email: 'a@b.co', password: 'x' }, { noCsrf: true });
  assert.equal(r.status, 403); assert.equal(r.body.error, 'CSRF');
  const { request } = require('./helpers');
  r = await request(app).post('/api/auth/login').send({ email: 'a@b.co', password: 'x' });   // no cookie, no header
  assert.equal(r.status, 403); assert.equal(r.body.error, 'CSRF');
  r = await request(app).post('/api/auth/login').set('Origin', 'https://evil.example').send({});
  assert.equal(r.status, 403); assert.equal(r.body.error, 'BAD_ORIGIN');
});

test('register → session cookie → verify e-mail → verify mobile OTP', async () => {
  const c = await client(app).init();
  const r = await c.post('/api/auth/register', good);
  assert.equal(r.status, 201);
  assert.equal(r.body.user.mobile, '+919845012345');
  assert.equal(r.body.user.email_verified, false);
  const sid = [].concat(r.headers['set-cookie']).find((s) => s.startsWith('aarohi_sid='));
  assert.match(sid, /HttpOnly/); assert.match(sid, /SameSite=Lax/);
  assert.equal(JSON.stringify(r.body).includes('password_hash'), false);

  const mail = mailer.outbox.at(-1);
  assert.equal(mail.to, 'asha@example.com');
  let v = await c.post('/api/auth/verify-email', { token: 'wrong-token-value' });
  assert.equal(v.status, 400);
  v = await c.post('/api/auth/verify-email', { token: tokenFrom(mail.text) });
  assert.equal(v.status, 200);
  v = await c.post('/api/auth/verify-email', { token: tokenFrom(mail.text) });
  assert.equal(v.status, 400, 'token is single-use');

  let o = await c.post('/api/auth/mobile/send-otp');
  assert.equal(o.status, 200);
  const code = /(\d{6})/.exec(sms.outbox.at(-1).text)[1];
  assert.equal(sms.outbox.at(-1).to, '+919845012345');
  o = await c.post('/api/auth/mobile/verify', { code: code === '000000' ? '111111' : '000000' });
  assert.equal(o.status, 400);
  o = await c.post('/api/auth/mobile/verify', { code });
  assert.equal(o.status, 200);
  const me = await c.get('/api/auth/me');
  assert.equal(me.body.user.email_verified, true);
  assert.equal(me.body.user.mobile_verified, true);
});

test('duplicate e-mail and mobile are refused', async () => {
  const c = await client(app).init();
  let r = await c.post('/api/auth/register', { ...good, mobile: '9845099999' });
  assert.equal(r.status, 409); assert.equal(r.body.error, 'EMAIL_TAKEN');
  r = await c.post('/api/auth/register', { ...good, email: 'other@example.com' });
  assert.equal(r.status, 409); assert.equal(r.body.error, 'MOBILE_TAKEN');
});

test('login, logout, lockout after 5 wrong passwords', async () => {
  const c = await client(app).init();
  let r = await c.post('/api/auth/login', { email: 'ASHA@example.com', password: 'secret123' });
  assert.equal(r.status, 200);
  r = await c.post('/api/auth/logout');
  assert.equal((await c.get('/api/auth/me')).body.user, null);
  for (let i = 0; i < 5; i++) { r = await c.post('/api/auth/login', { email: 'asha@example.com', password: 'wrong999' }); assert.equal(r.status, 401); }
  r = await c.post('/api/auth/login', { email: 'asha@example.com', password: 'secret123' });
  assert.equal(r.status, 429); assert.equal(r.body.error, 'LOCKED');
});

test('forgot / reset password replaces the password and ends old sessions', async () => {
  const c = await client(app).init();
  let r = await c.post('/api/auth/register', { ...good, email: 'ravi@example.com', mobile: '9900112233' });
  assert.equal(r.status, 201);
  const other = await client(app).init();
  r = await other.post('/api/auth/forgot-password', { email: 'nobody@example.com' });
  assert.equal(r.status, 200, 'same answer for unknown e-mails');
  const before = mailer.outbox.length;
  r = await other.post('/api/auth/forgot-password', { email: 'ravi@example.com' });
  assert.equal(r.status, 200); assert.equal(mailer.outbox.length, before + 1);
  r = await other.post('/api/auth/reset-password', { token: tokenFrom(mailer.outbox.at(-1).text), password: 'newpass456' });
  assert.equal(r.status, 200);
  assert.equal((await c.get('/api/auth/me')).body.user, null, 'old session ended');
  r = await other.post('/api/auth/login', { email: 'ravi@example.com', password: 'secret123' }); assert.equal(r.status, 401);
  r = await other.post('/api/auth/login', { email: 'ravi@example.com', password: 'newpass456' }); assert.equal(r.status, 200);
});

test('roles are enforced on the server', async () => {
  const anon = await client(app).init();
  assert.equal((await anon.get('/api/admin/products')).status, 401);
  const cust = await client(app).init();
  await cust.post('/api/auth/login', { email: 'ravi@example.com', password: 'newpass456' });
  assert.equal((await cust.get('/api/admin/products')).status, 403);
});

test('login is rate limited per IP', async () => {
  const strict = createApp({ limitScale: 1 });
  const c = await client(strict).init();
  let last;
  for (let i = 0; i < 31; i++) last = await c.post('/api/auth/login', { email: `ghost${i}@example.com`, password: 'whatever1' });
  assert.equal(last.status, 429); assert.equal(last.body.error, 'RATE_LIMIT');
});
