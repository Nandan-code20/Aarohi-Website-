// Bulk and corporate requests: a short form anyone can send (company gifting, events). Stored, acknowledged by
// e-mail, and passed to the team. Admin can list them and set a status.
const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const db = require('../db');
const config = require('../config');
const audit = require('../lib/audit');
const mailer = require('../lib/mailer');
const { normaliseMobile } = require('../lib/text');

const STATUSES = ['New', 'Contacted', 'Quoted', 'Confirmed', 'Completed', 'Cancelled'];
const ref = () => 'AB-' + Array.from(crypto.randomBytes(6), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');

const bulkIn = z.object({
  organisation: z.string().trim().max(120).optional().default(''),
  contact_name: z.string().trim().min(2, 'Enter your name').max(100),
  email: z.string().trim().toLowerCase().email('Enter a valid e-mail address').max(200),
  mobile: z.string().min(1, 'Enter your mobile number'),
  products: z.string().trim().min(2, 'Tell us which pieces you are interested in').max(500),
  quantity: z.coerce.number().int('Enter a whole number').min(1, 'Enter how many pieces').max(100000),
  budget: z.string().trim().max(100).optional().default(''),
  needed_by: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')).default(''),
  customisation: z.string().trim().max(500).optional().default(''),
  message: z.string().trim().max(1000).optional().default(''),
  consent: z.literal(true, { errorMap: () => ({ message: 'Please agree to the privacy policy so we can reply' }) }),
  website: z.string().max(0).optional(),     // honeypot: real visitors never fill this hidden field
});

module.exports = function bulkRoutes(limits) {
  const r = express.Router();
  r.post('/bulk-enquiries', limits.enquiry, async (req, res, next) => {
    try {
      const p = bulkIn.safeParse(req.body || {});
      if (!p.success) {
        const i = p.error.issues;
        if (i.some((x) => x.path[0] === 'website')) return res.status(201).json({ reference: 'AB-OK' }); // quietly drop bots
        return res.status(400).json({ error: 'VALIDATION', message: i[0].message, fields: i.map((x) => ({ field: x.path.join('.'), message: x.message })) });
      }
      const b = p.data;
      const mobile = normaliseMobile(b.mobile);
      if (!mobile) return res.status(400).json({ error: 'VALIDATION', message: 'Enter a valid mobile number.', fields: [{ field: 'mobile', message: 'Enter a valid mobile number (10 digits, or +country code).' }] });
      if (b.needed_by && new Date(b.needed_by + 'T23:59:59Z') < new Date()) return res.status(400).json({ error: 'VALIDATION', message: 'The date needed is in the past.', fields: [{ field: 'needed_by', message: 'Choose a future date' }] });
      const reference = ref();
      db.get().prepare(`INSERT INTO bulk_enquiries (reference,organisation,contact_name,email,mobile,products,quantity,budget,needed_by,customisation,message) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
        .run(reference, b.organisation || null, b.contact_name, b.email, mobile, b.products, b.quantity, b.budget || null, b.needed_by || null, b.customisation || null, b.message || null);
      audit.log(null, 'bulk_enquiry', reference, 'create', { quantity: [null, b.quantity] });
      const summary = [`Reference: ${reference}`, b.organisation && `Organisation: ${b.organisation}`, `Name: ${b.contact_name}`, `E-mail: ${b.email}`, `Mobile: ${mobile}`,
        `Interested in: ${b.products}`, `Quantity: ${b.quantity}`, b.budget && `Budget: ${b.budget}`, b.needed_by && `Needed by: ${b.needed_by}`,
        b.customisation && `Customisation: ${b.customisation}`, b.message && `Message: ${b.message}`].filter(Boolean).join('\n');
      mailer.send({ to: b.email, subject: `We received your Aarohi bulk request ${reference}`,
        text: `Hello ${b.contact_name},\n\nThank you for your interest in Aarohi. We will reply with availability, prices and timelines.\n\n${summary}\n\nAarohi — Dream School Foundation\nWhatsApp +${config.contact.whatsapp} · ${config.contact.email}` }).catch((e) => console.error('bulk receipt failed', e.message));
      mailer.send({ to: config.notifyEmail, subject: `New bulk request ${reference} — ${b.organisation || b.contact_name} — ${b.quantity} pcs`, text: summary })
        .catch((e) => console.error('bulk team mail failed', e.message));
      const wa = `Hello Aarohi, I sent a bulk request (${reference}) for about ${b.quantity} pieces: ${b.products}.`;
      res.status(201).json({ reference, whatsapp_url: `https://wa.me/${config.contact.whatsapp}?text=${encodeURIComponent(wa)}` });
    } catch (e) { next(e); }
  });
  return r;
};

module.exports.admin = function bulkAdmin() {
  const r = express.Router();
  r.get('/bulk-enquiries', (req, res) => res.json({ statuses: STATUSES, requests: db.get().prepare(`SELECT * FROM bulk_enquiries ORDER BY id DESC LIMIT 500`).all() }));
  r.patch('/bulk-enquiries/:ref', (req, res) => {
    const s = z.enum(STATUSES).safeParse(req.body && req.body.status);
    if (!s.success) return res.status(400).json({ error: 'VALIDATION', message: `Status must be one of: ${STATUSES.join(', ')}` });
    const row = db.get().prepare(`SELECT * FROM bulk_enquiries WHERE reference=?`).get(req.params.ref);
    if (!row) return res.status(404).json({ error: 'NOT_FOUND', message: 'Request not found.' });
    db.get().prepare(`UPDATE bulk_enquiries SET status=?, updated_at=? WHERE id=?`).run(s.data, db.now(), row.id);
    audit.log(req.user, 'bulk_enquiry', row.reference, 'status', { status: [row.status, s.data] });
    res.json({ ok: true, status: s.data });
  });
  return r;
};
