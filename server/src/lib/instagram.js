// Instagram feed for the home page (latest posts), built so it can never slow the site down:
// - The SERVER fetches the posts in the background (at start, then every INSTAGRAM_REFRESH_HOURS) using the
//   Instagram API with Instagram Login (graph.instagram.com, a Business/Creator account's long-lived token).
// - Each picture is copied once, made small (480 px WebP) and served from our own /uploads/instagram/, so visitors
//   never connect to Instagram (no cookies, nothing slow from outside) until they click a post.
// - The result is kept in a file; if Instagram is down, the token expired or anything fails, the last good set stays
//   and the site carries on. With no settings at all, the feed is simply off (the home page shows nothing).
// - Long-lived tokens last 60 days; the app renews it about once a week and keeps the new one in a private file.
const fs = require('fs');
const path = require('path');
const config = require('../config');

const MAX_POSTS = 8;
const dataDir = () => path.dirname(config.dbFile);
const cacheFile = () => path.join(dataDir(), 'instagram.json');
const tokenFile = () => path.join(dataDir(), 'instagram-token.json');   // renewed token (private, mode 600)
const imgDir = () => path.join(config.uploadsDir, 'instagram');
const ig = () => config.instagram;

function readJson(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } }
function writeJson(file, data, mode = 0o644) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 1), { mode });
  fs.renameSync(tmp, file);   // replace in one step, so a reader never sees half a file
}

// The token to use: a renewed one (saved by renewToken) wins over the one in the settings, unless the settings
// were changed to a different token since (then the new setting wins).
function currentToken() {
  const saved = readJson(tokenFile());
  if (saved && saved.access_token && saved.from === ig().token) return saved;
  return ig().token ? { access_token: ig().token, renewed_at: null, from: ig().token } : null;
}

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(ig().timeoutMs), headers: { Accept: 'application/json' } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Instagram API ${res.status}: ${(body.error && body.error.message) || 'no details'}`);
  return body;
}

async function renewToken(now = Date.now()) {
  const t = currentToken();
  if (!t) return false;
  if (!t.renewed_at) {   // a token just pasted into the settings: note the date, first renewal in a week
    writeJson(tokenFile(), { access_token: t.access_token, renewed_at: new Date(now).toISOString(), from: ig().token }, 0o600);
    return false;
  }
  const last = Date.parse(t.renewed_at);
  if (now - last < 7 * 864e5) return false;   // about weekly; Instagram allows it once the token is 24 h old
  const r = await getJson(`${ig().apiBase}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(t.access_token)}`);
  if (!r.access_token) throw new Error('Instagram did not return a renewed token');
  writeJson(tokenFile(), { access_token: r.access_token, renewed_at: new Date(now).toISOString(), expires_in: r.expires_in, from: ig().token }, 0o600);
  return true;
}

const tidyCaption = (c) => String(c || '').replace(/\s+/g, ' ').trim();
const shorten = (s, n) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s);

async function savePicture(url, id) {
  const res = await fetch(url, { signal: AbortSignal.timeout(ig().timeoutMs) });
  if (!res.ok) throw new Error(`picture ${id}: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 15 * 1024 * 1024) throw new Error(`picture ${id}: too large`);
  const out = await require('sharp')(buf, { limitInputPixels: 60e6 }).rotate().resize(480, 480, { fit: 'cover' }).webp({ quality: 78 }).toBuffer();
  const name = `${String(id).replace(/[^\w-]/g, '')}.webp`;
  fs.mkdirSync(imgDir(), { recursive: true });
  fs.writeFileSync(path.join(imgDir(), name), out);
  return name;
}

/** Fetch the latest posts now. Returns { ok, posts, error }. Never throws. */
async function refresh() {
  if (!ig().token) return { ok: false, posts: [], error: 'not configured' };
  try {
    try { await renewToken(); } catch (e) { console.warn('[instagram] token renewal failed (the current token is still used):', e.message); }
    const token = currentToken().access_token;
    const fields = 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp';
    const r = await getJson(`${ig().apiBase}/me/media?fields=${fields}&limit=${MAX_POSTS + 4}&access_token=${encodeURIComponent(token)}`);
    const old = new Map(((readJson(cacheFile()) || {}).posts || []).map((p) => [p.id, p]));
    const posts = [];
    for (const m of r.data || []) {
      if (posts.length === MAX_POSTS) break;
      const pic = m.media_type === 'VIDEO' ? m.thumbnail_url : m.media_url;
      if (!pic || !/^https:\/\/(www\.)?instagram\.com\//.test(m.permalink || '')) continue;   // only real Instagram links on our page
      let file = old.get(m.id) && old.get(m.id).file;
      if (!file || !fs.existsSync(path.join(imgDir(), file))) {
        try { file = await savePicture(pic, m.id); } catch (e) { console.warn('[instagram]', e.message); continue; }
      }
      const caption = tidyCaption(m.caption);
      posts.push({ id: m.id, file, permalink: m.permalink, timestamp: m.timestamp || null, video: m.media_type === 'VIDEO',
        caption: shorten(caption, 140), alt: caption ? `Instagram post: ${shorten(caption, 100)}` : 'Instagram post from Aarohi' });
    }
    if (!posts.length && (r.data || []).length) throw new Error('none of the posts could be used');
    writeJson(cacheFile(), { fetched_at: new Date().toISOString(), posts });
    const keep = new Set(posts.map((p) => p.file));   // remove pictures of posts no longer shown
    for (const f of fs.existsSync(imgDir()) ? fs.readdirSync(imgDir()) : []) if (!keep.has(f)) fs.unlinkSync(path.join(imgDir(), f));
    return { ok: true, posts };
  } catch (e) {
    console.warn('[instagram] could not update the feed; the last good posts stay:', e.message);
    return { ok: false, posts: (readJson(cacheFile()) || {}).posts || [], error: e.message };
  }
}

/** What the website gets: never waits for Instagram. */
function publicFeed() {
  const handle = ig().handle;
  const posts = ig().token ? ((readJson(cacheFile()) || {}).posts || []) : [];
  return {
    handle, profile_url: handle ? `https://www.instagram.com/${handle}/` : null,
    posts: posts.map((p) => ({ id: p.id, permalink: p.permalink, image: `${config.basePath}/uploads/instagram/${p.file}`,
      alt: p.alt, caption: p.caption, timestamp: p.timestamp, video: !!p.video })),
  };
}

let timer = null;
/** Started by src/index.js (not in tests): first fetch shortly after start, then every few hours. */
function start() {
  if (!ig().token || timer) return;
  const run = () => refresh().then((r) => r.ok && console.log(`[instagram] feed updated: ${r.posts.length} posts`));
  setTimeout(run, 2000).unref();
  timer = setInterval(run, ig().refreshHours * 3600e3); timer.unref();
}
function stop() { if (timer) clearInterval(timer); timer = null; }

module.exports = { refresh, publicFeed, renewToken, start, stop, currentToken };
