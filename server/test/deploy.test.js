// Things the VPS set-up relies on: health check, cache headers, database backup, clean stop on SIGTERM.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const Database = require('better-sqlite3');
const { createApp, seed, client, request } = require('./helpers');
const config = require('../src/config');
const { backup } = require('../scripts/backup');

let app;
test.before(async () => { app = createApp({ limitScale: 100 }); await seed({ quiet: true }); });

test('health check proves the database answers and is never cached', async () => {
  const r = await (await client(app).init()).get('/api/health');
  assert.equal(r.status, 200); assert.deepEqual(r.body, { ok: true });
  assert.equal(r.headers['cache-control'], 'no-store');
});

test('hashed website files are cached for a year, the page itself is not', { skip: !fs.existsSync(path.join(__dirname, '..', '..', 'client', 'dist', 'assets')) && 'client not built' }, async () => {
  const anon = await client(app).init();
  const js = fs.readdirSync(path.join(__dirname, '..', '..', 'client', 'dist', 'assets')).find((f) => /^index-.*\.js$/.test(f));
  const a = await anon.get(`/assets/${js}`);
  assert.equal(a.status, 200); assert.match(a.headers['cache-control'], /max-age=31536000, immutable/);
  const page = await anon.get('/about');
  assert.doesNotMatch(String(page.headers['cache-control'] || ''), /immutable/);
});

test('backup: consistent, checked, private copy; old copies pruned', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aarohi-bak-'));
  const old = path.join(dir, 'aarohi-20200101-0000.db');
  fs.writeFileSync(old, 'old'); fs.utimesSync(old, new Date('2020-01-02'), new Date('2020-01-02'));
  const keep = path.join(dir, 'notes.txt'); fs.writeFileSync(keep, 'not a backup');
  const r = await backup(dir, { keepDays: 14 });
  assert.match(path.basename(r.file), /^aarohi-\d{8}-\d{4}\.db$/);
  assert.equal(r.products, 25);
  assert.deepEqual(r.removed, ['aarohi-20200101-0000.db']);
  assert.ok(fs.existsSync(keep), 'other files are left alone');
  assert.equal(fs.statSync(r.file).mode & 0o777, 0o600, 'only the owner can read it');
  assert.deepEqual(fs.readdirSync(dir).filter((f) => /-(wal|shm)$/.test(f)), [], 'a single file, no -wal/-shm beside it');
  const copy = new Database(r.file, { readonly: true });
  assert.equal(copy.prepare('SELECT COUNT(*) FROM variants').pluck().get(), 54);
  copy.close();
});

test('server stops cleanly on SIGTERM (systemd stop / restart)', async () => {
  const env = { ...process.env, PORT: '0', HOST: '127.0.0.1', DB_FILE: config.dbFile, NODE_ENV: 'test' };
  const child = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'index.js')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { out += d; });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('server did not start: ' + out)), 8000);
    const iv = setInterval(() => { if (/Aarohi server on/.test(out)) { clearInterval(iv); clearTimeout(t); resolve(); } }, 50);
  });
  child.kill('SIGTERM');
  const code = await new Promise((resolve) => child.on('exit', resolve));
  assert.equal(code, 0, out);
  assert.match(out, /\[SIGTERM\] stopping…[\s\S]*Stopped\./);
});

test('speed: responses are compressed; the page carries the products and settings; home preloads the first slide', { skip: !fs.existsSync(path.join(__dirname, '..', '..', 'client', 'dist', 'index.html')) && 'client not built' }, async () => {
  const anon = await client(app).init();
  const api = await request(app).get('/api/products').set('Accept-Encoding', 'gzip');
  assert.equal(api.headers['content-encoding'], 'gzip');
  const home = await anon.get('/');
  const m = /<script id="aarohi-data" type="application\/json">([\s\S]*?)<\/script>/.exec(home.text);
  assert.ok(m, 'initial data in the page');
  const data = JSON.parse(m[1]);
  assert.equal(data.products.length, 25);
  assert.deepEqual(Object.keys(data.config).sort(), ['analyticsId', 'contact', 'instagram', 'showPrices']);
  assert.doesNotMatch(m[1], /<\//, 'no closing tag can break out of the script element');
  assert.match(home.text, /<link rel="preload" as="image" fetchpriority="high" href="[^"]+\.webp"/);
  const about = await anon.get('/about');
  assert.doesNotMatch(about.text, /rel="preload" as="image"/, 'only the home page preloads the slide');
});
