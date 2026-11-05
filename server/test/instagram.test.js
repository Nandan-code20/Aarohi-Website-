// Instagram feed against a fake Instagram API on this machine (the real one is never contacted).
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

// ---- fake graph.instagram.com ----
const fake = { mode: 'ok', count: 10, mediaCalls: 0, refreshCalls: 0, tokensSeen: [] };
let jpeg;
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/pic/')) { res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return res.end(jpeg); }
  if (u.pathname === '/refresh_access_token') {
    fake.refreshCalls++; res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ access_token: 'RENEWED-TOKEN', token_type: 'bearer', expires_in: 5184000 }));
  }
  if (u.pathname === '/me/media') {
    fake.mediaCalls++; fake.tokensSeen.push(u.searchParams.get('access_token'));
    if (fake.mode === 'hang') return;   // never answers: the app must give up (timeout)
    if (fake.mode === 'error') { res.writeHead(400, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: { message: 'Error validating access token' } })); }
    const base = `http://127.0.0.1:${server.address().port}`;
    const data = Array.from({ length: fake.count }, (_, i) => ({
      id: `17${fake.mode === 'newer' ? 900 + i : 100 + i}`, media_type: i === 1 ? 'VIDEO' : i === 2 ? 'CAROUSEL_ALBUM' : 'IMAGE',
      media_url: i === 1 ? `${base}/pic/video.mp4` : `${base}/pic/${i}.jpg`, thumbnail_url: i === 1 ? `${base}/pic/thumb.jpg` : undefined,
      permalink: i === 3 ? 'https://evil.example/p/x' : `https://www.instagram.com/p/POST${i}/`,
      caption: i === 0 ? '  New   Diwali   totes,\n hand-painted by our artisans. ' + 'x'.repeat(200) : i === 4 ? '' : `Post ${i}`, timestamp: '2026-11-01T10:00:00+0000',
    }));
    res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ data }));
  }
  res.writeHead(404); res.end();
});

let app, client, ig, config;
test.before(async () => {
  jpeg = await sharp({ create: { width: 1080, height: 1350, channels: 3, background: '#7A2B29' } }).jpeg().toBuffer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  process.env.INSTAGRAM_HANDLE = '@aarohi.test';
  process.env.INSTAGRAM_ACCESS_TOKEN = 'SETTINGS-TOKEN';
  process.env.INSTAGRAM_API_BASE = `http://127.0.0.1:${server.address().port}`;
  process.env.INSTAGRAM_TIMEOUT_MS = '800';
  const h = require('./helpers');
  client = h.client; app = h.createApp({ limitScale: 100 }); await h.seed({ quiet: true });
  ig = require('../src/lib/instagram'); config = require('../src/config');
});
test.after(() => server.close());

test('before the first fetch: handle and profile link, no posts; /api/config gives the handle', async () => {
  const anon = await client(app).init();
  const r = await anon.get('/api/instagram');
  assert.deepEqual(r.body, { handle: 'aarohi.test', profile_url: 'https://www.instagram.com/aarohi.test/', posts: [] });
  assert.match(r.headers['cache-control'], /max-age=600/);
  assert.equal((await anon.get('/api/config')).body.instagram, 'aarohi.test');
});

test('fetch: 8 posts at most, video uses its thumbnail, non-Instagram links dropped, pictures copied small', async () => {
  const r = await ig.refresh();
  assert.equal(r.ok, true, r.error);
  const anon = await client(app).init();
  const feed = (await anon.get('/api/instagram')).body;
  assert.equal(feed.posts.length, 8);
  assert.ok(!feed.posts.some((p) => p.permalink.includes('evil')), 'only instagram.com links');
  assert.equal(feed.posts[1].video, true);
  assert.match(feed.posts[0].alt, /^Instagram post: New Diwali totes, hand-painted by our artisans\./);
  assert.ok(feed.posts[0].caption.length <= 140 && feed.posts[0].caption.endsWith('…'));
  const noCaption = feed.posts.find((p) => p.id === '17104');
  assert.equal(noCaption.alt, 'Instagram post from Aarohi');
  const img = await anon.getBinary(feed.posts[0].image);   // served by us, not Instagram
  assert.equal(img.status, 200);
  const meta = await sharp(img.body).metadata();
  assert.deepEqual([meta.format, meta.width, meta.height], ['webp', 480, 480]);
  assert.equal(fs.readdirSync(path.join(config.uploadsDir, 'instagram')).length, 8);
});

test('a second fetch reuses saved pictures; posts that drop out have their pictures removed', async () => {
  const before = fs.statSync(path.join(config.uploadsDir, 'instagram', '17100.webp')).mtimeMs;
  fake.count = 5;
  await ig.refresh();
  assert.equal(fs.statSync(path.join(config.uploadsDir, 'instagram', '17100.webp')).mtimeMs, before, 'not downloaded again');
  assert.equal(fs.readdirSync(path.join(config.uploadsDir, 'instagram')).length, 4);   // 5 posts, one with a non-Instagram link
  fake.count = 10;
});

test('Instagram errors or hangs: the last good posts stay, the site keeps answering', async () => {
  await ig.refresh();
  const good = ig.publicFeed().posts.map((p) => p.id);
  fake.mode = 'error';
  let r = await ig.refresh();
  assert.equal(r.ok, false); assert.match(r.error, /400.*validating access token/);
  assert.deepEqual(ig.publicFeed().posts.map((p) => p.id), good);
  fake.mode = 'hang';
  const t = Date.now();
  r = await ig.refresh();
  assert.equal(r.ok, false); assert.ok(Date.now() - t < 3000, 'gave up after the timeout');
  assert.deepEqual(ig.publicFeed().posts.map((p) => p.id), good);
  fake.mode = 'ok';
});

test('token: renewed about weekly, kept privately, then used; a changed setting wins again', async () => {
  fs.rmSync(path.join(path.dirname(config.dbFile), 'instagram-token.json'), { force: true });
  fake.refreshCalls = 0;
  assert.equal(await ig.renewToken(), false, 'a new token is only noted (Instagram renews tokens older than 24 h)');
  assert.equal(fake.refreshCalls, 0);
  assert.equal(await ig.renewToken(Date.now() + 8 * 864e5), true, 'renewed a week later');
  assert.equal(fake.refreshCalls, 1);
  const file = path.join(path.dirname(config.dbFile), 'instagram-token.json');
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.equal(await ig.renewToken(Date.now() + 9 * 864e5), false, 'not again within 7 days');
  assert.equal(await ig.renewToken(Date.now() + 16 * 864e5), true, 'again after another week');
  fake.tokensSeen = [];
  await ig.refresh();
  assert.equal(fake.tokensSeen.at(-1), 'RENEWED-TOKEN');
  config.instagram.token = 'NEW-SETTINGS-TOKEN';   // the owner pastes a new token into the settings
  assert.equal(ig.currentToken().access_token, 'NEW-SETTINGS-TOKEN');
  config.instagram.token = 'SETTINGS-TOKEN';
});

test('no token: no posts even if an old copy exists; nothing is fetched', async () => {
  const saved = config.instagram.token;
  config.instagram.token = null;
  const calls = fake.mediaCalls;
  assert.equal((await ig.refresh()).ok, false);
  assert.equal(fake.mediaCalls, calls);
  assert.deepEqual(ig.publicFeed().posts, []);
  config.instagram.token = saved;
});
