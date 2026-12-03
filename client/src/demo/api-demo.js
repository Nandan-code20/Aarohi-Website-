// PREVIEW ONLY. Replaces src/api.js in the demo build (vite.demo.config.js) so the real website runs
// without a server: same routes, same answers, same rules, data kept in memory (resets on reload).
// E-mails and SMS codes go to the on-screen demo inbox instead of being sent.
import seed from './demo-data.json';
import { ORG } from '../content/site.js';   // Aarohi's WhatsApp number, as the real server uses
// same list as server/src/routes/custom.js PRODUCT_TYPES
const CUSTOM_TYPES = ['Tote bag', 'Sling bag', 'Laptop or tab sleeve', 'Pouch or purse', 'Travel kit', 'Diary or file folder', 'Table linen', 'Festive décor (diya, thorana)', 'Gift set', 'Something else'];

export class ApiError extends Error {
  constructor(status, body) {
    super((body && body.message) || 'Something went wrong. Please try again.');
    this.status = status; this.code = body && body.error; this.body = body;
  }
}
export const rupees = (n) => '₹' + Number(n).toLocaleString('en-IN');

// ---------- demo inbox (shown by DemoBar) ----------
const listeners = new Set();
export const inbox = [];
export function onInbox(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function deliver(msg) { inbox.unshift({ id: Date.now() + Math.random(), ...msg }); listeners.forEach((f) => f([...inbox])); }

// ---------- state ----------
const LOW = 3;
const ENQ_STATUSES = ['New', 'Contacted', 'Confirmed', 'Completed', 'Cancelled'];
const now = () => new Date().toISOString();
const clone = (x) => JSON.parse(JSON.stringify(x));
const S = {
  products: clone(seed.products),
  codes: clone(seed.codes),
  counter: Number(seed.next.slice(4)) - 1,
  users: [{ id: 1, role: 'admin', full_name: 'Aarohi Admin', email: 'admin123@gmail.com', mobile: null, password: 'admin@123',
    email_verified: true, mobile_verified: false, must_change_password: true, created_at: now() }],
  me: null, tokens: {}, otp: null, wishlist: [], log: [],
  // One sample so the "Waiting for a reply" filter can be tried in the preview (no phone or e-mail, so nothing is sent anywhere).
  enquiries: [{ reference: 'AR-SAMPLE', channel: 'whatsapp', status: 'New', customer_name: 'Sample enquiry (preview only)', customer_email: null, customer_mobile: null,
    estimated_total: 800, created_at: new Date(Date.now() - 3 * 864e5).toISOString(), notes: null,
    lines: [{ product_code: 'AAR-013', sku: 'SAMPLE', description: 'Tote Bag – Small · Hand painted', quantity: 2, unit_price: 400, line_total: 800 }] }], nextId: 2, wlId: 1,
  // two clearly labelled examples so the feedback section can be seen in the preview (the real site starts empty)
  feedback: [
    { id: 1, user: null, display_name: 'Example review (preview only)', city: 'Bengaluru', rating: 5, text: 'This is an example of how customer feedback looks once the Aarohi team approves it.', product_slug: 'tote-bag', source: 'website', status: 'approved', created_at: new Date().toISOString() },
    { id: 2, user: null, display_name: 'Example review (preview only)', city: 'Mysuru', rating: 4, text: 'Feedback received on WhatsApp can be added by the team, with the customer’s permission.', product_slug: 'diaries', source: 'whatsapp', status: 'approved', created_at: new Date().toISOString() },
  ], fbId: 3,
  sales: [],
};
// a few clearly labelled sample offline sales so the dashboard and Sales tab show something in the preview
queueMicrotask(() => { try {
  recordSalesDemo([{ product_code: 'AAR-013', quantity: 3, sold_on: dayStr(Date.now() - 6 * 864e5), place: 'Diwali mela (sample)', price_each: 400 },
    { product_code: 'AAR-001', quantity: 2, sold_on: dayStr(Date.now() - 6 * 864e5), place: 'Diwali mela (sample)', price_each: 450 },
    { product_code: 'AAR-044', quantity: 4, sold_on: dayStr(Date.now() - 2 * 864e5), place: 'Office walk-in (sample)' }], 'sample');
  S.log = [];
} catch { /* the sample is optional */ } });

const err = (status, error, message, fields) => { throw new ApiError(status, { error, message, fields }); };

// ---------- offline sales and the admin dashboard (same answers as server/src/routes/sales.js, worked out here) ----------
const dayStr = (t) => new Date(t).toISOString().slice(0, 10);
const saleCode = (pre) => pre + '-' + Math.random().toString(36).slice(2, 8).toUpperCase();
function recordSalesDemo(rows, who = 'admin123@gmail.com') {
  const batch = saleCode('B'), out = [], warnings = [];
  for (const r of rows) {
    const x = findV(r.product_code);
    if (!x || x.v.status === 'deleted') err(400, 'VALIDATION', `${r.product_code} is not a piece in the catalogue.`);
    const before = x.v.quantity, taken = Math.min(before, r.quantity), short = r.quantity - taken;
    const ref = saleCode('OS'), description = `${x.p.name} — ${x.v.details || x.v.name}`;
    x.v.quantity = before - taken;
    S.sales.unshift({ reference: ref, batch, product_code: x.v.product_code, description, quantity: r.quantity, sold_on: r.sold_on, place: r.place || null,
      price_each: r.price_each === '' || r.price_each === undefined || r.price_each === null ? null : Number(r.price_each), buyer_name: r.buyer_name || null, buyer_phone: r.buyer_phone || null,
      note: r.note || null, stock_before: before, stock_taken: taken, stock_short: short, short_checked: false, created_by: who, created_at: now(), undone: false, undone_at: null });
    log('sale', ref, 'create', { quantity: [null, r.quantity] }); log('variant', x.v.product_code, 'offline_sale', { quantity: [before, before - taken] });
    if (short) warnings.push({ reference: ref, product_code: x.v.product_code, description, sold: r.quantity, in_stock: before, short });
    out.push({ reference: ref, product_code: x.v.product_code, description, quantity: r.quantity, stock_after: before - taken });
  }
  return { batch, sales: out, warnings };
}
function attentionDemo() {
  const active = allVariants().filter(({ v, p }) => ['draft', 'published'].includes(v.status) && p.status !== 'deleted');
  const warnings = S.sales.filter((s) => s.stock_short > 0 && !s.short_checked && !s.undone)
    .map((s) => ({ reference: s.reference, product_code: s.product_code, description: s.description, sold: s.quantity, in_stock: s.stock_before, short: s.stock_short, sold_on: s.sold_on }));
  const a = {
    enquiries_new: S.enquiries.filter((e) => e.status === 'New').length,
    enquiries_waiting: S.enquiries.filter((e) => e.status === 'New' && Date.parse(e.created_at) < Date.now() - 2 * 864e5).length, follow_up_days: 2,
    bulk_new: (S.bulk || []).filter((b) => b.status === 'New').length, custom_new: (S.custom || []).filter((b) => b.status === 'New').length,
    feedback_pending: S.feedback.filter((f) => f.status === 'pending').length,
    out_of_stock: active.filter(({ v }) => v.quantity === 0).length, low_stock: active.filter(({ v }) => v.quantity > 0 && v.quantity <= LOW).length, low_threshold: LOW,
    stock_warnings: warnings,
    no_photo: S.products.filter((p) => p.status === 'published' && !p.photo && !p.variants.some((v) => v.photo)).map((p) => p.name).sort(),
  };
  a.total = a.enquiries_new + a.bulk_new + a.custom_new + a.feedback_pending + a.out_of_stock + a.low_stock + warnings.length;
  return a;
}
function dashboardDemo(key) {
  const nowD = new Date(), days = { 7: 7, 30: 30, 90: 90 }[key] || 30;
  let start, prevStart, prevEnd, label;
  if (key === 'year') { start = new Date(Date.UTC(nowD.getUTCFullYear(), 0, 1)); prevStart = new Date(Date.UTC(nowD.getUTCFullYear() - 1, 0, 1)); prevEnd = new Date(nowD); prevEnd.setUTCFullYear(nowD.getUTCFullYear() - 1); label = `This year (since 1 January ${nowD.getUTCFullYear()})`; }
  else { start = new Date(nowD - days * 864e5); prevStart = new Date(start - days * 864e5); prevEnd = start; label = `Last ${days} days`; }
  const inR = (iso, a, b) => iso >= a.toISOString() && iso < b.toISOString();
  const dayIn = (d, a, b) => d >= dayStr(a) && d <= dayStr(b);
  const cur = S.enquiries.filter((e) => inR(e.created_at, start, nowD)), prev = S.enquiries.filter((e) => inR(e.created_at, prevStart, prevEnd));
  const pcs = (list) => list.reduce((s, e) => s + e.lines.reduce((t, l) => t + l.quantity, 0), 0);
  const live = S.sales.filter((s) => !s.undone);
  const curS = live.filter((s) => dayIn(s.sold_on, start, nowD)), prevS = live.filter((s) => dayIn(s.sold_on, prevStart, prevEnd));
  const sold = (l) => l.reduce((s, x) => s + x.quantity, 0);
  const buckets = [];
  if (key === 'year') for (let m = 0; m <= nowD.getUTCMonth(); m++) buckets.push({ label: new Date(Date.UTC(nowD.getUTCFullYear(), m, 1)).toLocaleString('en-IN', { month: 'short', timeZone: 'UTC' }), a: new Date(Date.UTC(nowD.getUTCFullYear(), m, 1)), b: new Date(Date.UTC(nowD.getUTCFullYear(), m + 1, 1)) });
  else { const step = days === 7 ? 1 : 7, n = Math.ceil(days / step);
    for (let k = n - 1; k >= 0; k--) { const b = new Date(nowD - k * step * 864e5), a = new Date(Math.max(b - step * 864e5, start));
      buckets.push({ label: step === 1 ? a.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' }) : a.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), a, b }); } }
  const series = buckets.map(({ label: l, a, b }, k) => { const last = k === buckets.length - 1;
    const e = cur.filter((x) => inR(x.created_at, a, last ? new Date(+b + 1) : b));
    return { label: l, enquiries: e.length, enquiry_pieces: pcs(e), sold_pieces: sold(curS.filter((s) => s.sold_on >= dayStr(a) && (last ? s.sold_on <= dayStr(b) : s.sold_on < dayStr(b)))) }; });
  const dv = new Map(); const add = (c, k, n) => { const x = dv.get(c) || { asked: 0, sold: 0 }; x[k] += n; dv.set(c, x); };
  for (const e of cur) for (const l of e.lines) add(l.product_code, 'asked', l.quantity);
  for (const x of curS) add(x.product_code, 'sold', x.quantity);
  const byP = new Map();
  for (const [c, x] of dv) { const f = findV(c); if (!f) continue; const p = byP.get(f.p.slug) || { slug: f.p.slug, name: f.p.name, category: f.p.category, asked: 0, sold: 0 }; p.asked += x.asked; p.sold += x.sold; byP.set(f.p.slug, p); }
  const top = [...byP.values()].map((p) => ({ ...p, total: p.asked + p.sold })).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)).slice(0, 10);
  const cats = {}; for (const p of byP.values()) { cats[p.category] = cats[p.category] || { category: p.category, asked: 0, sold: 0 }; cats[p.category].asked += p.asked; cats[p.category].sold += p.sold; }
  const active = allVariants().filter(({ v, p }) => ['draft', 'published'].includes(v.status) && p.status !== 'deleted');
  const byCat = {}; for (const { v, p } of active) { byCat[p.category] = byCat[p.category] || { category: p.category, pieces: 0, variants: 0, out: 0 }; byCat[p.category].pieces += v.quantity; byCat[p.category].variants++; if (!v.quantity) byCat[p.category].out++; }
  const restock = active.map(({ v, p }) => { const x = dv.get(v.product_code) || { asked: 0, sold: 0 }; return { product_code: v.product_code, name: p.name, details: v.details || v.name, stock: v.quantity, demand: x.asked + x.sold }; })
    .filter((r) => r.stock === 0 || r.stock <= LOW || (r.demand > 0 && r.demand >= r.stock))
    .sort((a, b) => ((b.stock === 0 && b.demand > 0) - (a.stock === 0 && a.demand > 0)) || (b.demand - b.stock) - (a.demand - a.stock) || a.stock - b.stock).slice(0, 20);
  const count = (list) => { const o = {}; for (const r of list || []) o[r.status] = (o[r.status] || 0) + 1; return o; };
  const places = {}; for (const x of curS) { const k = x.place || 'Place not given'; places[k] = (places[k] || 0) + x.quantity; }
  const statuses = {}; for (const e of cur) statuses[e.status] = (statuses[e.status] || 0) + 1;
  return {
    period: { key: String(key === 'year' ? 'year' : days), label, from: dayStr(start), to: dayStr(nowD) }, attention: attentionDemo(),
    enquiries: { count: cur.length, pieces: pcs(cur), prev_count: prev.length, prev_pieces: pcs(prev), whatsapp: cur.filter((e) => e.channel === 'whatsapp').length, email: cur.filter((e) => e.channel === 'email').length,
      with_account: cur.filter((e) => e.user_id).length, without_account: cur.filter((e) => !e.user_id).length, statuses, replied: 0, median_reply_hours: null },
    offline: { pieces: sold(curS), prev_pieces: sold(prevS), lines: curS.length, places: Object.entries(places).map(([place, n]) => ({ place, pieces: n })).sort((a, b) => b.pieces - a.pieces) },
    series,
    popular: { top, categories: Object.values(cats).map((c) => ({ ...c, total: c.asked + c.sold })).sort((a, b) => b.total - a.total),
      not_asked: S.products.filter((p) => p.status === 'published' && !byP.has(p.slug)).map((p) => p.name).sort() },
    inventory: { pieces: active.reduce((s, { v }) => s + v.quantity, 0), variants: active.length, out_of_stock: active.filter(({ v }) => !v.quantity).length,
      low: active.filter(({ v }) => v.quantity > 0 && v.quantity <= LOW).length, low_threshold: LOW, categories: Object.values(byCat).sort((a, b) => b.pieces - a.pieces), restock },
    requests: { bulk: count(S.bulk), custom: count(S.custom) },
  };
}

const me = () => S.users.find((u) => u.id === S.me) || null;
const pubUser = (u) => u && ({ id: u.id, role: u.role, full_name: u.full_name, email: u.email, mobile: u.mobile, date_of_birth: u.date_of_birth || null,
  email_verified: !!u.email_verified, mobile_verified: !!u.mobile_verified, must_change_password: !!u.must_change_password, staff_role: u.role === 'admin' ? (u.staff_role || 'owner') : null });
const stock = (q) => (q > 0 ? 'Available' : 'Made to order');
const allVariants = () => S.products.flatMap((p) => p.variants.map((v) => ({ v, p })));
const findV = (code) => allVariants().find(({ v }) => v.product_code === String(code).toUpperCase()) || null;
const log = (entity, ref, action, changes) => S.log.unshift({ id: S.log.length + 1, at: now(), user_email: me() ? me().email : 'system', entity, entity_ref: ref, action, changes: changes || null });
const tok = () => Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);

// fabric / colour: same tidying as server/src/lib/text.js tagList ("cotton ; Zari" -> "Cotton, Zari")
function tagList(input) {
  const seen = new Set(), out = [];
  for (const raw of String(input == null ? '' : input).split(/[,;\n]/)) {
    const t = raw.trim().replace(/\s+/g, ' ').slice(0, 30);
    if (!t || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase()); out.push(t[0].toUpperCase() + t.slice(1));
    if (out.length === 6) break;
  }
  return out.length ? out.join(', ') : null;
}
const splitTags = (s) => (s ? String(s).split(',').map((x) => x.trim()).filter(Boolean) : []);
const withTags = (v) => ({ ...v, fabrics: splitTags(v.fabric), colours: splitTags(v.colours) });

function pubVariant(v) {
  const { id, quantity, search_tags, status, sort_order, created_at, updated_at, updated_by, deleted_at, low_stock, ...rest } = v;
  return { ...withTags(rest), stock_status: stock(quantity) };
}
function adminVariant(v) { return { ...withTags(v), stock_status: stock(v.quantity), low_stock: v.quantity <= LOW }; }
function listPublic() {
  return S.products.filter((p) => p.status === 'published').map((p) => {
    const variants = p.variants.filter((v) => v.status === 'published').map(pubVariant);
    if (!variants.length) return null;
    const prices = variants.map((v) => v.price);
    const { id, sku_prefix, status, sort_order, created_at, updated_at, updated_by, deleted_at, ...base } = p;
    const uniq = (key) => { const m = new Map(); for (const v of variants) for (const t of v[key]) if (!m.has(t.toLowerCase())) m.set(t.toLowerCase(), t); return [...m.values()]; };
    return { ...base, price_from: Math.min(...prices), price_to: Math.max(...prices), fabrics: uniq('fabrics'), colours: uniq('colours'), variants };
  }).filter(Boolean);
}
const isLive = (x) => x && x.v.status === 'published' && x.p.status === 'published';

// ---------- validation mirrors the server ----------
const emailOk = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e || '');
function passwordProblem(pw) {
  if (!pw || pw.length < 8) return 'Password must be at least 8 characters';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Password must contain a letter and a number';
  return null;
}
function normaliseMobile(input) {
  const raw = String(input || '').replace(/[\s()-]/g, '');
  if (/^[6-9]\d{9}$/.test(raw)) return '+91' + raw;
  if (/^0[6-9]\d{9}$/.test(raw)) return '+91' + raw.slice(1);
  if (/^91[6-9]\d{9}$/.test(raw)) return '+' + raw;
  if (/^\+[1-9]\d{7,14}$/.test(raw)) return raw;
  return null;
}
const need = (cond) => { if (!me()) err(401, 'LOGIN_REQUIRED', 'Please log in or register first.'); if (cond === 'admin') {
  if (me().role !== 'admin') err(403, 'FORBIDDEN', 'Admins only.');
  if (me().must_change_password) err(403, 'PASSWORD_CHANGE_REQUIRED', 'Please change the temporary password first.'); } };

// ---------- wishlist / enquiry helpers (same wording as the server) ----------
function choicesNote(p, choices = {}) {
  const parts = [];
  for (const c of p.extra_choices || []) {
    const val = choices[c.name];
    if (!val || !c.values.includes(val)) err(400, 'CHOICE_REQUIRED', `Choose a ${c.name} (${c.values.join(' or ')}).`);
    parts.push(`${c.name[0].toUpperCase()}${c.name.slice(1)} ${val}`);
  }
  return parts.join(', ');
}
function describe(v, p, note) {
  const opts = Object.values(v.options || {});
  const bits = opts.length ? opts : (v.details && v.details.toLowerCase() !== p.name.toLowerCase() ? [v.details] : []);
  if (note) bits.push(note);
  return bits.length ? `${p.name} – ${bits.join(' · ')}` : p.name;
}
function wishlistOut() {
  return S.wishlist.filter((w) => w.user === S.me).map((w) => {
    const x = findV(w.code); const live = isLive(x);
    return { id: w.id, quantity: w.quantity, note: w.note || null, available: live, product: { slug: x.p.slug, name: x.p.name, photo: x.p.photo },
      description: describe(x.v, x.p, w.note), variant: pubVariant(x.v), line_total: live ? x.v.price * w.quantity : 0 };
  });
}

function slugify(s) { return String(s).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }
function transition(cur, a) {
  const map = { publish: ['draft', 'archived'], unpublish: ['published'], archive: ['draft', 'published'], restore: ['archived'], delete: ['draft', 'published', 'archived'] };
  const to = { publish: 'published', unpublish: 'draft', archive: 'archived', restore: 'draft', delete: 'deleted' }[a];
  if (!map[a] || !map[a].includes(cur)) err(409, 'BAD_STATUS', `Cannot ${a} an item that is ${cur}`);
  return to;
}
const codeExists = (kind, code) => S.codes.some((c) => c.kind === kind && c.code === code);

// ---------- routes ----------
async function route(method, path, body = {}) {
  const [p, qs] = path.split('?');
  const q = Object.fromEntries(new URLSearchParams(qs || ''));
  const M = (re) => p.match(re);
  let m;

  if (method === 'GET' && p === '/auth/me') return { user: pubUser(me()) };
  if (method === 'GET' && p === '/products') return { products: listPublic() };
  if (method === 'GET' && (m = M(/^\/products\/([\w-]+)$/))) {
    const prod = listPublic().find((x) => x.slug === m[1]);
    if (!prod) err(404, 'NOT_FOUND', 'Product not found.');
    return { product: prod };
  }

  // --- auth ---
  if (method === 'POST' && p === '/auth/register') {
    const fields = [];
    if (!body.full_name || body.full_name.trim().length < 2) fields.push({ field: 'full_name', message: 'Enter your full name' });
    if (!emailOk(body.email)) fields.push({ field: 'email', message: 'Enter a valid e-mail address' });
    const mobile = normaliseMobile(body.mobile);
    if (!mobile) fields.push({ field: 'mobile', message: 'Enter a valid mobile number (10 digits, or +country code).' });
    const pw = passwordProblem(body.password); if (pw) fields.push({ field: 'password', message: pw });
    if (body.consent !== true) fields.push({ field: 'consent', message: 'Please agree to the privacy policy to create an account' });
    if (fields.length) err(400, 'VALIDATION', fields[0].message, fields);
    const email = body.email.trim().toLowerCase();
    if (S.users.some((u) => u.email === email)) err(409, 'EMAIL_TAKEN', 'An account with this e-mail already exists. Try logging in.');
    if (S.users.some((u) => u.mobile === mobile)) err(409, 'MOBILE_TAKEN', 'This mobile number is already registered.');
    const u = { id: S.nextId++, role: 'customer', full_name: body.full_name.trim(), email, mobile, date_of_birth: body.date_of_birth || null, password: body.password, created_at: now() };
    S.users.push(u); S.me = u.id;
    const t = tok(); S.tokens[t] = { id: u.id, purpose: 'verify' };
    deliver({ kind: 'email', to: email, subject: 'Confirm your e-mail for Aarohi', link: `/verify-email?token=${t}`, linkLabel: 'Open the confirmation link' });
    return { user: pubUser(u) };
  }
  if (method === 'POST' && p === '/auth/login') {
    const u = S.users.find((x) => x.email === String(body.email || '').trim().toLowerCase());
    if (!u || u.password !== body.password || u.disabled) err(401, 'BAD_LOGIN', 'E-mail or password is incorrect.');
    S.me = u.id; return { user: pubUser(u) };
  }
  if (method === 'POST' && p === '/auth/logout') { S.me = null; return { ok: true }; }
  if (method === 'POST' && p === '/auth/verify-email') {
    const t = S.tokens[body.token]; if (!t || t.purpose !== 'verify' || t.used) err(400, 'BAD_TOKEN', 'This link is invalid or has expired. Request a new one.');
    t.used = true; S.users.find((u) => u.id === t.id).email_verified = true; return { ok: true };
  }
  if (method === 'POST' && p === '/auth/resend-verification') {
    need(); const u = me(); const t = tok(); S.tokens[t] = { id: u.id, purpose: 'verify' };
    deliver({ kind: 'email', to: u.email, subject: 'Confirm your e-mail for Aarohi', link: `/verify-email?token=${t}`, linkLabel: 'Open the confirmation link' });
    return { ok: true };
  }
  if (method === 'POST' && p === '/auth/forgot-password') {
    const u = S.users.find((x) => x.email === String(body.email || '').trim().toLowerCase());
    if (u) { const t = tok(); S.tokens[t] = { id: u.id, purpose: 'reset' }; deliver({ kind: 'email', to: u.email, subject: 'Reset your Aarohi password', link: `/reset-password?token=${t}`, linkLabel: 'Open the reset link' }); }
    return { ok: true, message: 'If that e-mail is registered, a reset link has been sent.' };
  }
  if (method === 'POST' && p === '/auth/reset-password') {
    const pw = passwordProblem(body.password); if (pw) err(400, 'VALIDATION', pw, [{ field: 'password', message: pw }]);
    const t = S.tokens[body.token]; if (!t || t.purpose !== 'reset' || t.used) err(400, 'BAD_TOKEN', 'This link is invalid or has expired. Request a new one.');
    t.used = true; const u = S.users.find((x) => x.id === t.id); u.password = body.password; u.must_change_password = false; S.me = null; return { ok: true };
  }
  if (method === 'POST' && p === '/auth/change-password') {
    need(); const u = me();
    if (body.current_password !== u.password) err(400, 'BAD_PASSWORD', 'Current password is incorrect.');
    const pw = passwordProblem(body.new_password); if (pw) err(400, 'VALIDATION', pw, [{ field: 'new_password', message: pw }]);
    if (body.new_password === body.current_password) err(400, 'SAME_PASSWORD', 'Choose a different password.');
    u.password = body.new_password; u.must_change_password = false; return { ok: true, user: pubUser(u) };
  }
  if (method === 'POST' && p === '/auth/mobile/send-otp') {
    need(); const u = me(); const code = String(Math.floor(Math.random() * 1e6)).padStart(6, '0');
    S.otp = { id: u.id, code, tries: 0 };
    deliver({ kind: 'sms', to: u.mobile, subject: `${code} is your Aarohi verification code`, code });
    return { ok: true, expires_in_minutes: 10 };
  }
  if (method === 'POST' && p === '/auth/mobile/verify') {
    need(); const o = S.otp;
    if (!o || o.id !== S.me) err(400, 'OTP_EXPIRED', 'The code has expired. Send a new one.');
    if (o.tries >= 5) err(429, 'OTP_LOCKED', 'Too many wrong codes. Send a new one.');
    if (String(body.code) !== o.code) { o.tries++; err(400, 'OTP_WRONG', 'That code is not correct.'); }
    S.otp = null; me().mobile_verified = true; return { ok: true, user: pubUser(me()) };
  }

  // --- wishlist & enquiries ---
  if (p === '/wishlist' && method === 'GET') { need(); return { items: wishlistOut() }; }
  if (p === '/wishlist' && method === 'POST') {
    need(); const x = findV(body.product_code); if (!isLive(x)) err(404, 'NOT_FOUND', 'This item is no longer available.');
    const note = choicesNote(x.p, body.choices);
    const qty = Math.max(1, Math.min(999, Number(body.quantity) || 1));
    const w = S.wishlist.find((i) => i.user === S.me && i.code === x.v.product_code && i.note === note);
    if (w) w.quantity = Math.min(999, w.quantity + qty); else S.wishlist.push({ id: S.wlId++, user: S.me, code: x.v.product_code, quantity: qty, note });
    return { items: wishlistOut() };
  }
  if ((m = M(/^\/wishlist\/(\d+)$/))) {
    need(); const i = S.wishlist.findIndex((w) => w.id === Number(m[1]) && w.user === S.me);
    if (method === 'DELETE') { if (i >= 0) S.wishlist.splice(i, 1); return { items: wishlistOut() }; }
    if (i < 0) err(404, 'NOT_FOUND', 'Item not found.');
    S.wishlist[i].quantity = Math.max(1, Math.min(999, Number(body.quantity) || 1)); return { items: wishlistOut() };
  }
  if (p === '/enquiries' && method === 'POST') {
    need(); const u = me();
    if (!u.mobile_verified) err(403, 'VERIFY_REQUIRED', 'Please confirm your mobile number before sending an enquiry.');
    let lines = [];
    if (body.source === 'wishlist') lines = S.wishlist.filter((w) => w.user === S.me).map((w) => ({ x: findV(w.code), quantity: w.quantity, note: w.note })).filter((l) => isLive(l.x));
    else for (const it of body.items || []) { const x = findV(it.product_code); if (!isLive(x)) err(404, 'NOT_FOUND', `${it.product_code} is no longer available.`); lines.push({ x, quantity: it.quantity, note: choicesNote(x.p, it.choices) }); }
    if (!lines.length) err(400, 'EMPTY', 'Add at least one available item first.');
    const priced = lines.map(({ x, quantity, note }) => ({ product_code: x.v.product_code, sku: x.v.sku, description: describe(x.v, x.p, note), quantity, unit_price: x.v.price, line_total: x.v.price * quantity }));
    const total = priced.reduce((s, l) => s + l.line_total, 0);
    const ref = 'AR-' + Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
    const out = ['Hello Aarohi, I would like to enquire about:', ''];
    priced.forEach((l, i) => { out.push(`${i + 1}. ${l.description}`); out.push(`   Product ID: ${l.product_code} · SKU: ${l.sku}`); out.push(`   ${l.quantity} × ${rupees(l.unit_price)} = ${rupees(l.line_total)}`); });
    out.push('', `Estimated total: ${rupees(total)}`, '', `Name: ${u.full_name}`, ...(u.email ? [`Email: ${u.email}`] : []), `Mobile: ${u.mobile}`, `Reference: ${ref}`);
    if (body.message) out.push('', `Note: ${body.message}`);
    const text = out.join('\n');
    S.enquiries.unshift({ reference: ref, user: u.id, user_id: u.id, channel: body.channel, status: 'New', customer_name: u.full_name, customer_email: u.email, customer_mobile: u.mobile, estimated_total: total, created_at: now(), lines: priced });
    log('enquiry', ref, 'create', { total: [null, total] });
    deliver({ kind: 'enquiry', to: body.channel === 'whatsapp' ? 'WhatsApp' : 'E-mail', subject: `Enquiry ${ref} — this is the message that would be sent`, text });
    // Preview: no recipient is filled in, so nothing reaches the real Aarohi number or inbox by accident.
    return { reference: ref, estimated_total: total, lines: priced, text,
      whatsapp_url: `https://wa.me/${ORG.whatsapp}?text=${encodeURIComponent(text)}`,
      email_url: `mailto:?subject=${encodeURIComponent(`Aarohi enquiry ${ref}`)}&body=${encodeURIComponent(text)}` };
  }
  if (p === '/enquiries' && method === 'GET') {
    need(); return { enquiries: S.enquiries.filter((e) => e.user === S.me) };
  }

  // enquiry without an account (preview): same checks as the server (name, phone, consent, live pieces, prices from data)
  if (p === '/enquiries/guest' && method === 'POST') {
    if (body.website) return { reference: 'AR-OK' };
    const fields = [];
    if (!body.name || body.name.trim().length < 2) fields.push({ field: 'name', message: 'Enter your name' });
    const mobile = normaliseMobile(body.mobile); if (!mobile) fields.push({ field: 'mobile', message: 'Enter a valid phone number (10 digits, or +country code).' });
    if (body.email && !emailOk(body.email)) fields.push({ field: 'email', message: 'Enter a valid e-mail address' });
    if (body.consent !== true) fields.push({ field: 'consent', message: 'Please agree to the privacy policy so we can reply' });
    if (fields.length) err(400, 'VALIDATION', fields[0].message, fields);
    const saved = S.me;   // reuse the account enquiry logic with a temporary sender
    const tmp = { id: -1, full_name: body.name.trim(), email: body.email || '', mobile, mobile_verified: true, email_verified: true, role: 'customer' };
    const fromList = body.source === 'wishlist' && saved;   // a logged-in visitor without a confirmed mobile: their saved list
    const borrowed = fromList ? S.wishlist.filter((w) => w.user === saved).map((w) => ({ ...w, user: tmp.id })) : [];
    S.users.push(tmp); S.wishlist.push(...borrowed); S.me = tmp.id;
    try { return await route('POST', '/enquiries', fromList ? { channel: body.channel, source: 'wishlist', message: body.message } : { channel: body.channel, items: body.items || [], message: body.message }); }
    finally { S.me = saved; S.users = S.users.filter((u) => u !== tmp); S.wishlist = S.wishlist.filter((w) => !borrowed.includes(w)); }
  }
  if (p === '/bulk-enquiries' && method === 'POST') {
    const fields = [];
    if (!body.contact_name || body.contact_name.trim().length < 2) fields.push({ field: 'contact_name', message: 'Enter your name' });
    if (!emailOk(body.email)) fields.push({ field: 'email', message: 'Enter a valid e-mail address' });
    const mobile = normaliseMobile(body.mobile); if (!mobile) fields.push({ field: 'mobile', message: 'Enter a valid mobile number (10 digits, or +country code).' });
    if (!body.products || body.products.trim().length < 2) fields.push({ field: 'products', message: 'Tell us which pieces you are interested in' });
    if (!(Number(body.quantity) >= 1)) fields.push({ field: 'quantity', message: 'Enter how many pieces' });
    if (body.consent !== true) fields.push({ field: 'consent', message: 'Please agree to the privacy policy so we can reply' });
    if (fields.length) err(400, 'VALIDATION', fields[0].message, fields);
    const reference = 'AB-' + Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
    S.bulk = S.bulk || [];
    S.bulk.unshift({ reference, organisation: body.organisation || null, contact_name: body.contact_name, email: body.email, mobile, products: body.products, quantity: Number(body.quantity),
      budget: body.budget || null, needed_by: body.needed_by || null, customisation: body.customisation || null, message: body.message || null, status: 'New', created_at: now() });
    deliver({ kind: 'email', to: body.email, subject: `We received your Aarohi bulk request ${reference}`, text: `${body.products}\nQuantity: ${body.quantity}` });
    return { reference, whatsapp_url: `https://wa.me/${ORG.whatsapp}?text=${encodeURIComponent(`Hello Aarohi, I sent a bulk request (${reference}).`)}` };
  }
  // custom orders (preview: the reference picture is not kept)
  if (p === '/custom-orders/options' && method === 'GET') return { product_types: CUSTOM_TYPES };
  if (p === '/custom-orders' && method === 'POST') {
    const fields = [];
    if (!body.name || body.name.trim().length < 2) fields.push({ field: 'name', message: 'Enter your name' });
    const mobile = normaliseMobile(body.mobile); if (!mobile) fields.push({ field: 'mobile', message: 'Enter a valid phone number (10 digits, or +country code).' });
    if (!emailOk(body.email)) fields.push({ field: 'email', message: 'Enter a valid e-mail address' });
    if (!CUSTOM_TYPES.includes(body.product_type)) fields.push({ field: 'product_type', message: 'Choose what you would like made' });
    if (!(Number(body.quantity) >= 1)) fields.push({ field: 'quantity', message: 'Enter how many pieces' });
    if (body.consent !== true) fields.push({ field: 'consent', message: 'Please agree to the privacy policy so we can reply' });
    if (fields.length) err(400, 'VALIDATION', fields[0].message, fields);
    const reference = 'CO-' + Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
    S.custom = S.custom || [];
    S.custom.unshift({ reference, name: body.name, email: body.email, mobile, product_type: body.product_type, size: body.size || null, colours_fabric: body.colours_fabric || null,
      quantity: Number(body.quantity), needed_by: body.needed_by || null, budget: body.budget || null, notes: body.notes || null, has_image: false, status: 'New', created_at: now() });
    deliver({ kind: 'email', to: body.email, subject: `We received your Aarohi custom order request ${reference}`, text: `${body.product_type} × ${body.quantity}` });
    return { reference, whatsapp_url: `https://wa.me/${ORG.whatsapp}?text=${encodeURIComponent(`Hello Aarohi, I sent a custom order request (${reference}).`)}` };
  }
  if (p === '/auth/delete-account' && method === 'POST') {
    need(); const u = me();
    if (body.password !== u.password) err(400, 'BAD_PASSWORD', 'Password is incorrect.');
    S.wishlist = S.wishlist.filter((w) => w.user !== u.id);
    S.feedback = S.feedback.filter((f) => f.user !== u.id);
    S.enquiries.forEach((e) => { if (e.user === u.id) { e.customer_name = 'Deleted customer'; e.customer_email = 'deleted'; e.customer_mobile = null; } });
    Object.assign(u, { full_name: 'Deleted customer', email: `deleted-${u.id}@invalid`, mobile: null, password: null, email_verified: false, mobile_verified: false });
    S.me = null; return { ok: true };
  }

  // --- feedback ---
  const fbName = (slug) => (slug ? (S.products.find((x) => x.slug === slug) || {}).name || null : null);
  const fbPub = (f) => ({ id: f.id, display_name: f.display_name, city: f.city, rating: f.rating, text: f.text, product_slug: f.product_slug, product_name: fbName(f.product_slug), month: f.created_at.slice(0, 7), source: f.source });
  if (p === '/feedback' && method === 'GET') {
    const list = S.feedback.filter((f) => f.status === 'approved' && (!q.product || f.product_slug === q.product)).sort((a, b) => b.id - a.id);
    return { feedback: list.map(fbPub), count: list.length, average: list.length ? Math.round(list.reduce((t, f) => t + f.rating, 0) / list.length * 10) / 10 : null };
  }
  if (p === '/feedback' && method === 'POST') {
    need();
    const fields = [];
    if (!(body.rating >= 1 && body.rating <= 5)) fields.push({ field: 'rating', message: 'Choose a rating' });
    if (!body.text || body.text.trim().length < 10) fields.push({ field: 'text', message: 'Please write at least a few words (10 characters)' });
    if (!body.display_name || body.display_name.trim().length < 2) fields.push({ field: 'display_name', message: 'Enter the name to show' });
    if (body.consent_publish !== true) fields.push({ field: 'consent_publish', message: 'Please agree that we may show your feedback' });
    if (fields.length) err(400, 'VALIDATION', fields[0].message, fields);
    S.feedback.push({ id: S.fbId++, user: S.me, display_name: body.display_name.trim(), city: body.city || null, rating: body.rating, text: body.text.trim(), product_slug: body.product_slug || null, source: 'website', status: 'pending', created_at: now() });
    deliver({ kind: 'email', to: 'the Aarohi team', subject: `New feedback to review (${body.rating}★) — approve it in Admin → Feedback`, text: body.text });
    return { ok: true, status: 'pending' };
  }

  // --- admin ---
  if (p.startsWith('/admin/')) need('admin');
  if (p === '/admin/staff' && method === 'GET') return { staff: S.users.filter((u) => u.role === 'admin').map((u) => ({ id: u.id, full_name: u.full_name, email: u.email, role: u.staff_role || 'owner', disabled: !!u.disabled, must_change_password: !!u.must_change_password })) };
  if (p === '/admin/staff' && method === 'POST') {
    if (!body.full_name || !emailOk(body.email)) err(400, 'VALIDATION', 'Enter a name and a valid e-mail address');
    if (S.users.some((u) => u.email === body.email.toLowerCase())) err(409, 'EXISTS', 'Someone with this e-mail already has an account.');
    const temp = Math.random().toString(36).slice(2, 10);
    S.users.push({ id: S.nextId++, role: 'admin', staff_role: body.role, full_name: body.full_name, email: body.email.toLowerCase(), password: temp, must_change_password: true, email_verified: true, created_at: now() });
    deliver({ kind: 'email', to: body.email, subject: 'Your Aarohi admin account', text: `E-mail: ${body.email}\nTemporary password: ${temp}` });
    return { ok: true };
  }
  if ((m = M(/^\/admin\/staff\/(\d+)$/)) && method === 'PATCH') {
    const u = S.users.find((x) => x.id === Number(m[1]) && x.role === 'admin'); if (!u) err(404, 'NOT_FOUND', 'Team member not found.');
    if (u.id === S.me) err(400, 'SELF', 'You cannot change your own role or switch yourself off.');
    if (body.role) u.staff_role = body.role; if (body.disabled !== undefined) u.disabled = body.disabled; return { ok: true };
  }
  if (p === '/admin/import/products') err(400, 'PREVIEW', 'Spreadsheet uploads work on the real website, not in this preview.');
  if (p === '/admin/feedback' && method === 'GET') return { feedback: [...S.feedback].sort((a, b) => (a.status === 'pending' ? -1 : 0) - (b.status === 'pending' ? -1 : 0) || b.id - a.id)
    .map((f) => ({ ...fbPub(f), status: f.status, created_at: f.created_at, user_email: f.user ? (S.users.find((u) => u.id === f.user) || {}).email : null })) };
  if ((m = M(/^\/admin\/feedback\/(\d+)$/)) && method === 'PATCH') {
    const f = S.feedback.find((x) => x.id === Number(m[1])); if (!f) err(404, 'NOT_FOUND', 'Feedback not found.');
    f.status = body.status; log('feedback', f.id, 'status'); return { ok: true, status: f.status };
  }
  if (p === '/admin/feedback' && method === 'POST') {
    if (body.permission !== true) err(400, 'VALIDATION', 'Confirm the customer agreed that it may be shown');
    if (!body.text || body.text.length < 10 || !body.display_name) err(400, 'VALIDATION', 'Enter the name and the feedback text');
    S.feedback.push({ id: S.fbId++, user: null, display_name: body.display_name, city: body.city || null, rating: Number(body.rating), text: body.text, product_slug: body.product_slug || null, source: body.source, status: 'approved', created_at: now() });
    return { ok: true };
  }
  if (method === 'GET' && p === '/admin/products') {
    return { products: S.products.filter((x) => q.include_deleted === '1' || x.status !== 'deleted').map((x) => ({ ...x, variants: x.variants.filter((v) => q.include_deleted === '1' || v.status !== 'deleted').map(adminVariant) })),
      next_product_code: 'AAR-' + String(S.counter + 1).padStart(3, '0') };
  }
  if (method === 'GET' && p === '/admin/next-ids') {
    const next = 'AAR-' + String(S.counter + 1).padStart(3, '0');
    const prod = S.products.find((x) => x.slug === q.product);
    const mods = (q.modifiers || '').split(',').filter(Boolean);
    return { next_product_code: next, sku_preview: prod && q.design ? ['AAR', prod.sku_prefix, ...mods, q.design, next.slice(4)].join('-') : null };
  }
  if (method === 'POST' && p === '/admin/products') {
    const parts = String(body.sku_prefix || '').split('-').filter(Boolean);
    if (!body.name || body.name.length < 2) err(400, 'VALIDATION', 'name: Enter a name');
    if (!parts.length || !codeExists('type', parts[0])) err(400, 'SKU_CODE', `Unknown product type code "${parts[0] || ''}". Add it under SKU codes first.`);
    let slug = slugify(body.name), n = 2; const base = slug; while (S.products.some((x) => x.slug === slug)) slug = `${base}-${n++}`;
    const prod = { id: S.products.length + 100, slug, name: body.name, category: body.category, subcategory: body.subcategory || null, short_description: null, long_description: null,
      option_axes: body.option_axes || [], extra_choices: [], photo: null, sku_prefix: body.sku_prefix, status: body.status || 'draft', sort_order: 999, created_at: now(), updated_at: now(), updated_by: me().email, deleted_at: null, variants: [] };
    S.products.push(prod); log('product', slug, 'create', { name: [null, body.name] }); return { product: prod };
  }
  if ((m = M(/^\/admin\/(products|variants)\/([\w-]+)\/(publish|unpublish|archive|restore|delete)$/)) && method === 'POST') {
    const target = m[1] === 'products' ? S.products.find((x) => x.slug === m[2]) : (findV(m[2]) || {}).v;
    if (!target) err(404, 'NOT_FOUND', 'Not found.');
    const to = transition(target.status, m[3]);
    log(m[1] === 'products' ? 'product' : 'variant', m[2], m[3], { status: [target.status, to] });
    target.status = to; target.deleted_at = to === 'deleted' ? now() : null; target.updated_by = me().email; return { ok: true, status: to };
  }
  if ((m = M(/^\/admin\/products\/([\w-]+)\/variants$/)) && method === 'POST') {
    const prod = S.products.find((x) => x.slug === m[1]); if (!prod) err(404, 'NOT_FOUND', 'Product not found.');
    if (!body.details) err(400, 'VALIDATION', 'details: Enter a variant name');
    if (!codeExists('design', body.design_code)) err(400, 'SKU_CODE', `Unknown design code "${body.design_code}". Add it under SKU codes first.`);
    if (!(Number.isInteger(body.price) && body.price >= 0)) err(400, 'VALIDATION', 'price: Price in whole rupees');
    if (!(Number.isInteger(body.quantity) && body.quantity >= 0)) err(400, 'VALIDATION', 'quantity: Enter the stock');
    const n = ++S.counter; const code = 'AAR-' + String(n).padStart(3, '0');
    const sku = ['AAR', prod.sku_prefix, ...(body.modifier_codes || []), body.design_code, String(n).padStart(3, '0')].join('-');
    const v = { id: 1000 + n, product_code: code, sku, name: prod.name, details: body.details, options: body.options || {}, price: body.price, quantity: body.quantity,
      short_description: null, url_slug: slugify(`${prod.name} ${body.details}`), long_description: null, photo: null, search_tags: null, status: body.status || 'draft',
      fabric: tagList(body.fabric), colours: tagList(body.colours),
      sort_order: n, created_at: now(), updated_at: now(), updated_by: me().email, deleted_at: null };
    prod.variants.push(v); log('variant', code, 'create', { sku: [null, sku], price: [null, body.price] });
    return { variant: adminVariant(v) };
  }
  if ((m = M(/^\/admin\/variants\/([\w-]+)$/)) && method === 'PATCH') {
    const x = findV(m[1]); if (!x) err(404, 'NOT_FOUND', 'Variant not found.');
    const changes = {};
    for (const k of ['price', 'quantity', 'details', 'short_description', 'long_description']) if (k in body && body[k] !== x.v[k]) {
      if ((k === 'price' || k === 'quantity') && !(Number.isInteger(body[k]) && body[k] >= 0)) err(400, 'VALIDATION', `${k}: Enter a whole number, 0 or more`);
      changes[k] = [x.v[k], body[k]]; x.v[k] = body[k];
    }
    for (const k of ['fabric', 'colours']) if (k in body) { const nv = tagList(body[k]); if (nv !== (x.v[k] || null)) { changes[k] = [x.v[k] || null, nv]; x.v[k] = nv; } }
    x.v.updated_by = me().email; x.v.updated_at = now(); log('variant', x.v.product_code, 'update', changes); return { variant: adminVariant(x.v) };
  }
  if ((m = M(/^\/admin\/products\/([\w-]+)$/)) && method === 'PATCH') {
    const prod = S.products.find((x) => x.slug === m[1]); if (!prod) err(404, 'NOT_FOUND', 'Product not found.');
    const changes = {};
    for (const k of ['name', 'category', 'subcategory', 'short_description', 'long_description', 'featured', 'occasions']) if (k in body) { changes[k] = [prod[k], body[k]]; prod[k] = body[k]; }
    log('product', prod.slug, 'update', changes); return { product: prod };
  }
  if ((m = M(/^\/admin\/products\/([\w-]+)\/single-photo$/)) && method === 'POST') {   // slideshow small picture
    const target = S.products.find((x) => x.slug === m[1]);
    if (!target || target.status === 'deleted') err(404, 'NOT_FOUND', 'Not found.');
    if (!body.remove && !/^data:image\/(jpeg|png|webp);base64,/.test(body.data || '')) err(400, 'PHOTO', 'Upload a JPEG, PNG or WebP photo.');
    const single = body.remove ? null : body.data;
    log('product', m[1], single ? 'single_photo' : 'single_photo_removed');
    target.single_photo = single; return { ok: true, single_photo: single };
  }
  if ((m = M(/^\/admin\/(variants|products)\/([\w-]+)\/photo$/)) && method === 'POST') {
    const target = m[1] === 'products' ? S.products.find((x) => x.slug === m[2]) : (findV(m[2]) || {}).v;
    if (!target || target.status === 'deleted') err(404, 'NOT_FOUND', 'Not found.');
    if (!body.remove && !/^data:image\/(jpeg|png|webp);base64,/.test(body.data || '')) err(400, 'PHOTO', 'Upload a JPEG, PNG or WebP photo.');
    const photo = body.remove ? null : body.data; // the preview keeps the picture in memory as-is
    log(m[1] === 'products' ? 'product' : 'variant', m[2], photo ? 'photo' : 'photo_removed');
    target.photo = photo; return { ok: true, photo };
  }
  if (p === '/admin/bulk-enquiries' && method === 'GET') return { statuses: ['New', 'Contacted', 'Quoted', 'Confirmed', 'Completed', 'Cancelled'], requests: S.bulk || [] };
  if ((m = M(/^\/admin\/bulk-enquiries\/([\w-]+)$/)) && method === 'PATCH') {
    const r = (S.bulk || []).find((x) => x.reference === m[1]); if (!r) err(404, 'NOT_FOUND', 'Request not found.');
    r.status = body.status; return { ok: true, status: body.status };
  }
  if (p === '/admin/custom-orders' && method === 'GET') return { statuses: ['New', 'Contacted', 'Quoted', 'Confirmed', 'In progress', 'Completed', 'Cancelled'], orders: S.custom || [] };
  if ((m = M(/^\/admin\/custom-orders\/([\w-]+)$/)) && method === 'PATCH') {
    const r = (S.custom || []).find((x) => x.reference === m[1]); if (!r) err(404, 'NOT_FOUND', 'Request not found.');
    r.status = body.status; return { ok: true, status: body.status };
  }
  if (p === '/admin/sku-codes' && method === 'GET') return { codes: S.codes };
  if (p === '/admin/sku-codes' && method === 'POST') {
    const code = String(body.code || '').toUpperCase();
    if (!/^[A-Z0-9]{1,6}$/.test(code)) err(400, 'VALIDATION', 'code: Codes are 1–6 capital letters/digits');
    if (codeExists(body.kind, code)) err(409, 'EXISTS', 'That code already exists.');
    S.codes.push({ kind: body.kind, code, label: body.label }); log('sku_code', `${body.kind}:${code}`, 'create'); return { ok: true };
  }
  if (p === '/admin/low-stock') return { threshold: LOW, variants: allVariants().filter(({ v }) => ['draft', 'published'].includes(v.status) && v.quantity <= LOW).map(({ v, p: pr }) => ({ ...adminVariant(v), product_name: pr.name })) };
  if (p === '/admin/customers') return { customers: S.users.filter((u) => u.role === 'customer').map((u) => ({ id: u.id, full_name: u.full_name, email: u.email, mobile: u.mobile,
    email_verified_at: u.email_verified ? u.created_at : null, mobile_verified_at: u.mobile_verified ? u.created_at : null, created_at: u.created_at })) };
  if (p === '/admin/change-log') return { entries: S.log };
  if (p === '/admin/enquiries' && method === 'GET') {   // same shape as the server: waiting = still New after 2 days
    const waiting = (e) => e.status === 'New' && Date.parse(e.created_at) < Date.now() - 2 * 864e5;
    const list = S.enquiries.map((e) => ({ ...e, waiting: waiting(e) }));
    return { statuses: ENQ_STATUSES, follow_up_days: 2, waiting_count: list.filter((e) => e.waiting).length, enquiries: list };
  }
  if ((m = M(/^\/admin\/enquiries\/([\w-]+)$/)) && method === 'PATCH') {
    const e = S.enquiries.find((x) => x.reference === m[1]); if (!e) err(404, 'NOT_FOUND', 'Enquiry not found.');
    if (body.status === undefined && body.notes === undefined) err(400, 'VALIDATION', 'Nothing to change');
    if (body.status !== undefined && !ENQ_STATUSES.includes(body.status)) err(400, 'VALIDATION', `Status must be one of: ${ENQ_STATUSES.join(', ')}`);
    if (body.notes !== undefined && body.notes.length > 2000) err(400, 'VALIDATION', 'Notes can be up to 2,000 characters');
    if (body.status !== undefined && body.status !== e.status) { log('enquiry', e.reference, 'status', { status: [e.status, body.status] }); e.status = body.status; }
    if (body.notes !== undefined) { const n = body.notes.trim() || null; if (n !== (e.notes || null)) log('enquiry', e.reference, 'notes', { notes: [e.notes ? 'had notes' : 'empty', n ? 'edited' : 'cleared'] }); e.notes = n; }
    return { ok: true, status: e.status, notes: e.notes || null };
  }
  if (p === '/admin/attention') return attentionDemo();
  if (p === '/admin/dashboard') return dashboardDemo(String(q.period || '30'));
  if (p === '/admin/sales' && method === 'GET') {
    const from = q.from || '0000', to = q.to || '9999';
    return { sales: S.sales.filter((s) => s.sold_on >= from && s.sold_on <= to), places: [...new Set(S.sales.map((s) => s.place).filter(Boolean))], owner: true };
  }
  if (p === '/admin/sales' && method === 'POST') {
    const lines = (body.lines || []).filter((l) => l.product_code);
    if (!body.sold_on || body.sold_on > dayStr(Date.now())) err(400, 'VALIDATION', 'The date cannot be in the future', [{ field: 'sold_on', message: 'The date cannot be in the future' }]);
    if (!lines.length) err(400, 'VALIDATION', 'Add at least one piece', [{ field: 'lines', message: 'Add at least one piece' }]);
    lines.forEach((l, i) => { if (!(Number(l.quantity) >= 1)) err(400, 'VALIDATION', 'At least 1 piece', [{ field: `lines.${i}.quantity`, message: 'At least 1 piece' }]); });
    return recordSalesDemo(lines.map((l) => ({ ...l, quantity: Number(l.quantity), sold_on: body.sold_on, place: body.place, buyer_name: body.buyer_name, buyer_phone: body.buyer_phone, note: body.note })), me() ? me().email : 'admin');
  }
  if ((m = M(/^\/admin\/sales\/([\w-]+)\/undo$/)) && method === 'POST') {
    const x = S.sales.find((s) => s.reference === m[1]); if (!x) err(404, 'NOT_FOUND', 'Sale not found.');
    if (x.undone) err(409, 'ALREADY_UNDONE', 'This sale was already undone.');
    const f = findV(x.product_code); if (f) f.v.quantity += x.stock_taken;
    x.undone = true; x.undone_at = now(); log('sale', x.reference, 'undo'); return { ok: true, stock_after: f ? f.v.quantity : null };
  }
  if ((m = M(/^\/admin\/sales\/([\w-]+)\/checked$/)) && method === 'POST') {
    const x = S.sales.find((s) => s.reference === m[1]); if (!x) err(404, 'NOT_FOUND', 'Sale not found.');
    x.short_checked = true; return { ok: true };
  }
  if (p === '/admin/sales/import') err(400, 'VALIDATION', 'Uploading sales from Excel works on the real website, not in this preview.');
  err(404, 'NOT_FOUND', 'Unknown API route.');
}

export async function api(path, { method = 'GET', body } = {}) {
  await new Promise((r) => setTimeout(r, 120 + Math.random() * 120)); // feel of a real network
  return clone(await route(method, path, body ? clone(body) : {}));
}
