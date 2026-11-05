// Custom orders: a piece made to the customer's own idea (size, colours, fabric, quantity, date, budget, a reference
// picture). Anyone can send one, no account needed. Same pattern as bulk requests (routes/bulk.js): stored with a
// reference, receipt e-mailed to the sender, alert (with the picture attached) to the team, status set in Admin.
// The reference picture is private: saved outside the public uploads folder and shown only to admins.
const fs = require('fs');
const path = require('path');
const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const db = require('../db');
const config = require('../config');
const audit = require('../lib/audit');
const mailer = require('../lib/mailer');
const { normaliseMobile } = require('../lib/text');

const STATUSES = ['New', 'Contacted', 'Quoted', 'Confirmed', 'In progress', 'Completed', 'Cancelled'];
// What people can ask for; "Something else" lets them describe anything (notes).
const PRODUCT_TYPES = ['Tote bag', 'Sling bag', 'Laptop or tab sleeve', 'Pouch or purse', 'Travel kit', 'Diary or file folder',
  'Table linen', 'Festive décor (diya, thorana)', 'Gift set', 'Something else'];
const MAX_IMAGE = 5 * 1024 * 1024;
const dir = () => path.join(config.privateDir, 'custom-orders');
const ref = () => 'CO-' + Array.from(crypto.randomBytes(6), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');

const customIn = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(100),
  mobile: z.string().min(1, 'Enter your phone number'),
  email: z.string().trim().toLowerCase().email('Enter a valid e-mail address').max(200),
  product_type: z.enum(PRODUCT_TYPES, { errorMap: () => ({ message: 'Choose what you would like made' }) }),
  size: z.string().trim().max(120).optional().default(''),
  colours_fabric: z.string().trim().max(300).optional().default(''),
  quantity: z.coerce.number().int('Enter a whole number').min(1, 'Enter how many pieces').max(10000, 'For more than 10,000 pieces, please write to us'),
  needed_by: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')).default(''),
  budget: z.string().trim().max(100).optional().default(''),
  notes: z.string().trim().max(1500).optional().default(''),
  image: z.string().max(8 * 1024 * 1024).optional().or(z.literal('')).default(''),   // data:image/...;base64,...
  consent: z.literal(true, { errorMap: () => ({ message: 'Please agree to the privacy policy so we can reply' }) }),
  website: z.string().max(0).optional(),     // honeypot
});

const fieldError = (res, field, message) => res.status(400).json({ error: 'VALIDATION', message, fields: [{ field, message }] });

// JPEG, PNG or WebP up to 5 MB → WebP, longest side 1600 px; sharp drops the photo data (EXIF, GPS) on re-encoding.
async function saveImage(dataUrl, reference) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) throw Object.assign(new Error('The reference picture must be a JPEG, PNG or WebP image.'), { status: 400 });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > MAX_IMAGE) throw Object.assign(new Error('The reference picture can be up to 5 MB.'), { status: 400 });
  let out;
  try {
    out = await require('sharp')(buf, { limitInputPixels: 60e6 }).rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  } catch { throw Object.assign(new Error('That file is not a readable picture.'), { status: 400 }); }
  fs.mkdirSync(dir(), { recursive: true });
  const name = `${reference}-${crypto.randomBytes(4).toString('hex')}.webp`;
  fs.writeFileSync(path.join(dir(), name), out);
  return { name, buffer: out };
}

module.exports = function customRoutes(limits) {
  const r = express.Router();
  r.get('/custom-orders/options', (req, res) => res.json({ product_types: PRODUCT_TYPES }));
  r.post('/custom-orders', limits.enquiry, async (req, res, next) => {
    try {
      const p = customIn.safeParse(req.body || {});
      if (!p.success) {
        const i = p.error.issues;
        if (i.some((x) => x.path[0] === 'website')) return res.status(201).json({ reference: 'CO-OK' }); // quietly drop bots
        return res.status(400).json({ error: 'VALIDATION', message: i[0].message, fields: i.map((x) => ({ field: x.path.join('.'), message: x.message })) });
      }
      const b = p.data;
      const mobile = normaliseMobile(b.mobile);
      if (!mobile) return fieldError(res, 'mobile', 'Enter a valid phone number (10 digits, or +country code).');
      if (b.needed_by && new Date(b.needed_by + 'T23:59:59Z') < new Date()) return fieldError(res, 'needed_by', 'Choose a future date');
      const reference = ref();
      let img = null;
      if (b.image) {
        try { img = await saveImage(b.image, reference); } catch (e) { if (e.status) return fieldError(res, 'image', e.message); throw e; }
      }
      db.get().prepare(`INSERT INTO custom_orders (reference,name,email,mobile,product_type,size,colours_fabric,quantity,needed_by,budget,notes,image)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(reference, b.name, b.email, mobile, b.product_type, b.size || null, b.colours_fabric || null,
        b.quantity, b.needed_by || null, b.budget || null, b.notes || null, img ? img.name : null);
      audit.log(null, 'custom_order', reference, 'create', { quantity: [null, b.quantity] });
      const summary = [`Reference: ${reference}`, `Name: ${b.name}`, `E-mail: ${b.email}`, `Phone: ${mobile}`, `Product: ${b.product_type}`,
        b.size && `Size: ${b.size}`, b.colours_fabric && `Colours / fabric: ${b.colours_fabric}`, `Quantity: ${b.quantity}`,
        b.needed_by && `Needed by: ${b.needed_by}`, b.budget && `Budget: ${b.budget}`, b.notes && `Notes: ${b.notes}`,
        `Reference picture: ${img ? 'yes' : 'none'}`].filter(Boolean).join('\n');
      mailer.send({ to: b.email, subject: `We received your Aarohi custom order request ${reference}`,
        text: `Hello ${b.name},\n\nThank you for asking Aarohi to make something for you. The artisans will look at your idea and we will reply with what is possible, the price and the time it takes. Nothing is confirmed or paid until you agree.\n\n${summary}\n\nAarohi — Dream School Foundation\nWhatsApp +${config.contact.whatsapp} · ${config.contact.email}` })
        .catch((e) => console.error('custom order receipt failed', e.message));
      mailer.send({ to: config.notifyEmail, subject: `New custom order ${reference} — ${b.product_type} × ${b.quantity} — ${b.name}`,
        text: `${summary}\n\nOpen it in Admin → Custom orders: ${config.appUrl}/admin`,
        attachments: img ? [{ filename: `${reference}.webp`, content: img.buffer, contentType: 'image/webp' }] : undefined })
        .catch((e) => console.error('custom order team mail failed', e.message));
      const wa = `Hello Aarohi, I sent a custom order request (${reference}): ${b.product_type} × ${b.quantity}.`;
      res.status(201).json({ reference, whatsapp_url: `https://wa.me/${config.contact.whatsapp}?text=${encodeURIComponent(wa)}` });
    } catch (e) { next(e); }
  });
  return r;
};

module.exports.admin = function customAdmin() {
  const r = express.Router();
  r.get('/custom-orders', (req, res) => res.json({ statuses: STATUSES, orders: db.get().prepare(`SELECT * FROM custom_orders ORDER BY id DESC LIMIT 500`).all()
    .map((o) => ({ ...o, image: undefined, has_image: !!o.image })) }));
  r.get('/custom-orders/:ref/image', (req, res) => {
    const row = db.get().prepare(`SELECT image FROM custom_orders WHERE reference=?`).get(req.params.ref);
    if (!row || !row.image) return res.status(404).json({ error: 'NOT_FOUND', message: 'No picture for this request.' });
    res.set('Cache-Control', 'private, no-store');
    res.type('image/webp').sendFile(path.join(dir(), path.basename(row.image)));
  });
  r.patch('/custom-orders/:ref', (req, res) => {
    const s = z.enum(STATUSES).safeParse(req.body && req.body.status);
    if (!s.success) return res.status(400).json({ error: 'VALIDATION', message: `Status must be one of: ${STATUSES.join(', ')}` });
    const row = db.get().prepare(`SELECT * FROM custom_orders WHERE reference=?`).get(req.params.ref);
    if (!row) return res.status(404).json({ error: 'NOT_FOUND', message: 'Request not found.' });
    db.get().prepare(`UPDATE custom_orders SET status=?, updated_at=? WHERE id=?`).run(s.data, db.now(), row.id);
    audit.log(req.user, 'custom_order', row.reference, 'status', { status: [row.status, s.data] });
    res.json({ ok: true, status: s.data });
  });
  return r;
};
module.exports.STATUSES = STATUSES;
module.exports.PRODUCT_TYPES = PRODUCT_TYPES;
