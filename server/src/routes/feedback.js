// Customer feedback. Customers (logged in) send a rating and a few words; nothing is public until the Aarohi team
// approves it. The team can also add feedback received on WhatsApp, by e-mail or in person (with permission).
const express = require('express');
const { z } = require('zod');
const db = require('../db');
const config = require('../config');
const audit = require('../lib/audit');
const mailer = require('../lib/mailer');
const { requireLogin } = require('../middleware/auth');

const SOURCES = ['website', 'whatsapp', 'email', 'in person'];
const base = {
  rating: z.coerce.number().int().min(1, 'Choose a rating').max(5),
  text: z.string().trim().min(10, 'Please write at least a few words (10 characters)').max(600, 'Please keep it under 600 characters'),
  display_name: z.string().trim().min(2, 'Enter the name to show').max(40),
  city: z.string().trim().max(40).optional().default(''),
  product_slug: z.string().trim().max(120).optional().default(''),
};
const productName = (slug) => (slug ? (db.get().prepare(`SELECT name FROM products WHERE slug=?`).get(slug) || {}).name || null : null);
const pub = (f) => ({ id: f.id, display_name: f.display_name, city: f.city, rating: f.rating, text: f.text,
  product_slug: f.product_slug, product_name: productName(f.product_slug), month: f.created_at.slice(0, 7), source: f.source });

module.exports = function feedbackRoutes(limits) {
  const r = express.Router();

  // approved feedback, newest first; ?product=slug for one product
  r.get('/feedback', (req, res) => {
    const slug = req.query.product ? String(req.query.product) : null;
    const rows = db.get().prepare(`SELECT * FROM feedback WHERE status='approved' ${slug ? 'AND product_slug=?' : ''} ORDER BY COALESCE(reviewed_at, created_at) DESC LIMIT 60`)
      .all(...(slug ? [slug] : []));
    const all = db.get().prepare(`SELECT COUNT(*) n, AVG(rating) avg FROM feedback WHERE status='approved' ${slug ? 'AND product_slug=?' : ''}`).get(...(slug ? [slug] : []));
    res.json({ feedback: rows.map(pub), count: all.n, average: all.n ? Math.round(all.avg * 10) / 10 : null });
  });

  r.post('/feedback', requireLogin, limits.enquiry, (req, res) => {
    const p = z.object({ ...base, consent_publish: z.literal(true, { errorMap: () => ({ message: 'Please agree that we may show your feedback' }) }) }).safeParse(req.body || {});
    if (!p.success) return res.status(400).json({ error: 'VALIDATION', message: p.error.issues[0].message, fields: p.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })) });
    const b = p.data, u = req.user;
    if (u.role !== 'customer') return res.status(403).json({ error: 'FORBIDDEN', message: 'Admins add feedback in the admin area.' });
    if (b.product_slug && !productName(b.product_slug)) return res.status(400).json({ error: 'VALIDATION', message: 'Unknown product.' });
    const pending = db.get().prepare(`SELECT COUNT(*) n FROM feedback WHERE user_id=? AND status='pending'`).get(u.id).n;
    if (pending >= 3) return res.status(429).json({ error: 'TOO_MANY', message: 'Thank you! Your earlier feedback is still waiting for review.' });
    const info = db.get().prepare(`INSERT INTO feedback (user_id,display_name,city,rating,text,product_slug,source) VALUES (?,?,?,?,?,?,'website')`)
      .run(u.id, b.display_name, b.city || null, b.rating, b.text, b.product_slug || null);
    audit.log(u, 'feedback', info.lastInsertRowid, 'create', { rating: [null, b.rating] });
    mailer.send({ to: config.notifyEmail, subject: `New feedback to review (${b.rating}★) — ${b.display_name}`,
      text: `${b.text}\n\n${b.product_slug ? 'Product: ' + productName(b.product_slug) + '\n' : ''}Approve or hide it in Admin → Feedback.` }).catch((e) => console.error('feedback mail failed', e.message));
    res.status(201).json({ ok: true, status: 'pending' });
  });
  return r;
};

module.exports.admin = function feedbackAdmin() {
  const r = express.Router();
  r.get('/feedback', (req, res) => {
    const rows = db.get().prepare(`SELECT f.*, u.email AS user_email FROM feedback f LEFT JOIN users u ON u.id=f.user_id
      ORDER BY CASE f.status WHEN 'pending' THEN 0 ELSE 1 END, f.id DESC LIMIT 500`).all();
    res.json({ feedback: rows.map((f) => ({ ...pub(f), status: f.status, created_at: f.created_at, user_email: f.user_email, reviewed_by: f.reviewed_by })) });
  });
  r.patch('/feedback/:id', (req, res) => {
    const p = z.object({ status: z.enum(['pending', 'approved', 'hidden']) }).safeParse(req.body || {});
    if (!p.success) return res.status(400).json({ error: 'VALIDATION', message: 'Status must be pending, approved or hidden.' });
    const row = db.get().prepare(`SELECT * FROM feedback WHERE id=?`).get(Number(req.params.id));
    if (!row) return res.status(404).json({ error: 'NOT_FOUND', message: 'Feedback not found.' });
    db.get().prepare(`UPDATE feedback SET status=?, reviewed_at=?, reviewed_by=? WHERE id=?`).run(p.data.status, db.now(), req.user.email, row.id);
    audit.log(req.user, 'feedback', row.id, 'status', { status: [row.status, p.data.status] });
    res.json({ ok: true, status: p.data.status });
  });
  // feedback received outside the website (only with the customer's permission to show it)
  r.post('/feedback', (req, res) => {
    const p = z.object({ ...base, source: z.enum(SOURCES).default('whatsapp'),
      permission: z.literal(true, { errorMap: () => ({ message: 'Confirm the customer agreed that it may be shown' }) }) }).safeParse(req.body || {});
    if (!p.success) return res.status(400).json({ error: 'VALIDATION', message: p.error.issues[0].message });
    const b = p.data;
    if (b.product_slug && !productName(b.product_slug)) return res.status(400).json({ error: 'VALIDATION', message: 'Unknown product.' });
    const info = db.get().prepare(`INSERT INTO feedback (display_name,city,rating,text,product_slug,source,status,reviewed_at,reviewed_by) VALUES (?,?,?,?,?,?,'approved',?,?)`)
      .run(b.display_name, b.city || null, b.rating, b.text, b.product_slug || null, b.source, db.now(), req.user.email);
    audit.log(req.user, 'feedback', info.lastInsertRowid, 'create', { source: [null, b.source] });
    res.status(201).json({ ok: true, id: info.lastInsertRowid });
  });
  return r;
};
