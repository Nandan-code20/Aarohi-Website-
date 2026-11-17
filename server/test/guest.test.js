// Enquiries WITHOUT an account (owner, 17 Nov 2026): name + phone, optional e-mail, consent.
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os'), fs = require('fs'), path = require('path');
const Database = require('better-sqlite3');
const { createApp, seed, createAdmin, client, mailer } = require('./helpers');
const config = require('../src/config');

let app, admin;
const item = (code = 'AAR-013', quantity = 2, choices = {}) => ({ product_code: code, quantity, choices });
const good = (extra = {}) => ({ channel: 'whatsapp', items: [item()], name: 'Kavya R', mobile: '98450 11111', consent: true, ...extra });

test.before(async () => {
  app = createApp({ limitScale: 100 });
  await seed({ quiet: true });
  await createAdmin('owner@dsf.example', 'Owner2026x', { temporary: false });
  admin = await client(app).init();
  await admin.post('/api/auth/login', { email: 'owner@dsf.example', password: 'Owner2026x' });
});

test('no account needed: saved with the reference, WhatsApp link to Aarohi with prices from the database', async () => {
  const anon = await client(app).init();
  const before = mailer.outbox.length;
  const r = await anon.post('/api/enquiries/guest', good({ items: [{ ...item(), unit_price: 1 }] }));   // a price from the browser is ignored
  assert.equal(r.status, 201); assert.match(r.body.reference, /^AR-[A-Z0-9]{6}$/);
  assert.equal(r.body.estimated_total, 800, '2 × ₹400 from the database');
  assert.match(r.body.whatsapp_url, new RegExp(`^https://wa.me/${config.contact.whatsapp}\\?text=`));
  const text = decodeURIComponent(r.body.whatsapp_url.split('text=')[1]);
  assert.match(text, /Name: Kavya R/); assert.match(text, /Mobile: \+919845011111/); assert.doesNotMatch(text, /Email:/);
  const mails = mailer.outbox.slice(before);
  assert.equal(mails.length, 1, 'no e-mail address → only the team alert');
  assert.equal(mails[0].to, config.notifyEmail); assert.match(mails[0].subject, /\(no account\)/);
  const row = (await admin.get('/api/admin/enquiries')).body.enquiries.find((e) => e.reference === r.body.reference);
  assert.equal(row.user_id, null); assert.equal(row.customer_mobile, '+919845011111'); assert.equal(row.customer_email, null);
  assert.equal(row.lines[0].unit_price, 400);
});

test('with an e-mail address the visitor gets a receipt; e-mail channel gives a mailto link', async () => {
  const anon = await client(app).init();
  const before = mailer.outbox.length;
  const r = await anon.post('/api/enquiries/guest', good({ channel: 'email', email: 'Kavya@Example.com', message: 'Gift wrap please' }));
  assert.equal(r.status, 201); assert.match(r.body.email_url, /^mailto:/);
  const mails = mailer.outbox.slice(before);
  assert.equal(mails.length, 2); assert.equal(mails[0].to, 'kavya@example.com'); assert.match(mails[0].text, /Note: Gift wrap please/);
});

test('validation: name, phone, consent, items, choices, unavailable pieces; spam trap', async () => {
  const anon = await client(app).init();
  let r = await anon.post('/api/enquiries/guest', good({ consent: false, name: '' }));
  assert.equal(r.status, 400); assert.deepEqual(r.body.fields.map((f) => f.field).sort(), ['consent', 'name']);
  r = await anon.post('/api/enquiries/guest', good({ mobile: '123' }));
  assert.equal(r.status, 400); assert.equal(r.body.fields[0].field, 'mobile');
  r = await anon.post('/api/enquiries/guest', good({ items: [] }));
  assert.equal(r.status, 400); assert.equal(r.body.error, 'EMPTY');
  const sleeve = (await anon.get('/api/products/laptop-sleeve')).body.product.variants[0].product_code;
  r = await anon.post('/api/enquiries/guest', good({ items: [item(sleeve, 1)] }));
  assert.equal(r.status, 400); assert.equal(r.body.error, 'CHOICE_REQUIRED', 'laptop size must be chosen');
  r = await anon.post('/api/enquiries/guest', good({ items: [item(sleeve, 1, { size: '15"' })] }));
  assert.equal(r.status, 201);
  await admin.post('/api/admin/variants/AAR-014/archive');
  r = await anon.post('/api/enquiries/guest', good({ items: [item('AAR-014')] }));
  assert.equal(r.status, 404);
  const count = (await admin.get('/api/admin/enquiries')).body.enquiries.length;
  r = await anon.post('/api/enquiries/guest', good({ website: 'http://spam' }));
  assert.equal(r.status, 201); assert.equal(r.body.reference, 'AR-OK');
  assert.equal((await admin.get('/api/admin/enquiries')).body.enquiries.length, count, 'bots are not saved');
});

test('account enquiries are unchanged (still need the confirmed mobile); export includes no-account enquiries', async () => {
  const c = await client(app).init();
  await c.post('/api/auth/register', { full_name: 'Has Account', email: 'acc@example.com', mobile: '9845022222', password: 'Account2026x', consent: true });
  const r = await c.post('/api/enquiries', { channel: 'whatsapp', items: [item()] });
  assert.equal(r.status, 403); assert.equal(r.body.error, 'VERIFY_REQUIRED');
  const viaGuest = await c.post('/api/enquiries/guest', good({ name: 'Has Account', mobile: '9845022222' }));
  assert.equal(viaGuest.status, 201, 'a logged-in visitor can use the no-account route too');
  const mine = (await c.get('/api/enquiries')).body.enquiries;
  assert.equal(mine.length, 1, 'and it is linked to their account');
  assert.equal((await admin.getBinary('/api/admin/export/enquiries')).status, 200);
});

test('migration: an old database (enquiries tied to accounts) is rebuilt once, keeping rows and lines', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aarohi-mig-'));
  const file = path.join(dir, 'old.db');
  const old = new Database(file);
  // today's schema, with the enquiries table as it was before 17 Nov 2026
  old.exec(fs.readFileSync(path.join(__dirname, '..', 'src', 'schema.sql'), 'utf8'));
  old.exec(`DROP TABLE enquiry_lines; DROP TABLE enquiries;
    INSERT INTO users (id, role, full_name, email, password_hash) VALUES (1, 'customer', 'A', 'a@b.c', 'x');
    CREATE TABLE enquiries (id INTEGER PRIMARY KEY AUTOINCREMENT, reference TEXT NOT NULL UNIQUE, user_id INTEGER NOT NULL REFERENCES users(id),
      channel TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'New', customer_name TEXT NOT NULL, customer_email TEXT NOT NULL, customer_mobile TEXT,
      message TEXT, estimated_total INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT 'x', updated_at TEXT NOT NULL DEFAULT 'x');
    CREATE TABLE enquiry_lines (id INTEGER PRIMARY KEY AUTOINCREMENT, enquiry_id INTEGER NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
      variant_id INTEGER, product_code TEXT NOT NULL, sku TEXT NOT NULL, description TEXT NOT NULL, quantity INTEGER NOT NULL, unit_price INTEGER NOT NULL, line_total INTEGER NOT NULL);
    INSERT INTO enquiries (reference,user_id,channel,customer_name,customer_email,estimated_total) VALUES ('AR-OLD001',1,'whatsapp','A','a@b.c',400);
    INSERT INTO enquiry_lines (enquiry_id,product_code,sku,description,quantity,unit_price,line_total) VALUES (1,'AAR-001','S','D',1,400,400);`);
  old.close();
  const { execFileSync } = require('child_process');
  const out = execFileSync(process.execPath, ['-e', `
    const db = require('./src/db'); const d = db.open(process.env.F);
    const col = d.prepare('PRAGMA table_info(enquiries)').all().find((c) => c.name === 'user_id');
    const n = d.prepare('SELECT COUNT(*) n FROM enquiries e JOIN enquiry_lines l ON l.enquiry_id=e.id').get().n;
    d.prepare("INSERT INTO enquiries (reference,channel,customer_name,estimated_total) VALUES ('AR-NEW001','whatsapp','Guest',100)").run();
    const notes = d.prepare('PRAGMA table_info(enquiries)').all().some((c) => c.name === 'notes');
    console.log(JSON.stringify({ notnull: col.notnull, linked: n, fk: d.pragma('foreign_key_check').length, notes }));`],
    { cwd: path.join(__dirname, '..'), env: { ...process.env, F: file, DB_FILE: file } }).toString().trim().split('\n').pop();
  assert.deepEqual(JSON.parse(out), { notnull: 0, linked: 1, fk: 0, notes: true });
});
