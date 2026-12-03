// Wishlist (needs an account) and enquiries (WhatsApp / e-mail, with line totals and an estimated total).
const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const db = require('../db');
const config = require('../config');
const audit = require('../lib/audit');
const cat = require('../lib/catalogue');
const { rupees } = require('../lib/text');
const mailer = require('../lib/mailer');
const { requireLogin } = require('../middleware/auth');
const { normaliseMobile } = require('../lib/text');

const ENQUIRY_STATUSES = ['New', 'Contacted', 'Confirmed', 'Completed', 'Cancelled'];

const lineIn = z.object({
  product_code: z.string().trim().toUpperCase().regex(/^AAR-\d{3,}$/),
  quantity: z.number().int().min(1, 'Quantity must be at least 1').max(999),
  choices: z.record(z.string().max(40), z.string().max(40)).default({}),
});

// Published variant + its published product, or null.
function liveVariant(code) {
  return db.get().prepare(`SELECT v.*, p.name AS product_name, p.slug AS product_slug, p.extra_choices, p.status AS product_status, p.photo AS product_photo
    FROM variants v JOIN products p ON p.id=v.product_id WHERE v.product_code=?`).get(code) || null;
}
const isLive = (v) => v && v.status === 'published' && v.product_status === 'published';

// "Size 13\"" from {size:'13"'}; every extra choice the product defines must be given, with a listed value.
function choicesNote(v, choices) {
  const extra = cat.parse(v.extra_choices, []);
  const parts = [];
  for (const c of extra) {
    const val = choices[c.name];
    if (!val || !c.values.includes(val)) return { error: `Choose a ${c.name} (${c.values.join(' or ')}).` };
    parts.push(`${c.name[0].toUpperCase()}${c.name.slice(1)} ${val}`);
  }
  return { note: parts.join(', ') };
}

// "Tote Bag – Big · Zari edition" — product name plus the chosen options, as in the agreed sample message.
function describe(v, note) {
  const opts = Object.values(cat.parse(v.options, {}));
  const bits = opts.length ? opts : (v.details && v.details.toLowerCase() !== v.product_name.toLowerCase() ? [v.details] : []);
  if (note) bits.push(note);
  return bits.length ? `${v.product_name} – ${bits.join(' · ')}` : v.product_name;
}

function wishlistFor(userId) {
  const rows = db.get().prepare(`SELECT w.id, w.quantity, w.note, w.created_at, v.product_code FROM wishlist_items w
    JOIN variants v ON v.id=w.variant_id WHERE w.user_id=? ORDER BY w.id`).all(userId);
  return rows.map((r) => {
    const v = liveVariant(r.product_code);
    const live = isLive(v);
    return { id: r.id, quantity: r.quantity, note: r.note || null, available: live,
      product: { slug: v.product_slug, name: v.product_name, photo: v.product_photo ? `${config.basePath}/uploads/${v.product_photo}` : null },
      description: describe(v, r.note), variant: cat.variantPublic(v), line_total: live ? v.price * r.quantity : 0 };
  });
}

function reference() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (;;) {
    const r = 'AR-' + Array.from(crypto.randomBytes(6), (b) => abc[b % abc.length]).join('');
    if (!db.get().prepare(`SELECT 1 FROM enquiries WHERE reference=?`).get(r)) return r;
  }
}

function messageText(lines, user, ref, total, message) {
  const out = ['Hello Aarohi, I would like to enquire about:', ''];
  // every piece with its Product ID and SKU (owner, 3 Dec 2026: the ID goes with every WhatsApp message about a piece)
  lines.forEach((l, i) => { out.push(`${i + 1}. ${l.description}`); out.push(`   Product ID: ${l.product_code} · SKU: ${l.sku}`); out.push(`   ${l.quantity} × ${rupees(l.unit_price)} = ${rupees(l.line_total)}`); });
  out.push('', `Estimated total: ${rupees(total)}`, '', `Name: ${user.full_name}`);
  if (user.email) out.push(`Email: ${user.email}`);
  if (user.mobile) out.push(`Mobile: ${user.mobile}`);
  out.push(`Reference: ${ref}`);
  if (message) out.push('', `Note: ${message}`);
  return out.join('\n');
}

// The pieces of an enquiry, checked against the live catalogue (prices always come from the database, never from
// the browser). Returns { lines } or { status, error }.
function linesFrom(items) {
  const lines = [];
  for (const it of items) {
    const v = liveVariant(it.product_code);
    if (!isLive(v)) return { status: 404, error: { error: 'NOT_FOUND', message: `${it.product_code} is no longer available.` } };
    const c = choicesNote(v, it.choices);
    if (c.error) return { status: 400, error: { error: 'CHOICE_REQUIRED', message: c.error } };
    lines.push({ v, quantity: it.quantity, note: c.note });
  }
  return { lines };
}
const wishlistLines = (userId) => wishlistFor(userId).filter((i) => i.available)
  .map((i) => ({ v: liveVariant(i.variant.product_code), quantity: i.quantity, note: i.note }));

// Saves the enquiry, e-mails a receipt (when there is an e-mail address) and the team, and answers with the
// WhatsApp / e-mail links that carry the message. Shared by account enquiries and enquiries without an account.
function saveEnquiry(res, { actor, userId, who, channel, message, lines }) {
  if (!lines.length) return res.status(400).json({ error: 'EMPTY', message: 'Add at least one available item first.' });
  const priced = lines.map(({ v, quantity, note }) => ({ variant_id: v.id, product_code: v.product_code, sku: v.sku,
    description: describe(v, note), quantity, unit_price: v.price, line_total: v.price * quantity }));
  const total = priced.reduce((s, l) => s + l.line_total, 0);
  const ref = reference();
  const text = messageText(priced, who, ref, total, message);
  const d = db.get();
  d.transaction(() => {
    const info = d.prepare(`INSERT INTO enquiries (reference,user_id,channel,customer_name,customer_email,customer_mobile,message,estimated_total) VALUES (?,?,?,?,?,?,?,?)`)
      .run(ref, userId || null, channel, who.full_name, who.email || null, who.mobile || null, message || null, total);
    const ins = d.prepare(`INSERT INTO enquiry_lines (enquiry_id,variant_id,product_code,sku,description,quantity,unit_price,line_total) VALUES (?,?,?,?,?,?,?,?)`);
    for (const l of priced) ins.run(info.lastInsertRowid, l.variant_id, l.product_code, l.sku, l.description, l.quantity, l.unit_price, l.line_total);
  })();
  audit.log(actor || null, 'enquiry', ref, 'create', { total: [null, total], channel: [null, channel], account: [null, userId ? 'yes' : 'no'] });
  // receipt for the customer (if they gave an e-mail), alert for the team (printed to the server log until SMTP is set up)
  if (who.email) {
    mailer.send({ to: who.email, subject: `We received your Aarohi enquiry ${ref}`,
      text: `Hello ${who.full_name},\n\nThank you. We received your enquiry ${ref} and will reply to confirm availability, the final amount and delivery.\nThere is nothing to pay online.\n\n${text}\n\nAarohi — Dream School Foundation\nWhatsApp +${config.contact.whatsapp} · ${config.contact.email}` }).catch((e) => console.error('receipt mail failed', e.message));
  }
  mailer.send({ to: config.notifyEmail, subject: `New enquiry ${ref} — ${who.full_name}${userId ? '' : ' (no account)'} — ${rupees(total)}`, text })
    .catch((e) => console.error('team mail failed', e.message));
  return res.status(201).json({ reference: ref, estimated_total: total, lines: priced.map(({ variant_id, ...l }) => l), text,
    whatsapp_url: `https://wa.me/${config.contact.whatsapp}?text=${encodeURIComponent(text)}`,
    email_url: `mailto:${config.contact.email}?subject=${encodeURIComponent(`Aarohi enquiry ${ref}`)}&body=${encodeURIComponent(text)}` });
}

// Enquiry WITHOUT an account (owner, 17 Nov 2026): name + phone (+ optional e-mail for a copy) and consent.
// WhatsApp shows the team who is writing, so no SMS code is needed. A logged-in visitor may use it too (their
// account's enquiry list is used, and the enquiry is linked to the account).
const guestIn = z.object({
  channel: z.enum(['whatsapp', 'email']),
  source: z.enum(['wishlist', 'items']).default('items'),
  items: z.array(lineIn).max(100).default([]),
  name: z.string().trim().min(2, 'Enter your name').max(100),
  mobile: z.string().min(1, 'Enter your phone number'),
  email: z.string().trim().toLowerCase().email('Enter a valid e-mail address').max(200).optional().or(z.literal('')).default(''),
  message: z.string().trim().max(500).optional(),
  consent: z.literal(true, { error: 'Please agree to the privacy policy so we can reply' }),
  website: z.string().max(0).optional(),     // honeypot: real visitors never fill this hidden field
});

module.exports = function customerRoutes(limits) {
  const r = express.Router();
  r.get('/wishlist', requireLogin, (req, res) => res.json({ items: wishlistFor(req.user.id) }));

  r.post('/wishlist', requireLogin, (req, res) => {
    const p = lineIn.safeParse(req.body || {});
    if (!p.success) return res.status(400).json({ error: 'VALIDATION', message: p.error.issues[0].message });
    const v = liveVariant(p.data.product_code);
    if (!isLive(v)) return res.status(404).json({ error: 'NOT_FOUND', message: 'This item is no longer available.' });
    const c = choicesNote(v, p.data.choices);
    if (c.error) return res.status(400).json({ error: 'CHOICE_REQUIRED', message: c.error });
    const d = db.get();
    const existing = d.prepare(`SELECT * FROM wishlist_items WHERE user_id=? AND variant_id=? AND note=?`).get(req.user.id, v.id, c.note);
    if (existing) d.prepare(`UPDATE wishlist_items SET quantity=MIN(999, quantity+?) WHERE id=?`).run(p.data.quantity, existing.id);
    else {
      const n = d.prepare(`SELECT COUNT(*) n FROM wishlist_items WHERE user_id=?`).get(req.user.id).n;
      if (n >= 100) return res.status(400).json({ error: 'WISHLIST_FULL', message: 'Your wishlist is full (100 items).' });
      d.prepare(`INSERT INTO wishlist_items (user_id,variant_id,quantity,note) VALUES (?,?,?,?)`).run(req.user.id, v.id, p.data.quantity, c.note);
    }
    res.status(201).json({ items: wishlistFor(req.user.id) });
  });

  r.patch('/wishlist/:id', requireLogin, (req, res) => {
    const q = z.number().int().min(1).max(999).safeParse(req.body && req.body.quantity);
    if (!q.success) return res.status(400).json({ error: 'VALIDATION', message: 'Quantity must be between 1 and 999.' });
    const info = db.get().prepare(`UPDATE wishlist_items SET quantity=? WHERE id=? AND user_id=?`).run(q.data, Number(req.params.id), req.user.id);
    if (!info.changes) return res.status(404).json({ error: 'NOT_FOUND', message: 'Item not found.' });
    res.json({ items: wishlistFor(req.user.id) });
  });

  r.delete('/wishlist/:id', requireLogin, (req, res) => {
    db.get().prepare(`DELETE FROM wishlist_items WHERE id=? AND user_id=?`).run(Number(req.params.id), req.user.id);
    res.json({ items: wishlistFor(req.user.id) });
  });

  // Creates the enquiry record and returns the WhatsApp / e-mail links that carry the message.
  r.post('/enquiries', requireLogin, limits.enquiry, (req, res) => {
    const p = z.object({
      channel: z.enum(['whatsapp', 'email']),
      source: z.enum(['wishlist', 'items']).default('items'),
      items: z.array(lineIn).max(100).default([]),
      message: z.string().trim().max(500).optional(),
    }).safeParse(req.body || {});
    if (!p.success) return res.status(400).json({ error: 'VALIDATION', message: p.error.issues[0].message });
    const u = req.user;
    const needEmail = config.enquiryVerification === 'email+mobile', needMobile = config.enquiryVerification !== 'none';
    if ((needMobile && !u.mobile_verified_at) || (needEmail && !u.email_verified_at)) {
      return res.status(403).json({ error: 'VERIFY_REQUIRED', message: needEmail ? 'Please confirm your e-mail and mobile number before sending an enquiry.' : 'Please confirm your mobile number before sending an enquiry.',
        need_email: needEmail, need_mobile: needMobile,
        email_verified: !!u.email_verified_at, mobile_verified: !!u.mobile_verified_at });
    }
    const got = p.data.source === 'wishlist' ? { lines: wishlistLines(u.id) } : linesFrom(p.data.items);
    if (got.error) return res.status(got.status).json(got.error);
    saveEnquiry(res, { actor: u, userId: u.id, who: { full_name: u.full_name, email: u.email, mobile: u.mobile },
      channel: p.data.channel, message: p.data.message, lines: got.lines });
  });

  r.post('/enquiries/guest', limits.enquiry, (req, res) => {
    const p = guestIn.safeParse(req.body || {});
    if (!p.success) {
      const i = p.error.issues;
      if (i.some((x) => x.path[0] === 'website')) return res.status(201).json({ reference: 'AR-OK' });   // quietly drop bots
      return res.status(400).json({ error: 'VALIDATION', message: i[0].message, fields: i.map((x) => ({ field: x.path.join('.'), message: x.message })) });
    }
    const b = p.data;
    const mobile = normaliseMobile(b.mobile);
    if (!mobile) return res.status(400).json({ error: 'VALIDATION', message: 'Enter a valid phone number.', fields: [{ field: 'mobile', message: 'Enter a valid phone number (10 digits, or +country code).' }] });
    const u = req.user && req.user.role === 'customer' ? req.user : null;
    const got = b.source === 'wishlist' && u ? { lines: wishlistLines(u.id) } : linesFrom(b.items);
    if (got.error) return res.status(got.status).json(got.error);
    return saveEnquiry(res, { actor: u, userId: u ? u.id : null, who: { full_name: b.name, email: b.email || null, mobile },
      channel: b.channel, message: b.message, lines: got.lines });
  });

  r.get('/enquiries', requireLogin, (req, res) => {
    const d = db.get();
    const rows = d.prepare(`SELECT * FROM enquiries WHERE user_id=? ORDER BY id DESC LIMIT 100`).all(req.user.id);
    const ls = d.prepare(`SELECT product_code,sku,description,quantity,unit_price,line_total FROM enquiry_lines WHERE enquiry_id=? ORDER BY id`);
    res.json({ enquiries: rows.map((e) => ({ reference: e.reference, channel: e.channel, status: e.status, estimated_total: e.estimated_total, created_at: e.created_at, lines: ls.all(e.id) })) });
  });

  return r;
};

// Admin side of enquiries, mounted under /api/admin.
module.exports.adminEnquiries = function adminEnquiries() {
  const r = express.Router();
  r.get('/enquiries', (req, res) => {
    const d = db.get();
    const st = ENQUIRY_STATUSES.includes(req.query.status) ? req.query.status : null;
    const rows = d.prepare(`SELECT * FROM enquiries ${st ? 'WHERE status=?' : ''} ORDER BY id DESC LIMIT 500`).all(...(st ? [st] : []));
    const ls = d.prepare(`SELECT product_code,sku,description,quantity,unit_price,line_total FROM enquiry_lines WHERE enquiry_id=? ORDER BY id`);
    // "Waiting for a reply": still New after ENQUIRY_FOLLOW_UP_DAYS days.
    const days = config.enquiryFollowUpDays, cutoff = Date.now() - days * 864e5;
    const waiting = (e) => e.status === 'New' && Date.parse(e.created_at) < cutoff;
    const list = rows.map((e) => ({ ...e, waiting: waiting(e), lines: ls.all(e.id) }));
    const waitingCount = st && st !== 'New' ? 0 : d.prepare(`SELECT created_at FROM enquiries WHERE status='New'`).all().filter((e) => Date.parse(e.created_at) < cutoff).length;
    res.json({ statuses: ENQUIRY_STATUSES, follow_up_days: days, waiting_count: waitingCount, enquiries: list });
  });
  // Status and/or the team's notes. Notes are team-only (never shown to the customer); the change log records that
  // they changed, not what they say.
  const patchIn = z.object({
    status: z.enum(ENQUIRY_STATUSES, { error: `Status must be one of: ${ENQUIRY_STATUSES.join(', ')}` }).optional(),
    notes: z.string().max(2000, 'Notes can be up to 2,000 characters').optional(),
  }).refine((b) => b.status !== undefined || b.notes !== undefined, { error: 'Nothing to change' });
  r.patch('/enquiries/:ref', (req, res) => {
    const p = patchIn.safeParse(req.body || {});
    if (!p.success) { const i = p.error.issues; return res.status(400).json({ error: 'VALIDATION', message: i[0].message, fields: i.map((x) => ({ field: x.path.join('.'), message: x.message })) }); }
    const d = db.get();
    const e = d.prepare(`SELECT * FROM enquiries WHERE reference=?`).get(req.params.ref);
    if (!e) return res.status(404).json({ error: 'NOT_FOUND', message: 'Enquiry not found.' });
    const status = p.data.status ?? e.status;
    const notes = p.data.notes === undefined ? e.notes : (p.data.notes.trim() || null);
    d.prepare(`UPDATE enquiries SET status=?, notes=?, updated_at=? WHERE id=?`).run(status, notes, db.now(), e.id);
    if (status !== e.status) audit.log(req.user, 'enquiry', e.reference, 'status', { status: [e.status, status] });
    if (notes !== e.notes) audit.log(req.user, 'enquiry', e.reference, 'notes', { notes: [e.notes ? 'had notes' : 'empty', notes ? 'edited' : 'cleared'] });
    res.json({ ok: true, status, notes });
  });
  return r;
};
module.exports.ENQUIRY_STATUSES = ENQUIRY_STATUSES;
