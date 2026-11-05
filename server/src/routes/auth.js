// Customer registration / login, e-mail verification, password reset, mobile OTP.
const express = require('express');
const { z } = require('zod');
const db = require('../db');
const config = require('../config');
const mailer = require('../lib/mailer');
const sms = require('../lib/sms');
const audit = require('../lib/audit');
const { randomToken, sha256, hashPassword, checkPassword, otpCode } = require('../lib/security');
const { normaliseMobile } = require('../lib/text');
const { createSession, destroySession, destroyAllSessions, requireLogin } = require('../middleware/auth');

const MAX_FAILED = 5, LOCK_MINUTES = 15;
const OTP_MINUTES = 10, OTP_MAX_ATTEMPTS = 5;

const password = z.string().min(8, 'Password must be at least 8 characters').max(128)
  .refine((s) => /[A-Za-z]/.test(s) && /\d/.test(s), 'Password must contain a letter and a number');
const email = z.string().trim().toLowerCase().email('Enter a valid e-mail address').max(200);
const dob = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date of birth must be YYYY-MM-DD')
  .refine((s) => { const d = new Date(s + 'T00:00:00Z'); return !isNaN(d) && d < new Date() && d.getUTCFullYear() > 1900; }, 'Enter a real date of birth');

function publicUser(u) {
  return { id: u.id, role: u.role, full_name: u.full_name, email: u.email, mobile: u.mobile, date_of_birth: u.date_of_birth,
    email_verified: !!u.email_verified_at, mobile_verified: !!u.mobile_verified_at, must_change_password: !!u.must_change_password,
    staff_role: u.role === 'admin' ? (u.staff_role || 'owner') : null };
}
const fresh = (id) => db.get().prepare(`SELECT * FROM users WHERE id=?`).get(id);
let _dummy; const dummyHash = async () => (_dummy ||= await hashPassword('not-a-real-password-1'));
const later = (min) => new Date(Date.now() + min * 60000).toISOString();

function issueToken(userId, purpose, minutes) {
  const t = randomToken(32);
  db.get().prepare(`UPDATE user_tokens SET used_at=? WHERE user_id=? AND purpose=? AND used_at IS NULL`).run(db.now(), userId, purpose);
  db.get().prepare(`INSERT INTO user_tokens (token_hash,user_id,purpose,expires_at) VALUES (?,?,?,?)`).run(sha256(t), userId, purpose, later(minutes));
  return t;
}
function consumeToken(token, purpose) {
  const row = db.get().prepare(`SELECT * FROM user_tokens WHERE token_hash=? AND purpose=?`).get(sha256(token || ''), purpose);
  if (!row || row.used_at || row.expires_at < db.now()) return null;
  db.get().prepare(`UPDATE user_tokens SET used_at=? WHERE token_hash=?`).run(db.now(), row.token_hash);
  return row.user_id;
}
async function sendVerificationEmail(u) {
  const t = issueToken(u.id, 'verify_email', 48 * 60);
  await mailer.send({ to: u.email, subject: 'Confirm your e-mail for Aarohi',
    text: `Hello ${u.full_name},\n\nPlease confirm your e-mail address by opening this link (valid for 48 hours):\n${config.appUrl}/verify-email?token=${t}\n\nIf you did not create an Aarohi account, ignore this e-mail.\n\nAarohi — Dream School Foundation` });
}

function validation(res, err) {
  return res.status(400).json({ error: 'VALIDATION', message: err.issues[0].message, fields: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })) });
}

module.exports = function authRoutes(limits) {
  const r = express.Router();

  r.get('/me', (req, res) => res.json({ user: req.user ? publicUser(req.user) : null, csrfToken: req.csrfToken }));

  r.post('/register', limits.register, async (req, res, next) => {
    try {
      const parsed = z.object({
        full_name: z.string().trim().min(2, 'Enter your full name').max(100),
        email, mobile: z.string().min(1, 'Enter your mobile number'),
        date_of_birth: dob.optional().or(z.literal('')).transform((v) => v || null),
        password,
        consent: z.literal(true, { errorMap: () => ({ message: 'Please agree to the privacy policy to create an account' }) }),
      }).safeParse(req.body || {});
      if (!parsed.success) return validation(res, parsed.error);
      const b = parsed.data;
      const mobile = normaliseMobile(b.mobile);
      if (!mobile) return res.status(400).json({ error: 'VALIDATION', message: 'Enter a valid mobile number (10 digits, or +country code).', fields: [{ field: 'mobile', message: 'Invalid mobile number' }] });
      const d = db.get();
      if (d.prepare(`SELECT 1 FROM users WHERE email=?`).get(b.email)) return res.status(409).json({ error: 'EMAIL_TAKEN', message: 'An account with this e-mail already exists. Try logging in.' });
      if (d.prepare(`SELECT 1 FROM users WHERE mobile=?`).get(mobile)) return res.status(409).json({ error: 'MOBILE_TAKEN', message: 'This mobile number is already registered.' });
      const info = d.prepare(`INSERT INTO users (role,full_name,email,mobile,date_of_birth,password_hash,consent_at) VALUES ('customer',?,?,?,?,?,?)`)
        .run(b.full_name, b.email, mobile, b.date_of_birth, await hashPassword(b.password), db.now());
      const u = fresh(info.lastInsertRowid);
      audit.log(u, 'user', u.id, 'register', null);
      await sendVerificationEmail(u);
      const csrfToken = createSession(req, res, u.id);
      res.status(201).json({ user: publicUser(u), csrfToken });
    } catch (e) { next(e); }
  });

  r.post('/login', limits.login, async (req, res, next) => {
    try {
      const parsed = z.object({ email, password: z.string().min(1).max(128) }).safeParse(req.body || {});
      if (!parsed.success) return res.status(400).json({ error: 'VALIDATION', message: 'Enter your e-mail and password.' });
      const d = db.get();
      const u = d.prepare(`SELECT * FROM users WHERE email=?`).get(parsed.data.email);
      const bad = () => res.status(401).json({ error: 'BAD_LOGIN', message: 'E-mail or password is incorrect.' });
      if (!u || u.is_disabled) { await checkPassword('x', await dummyHash()); return bad(); } // same timing as a real check
      if (u.locked_until && u.locked_until > db.now()) return res.status(429).json({ error: 'LOCKED', message: `Too many failed attempts. Try again in ${LOCK_MINUTES} minutes or reset your password.` });
      if (!(await checkPassword(parsed.data.password, u.password_hash))) {
        const n = u.failed_logins + 1;
        d.prepare(`UPDATE users SET failed_logins=?, locked_until=? WHERE id=?`).run(n >= MAX_FAILED ? 0 : n, n >= MAX_FAILED ? later(LOCK_MINUTES) : null, u.id);
        return bad();
      }
      d.prepare(`UPDATE users SET failed_logins=0, locked_until=NULL WHERE id=?`).run(u.id);
      const csrfToken = createSession(req, res, u.id);
      res.json({ user: publicUser(u), csrfToken });
    } catch (e) { next(e); }
  });

  r.post('/logout', (req, res) => { destroySession(req, res); res.json({ ok: true }); });

  r.post('/verify-email', (req, res) => {
    const id = consumeToken(req.body && req.body.token, 'verify_email');
    if (!id) return res.status(400).json({ error: 'BAD_TOKEN', message: 'This link is invalid or has expired. Request a new one.' });
    db.get().prepare(`UPDATE users SET email_verified_at=COALESCE(email_verified_at,?), updated_at=? WHERE id=?`).run(db.now(), db.now(), id);
    res.json({ ok: true });
  });

  r.post('/resend-verification', requireLogin, limits.mailer, async (req, res, next) => {
    try {
      if (req.user.email_verified_at) return res.json({ ok: true, already: true });
      await sendVerificationEmail(req.user); res.json({ ok: true });
    } catch (e) { next(e); }
  });

  // Always answers the same way so it can't be used to discover which e-mails are registered.
  r.post('/forgot-password', limits.mailer, async (req, res, next) => {
    try {
      const p = email.safeParse(req.body && req.body.email);
      if (p.success) {
        const u = db.get().prepare(`SELECT * FROM users WHERE email=? AND is_disabled=0`).get(p.data);
        if (u) {
          const t = issueToken(u.id, 'reset_password', 60);
          await mailer.send({ to: u.email, subject: 'Reset your Aarohi password',
            text: `Hello ${u.full_name},\n\nOpen this link within 1 hour to choose a new password:\n${config.appUrl}/reset-password?token=${t}\n\nIf you did not ask for this, ignore this e-mail — your password stays the same.\n\nAarohi — Dream School Foundation` });
        }
      }
      res.json({ ok: true, message: 'If that e-mail is registered, a reset link has been sent.' });
    } catch (e) { next(e); }
  });

  r.post('/reset-password', limits.login, async (req, res, next) => {
    try {
      const p = z.object({ token: z.string().min(10), password }).safeParse(req.body || {});
      if (!p.success) return validation(res, p.error);
      const id = consumeToken(p.data.token, 'reset_password');
      if (!id) return res.status(400).json({ error: 'BAD_TOKEN', message: 'This link is invalid or has expired. Request a new one.' });
      db.get().prepare(`UPDATE users SET password_hash=?, must_change_password=0, failed_logins=0, locked_until=NULL, updated_at=? WHERE id=?`)
        .run(await hashPassword(p.data.password), db.now(), id);
      destroyAllSessions(id);
      audit.log(fresh(id), 'user', id, 'password_reset', null);
      res.json({ ok: true });
    } catch (e) { next(e); }
  });

  r.post('/change-password', requireLogin, limits.login, async (req, res, next) => {
    try {
      const p = z.object({ current_password: z.string().min(1), new_password: password }).safeParse(req.body || {});
      if (!p.success) return validation(res, p.error);
      if (!(await checkPassword(p.data.current_password, req.user.password_hash))) return res.status(400).json({ error: 'BAD_PASSWORD', message: 'Current password is incorrect.' });
      if (p.data.current_password === p.data.new_password) return res.status(400).json({ error: 'SAME_PASSWORD', message: 'Choose a different password.' });
      db.get().prepare(`UPDATE users SET password_hash=?, must_change_password=0, updated_at=? WHERE id=?`).run(await hashPassword(p.data.new_password), db.now(), req.user.id);
      destroyAllSessions(req.user.id);
      const csrfToken = createSession(req, res, req.user.id);
      audit.log(req.user, 'user', req.user.id, 'password_change', null);
      res.json({ ok: true, user: publicUser(fresh(req.user.id)), csrfToken });
    } catch (e) { next(e); }
  });

  r.post('/delete-account', requireLogin, limits.login, async (req, res, next) => {
    try {
      const u = req.user;
      if (u.role === 'admin') return res.status(400).json({ error: 'ADMIN', message: 'Admin accounts are removed by another admin.' });
      if (!(await checkPassword(String((req.body && req.body.password) || ''), u.password_hash))) return res.status(400).json({ error: 'BAD_PASSWORD', message: 'Password is incorrect.' });
      const d = db.get();
      d.transaction(() => {
        d.prepare(`DELETE FROM wishlist_items WHERE user_id=?`).run(u.id);
        d.prepare(`DELETE FROM feedback WHERE user_id=?`).run(u.id);
        d.prepare(`DELETE FROM otp_codes WHERE user_id=?`).run(u.id);
        d.prepare(`DELETE FROM user_tokens WHERE user_id=?`).run(u.id);
        d.prepare(`UPDATE enquiries SET customer_name='Deleted customer', customer_email='deleted', customer_mobile=NULL, message=NULL WHERE user_id=?`).run(u.id);
        d.prepare(`UPDATE users SET full_name='Deleted customer', email=?, mobile=NULL, date_of_birth=NULL, password_hash='!', is_disabled=1,
          email_verified_at=NULL, mobile_verified_at=NULL, updated_at=? WHERE id=?`).run(`deleted-${u.id}@invalid`, db.now(), u.id);
      })();
      destroyAllSessions(u.id);
      audit.log({ id: u.id, email: 'deleted customer' }, 'user', u.id, 'delete_account', null);
      destroySession(req, res);
      res.json({ ok: true });
    } catch (e) { next(e); }
  });

  r.post('/mobile/send-otp', requireLogin, limits.otp, async (req, res, next) => {
    try {
      const u = req.user;
      if (!u.mobile) return res.status(400).json({ error: 'NO_MOBILE', message: 'Add a mobile number first.' });
      if (u.mobile_verified_at) return res.json({ ok: true, already: true });
      const code = otpCode();
      const d = db.get();
      d.prepare(`UPDATE otp_codes SET used_at=? WHERE user_id=? AND used_at IS NULL`).run(db.now(), u.id);
      d.prepare(`INSERT INTO otp_codes (user_id,mobile,code_hash,expires_at) VALUES (?,?,?,?)`).run(u.id, u.mobile, sha256(`${u.id}:${code}`), later(OTP_MINUTES));
      await sms.send(u.mobile, `${code} is your Aarohi verification code. It expires in ${OTP_MINUTES} minutes. Do not share it.`);
      res.json({ ok: true, expires_in_minutes: OTP_MINUTES });
    } catch (e) { next(e); }
  });

  r.post('/mobile/verify', requireLogin, limits.login, (req, res) => {
    const code = String((req.body && req.body.code) || '').trim();
    const d = db.get();
    const row = d.prepare(`SELECT * FROM otp_codes WHERE user_id=? AND used_at IS NULL ORDER BY id DESC LIMIT 1`).get(req.user.id);
    if (!row || row.expires_at < db.now()) return res.status(400).json({ error: 'OTP_EXPIRED', message: 'The code has expired. Send a new one.' });
    if (row.attempts >= OTP_MAX_ATTEMPTS) return res.status(429).json({ error: 'OTP_LOCKED', message: 'Too many wrong codes. Send a new one.' });
    if (row.mobile !== req.user.mobile || sha256(`${req.user.id}:${code}`) !== row.code_hash) {
      d.prepare(`UPDATE otp_codes SET attempts=attempts+1 WHERE id=?`).run(row.id);
      return res.status(400).json({ error: 'OTP_WRONG', message: 'That code is not correct.' });
    }
    d.prepare(`UPDATE otp_codes SET used_at=? WHERE id=?`).run(db.now(), row.id);
    d.prepare(`UPDATE users SET mobile_verified_at=?, updated_at=? WHERE id=?`).run(db.now(), db.now(), req.user.id);
    res.json({ ok: true, user: publicUser(fresh(req.user.id)) });
  });

  return r;
};
module.exports.publicUser = publicUser;
