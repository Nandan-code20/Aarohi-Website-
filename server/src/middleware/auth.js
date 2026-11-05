// Sessions (opaque cookie, hashed in the DB), CSRF (double-submit cookie + Origin check) and server-side roles.
const db = require('../db');
const config = require('../config');
const { randomToken, sha256, safeEqual } = require('../lib/security');

const SID = 'aarohi_sid';
const CSRF = 'aarohi_csrf';

function cookieOpts(httpOnly) {
  return { httpOnly, secure: config.cookieSecure, sameSite: 'lax', path: config.basePath || '/', maxAge: config.sessionDays * 864e5 };
}

function setCsrfCookie(res) {
  const t = randomToken(24);
  res.cookie(CSRF, t, cookieOpts(false)); // readable by the front end, which echoes it in X-CSRF-Token
  return t;
}

function createSession(req, res, userId) {
  const token = randomToken(32);
  const expires = new Date(Date.now() + config.sessionDays * 864e5).toISOString();
  db.get().prepare(`INSERT INTO sessions (id_hash,user_id,expires_at,user_agent,ip) VALUES (?,?,?,?,?)`)
    .run(sha256(token), userId, expires, String(req.get('user-agent') || '').slice(0, 200), req.ip);
  res.cookie(SID, token, cookieOpts(true));
  return setCsrfCookie(res); // rotate CSRF token on login
}

function destroySession(req, res) {
  const token = req.cookies && req.cookies[SID];
  if (token) db.get().prepare(`DELETE FROM sessions WHERE id_hash=?`).run(sha256(token));
  res.clearCookie(SID, { path: config.basePath || '/' });
  setCsrfCookie(res);
}

function destroyAllSessions(userId) {
  db.get().prepare(`DELETE FROM sessions WHERE user_id=?`).run(userId);
}

// Attaches req.user when a valid session cookie is present.
function loadUser(req, res, next) {
  req.user = null;
  const token = req.cookies && req.cookies[SID];
  if (token) {
    const row = db.get().prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id
      WHERE s.id_hash=? AND s.expires_at > ? AND u.is_disabled=0`).get(sha256(token), new Date().toISOString());
    if (row) req.user = row; else res.clearCookie(SID, { path: config.basePath || '/' });
  }
  next();
}

// Every visitor gets a CSRF cookie; every state-changing request must echo it in the X-CSRF-Token header.
function csrf(req, res, next) {
  let token = req.cookies && req.cookies[CSRF];
  if (!token) token = setCsrfCookie(res);
  req.csrfToken = token;
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (origin) {
    const allowed = new URL(config.appUrl).origin;
    const self = `${req.protocol}://${req.get('host')}`;
    if (origin !== allowed && origin !== self) return res.status(403).json({ error: 'BAD_ORIGIN', message: 'Request blocked (origin).' });
  }
  const sent = req.get('x-csrf-token'), expected = req.cookies && req.cookies[CSRF];
  if (!sent || !expected || !safeEqual(sent, expected)) {   // both must exist: '' === '' must not pass
    return res.status(403).json({ error: 'CSRF', message: 'Security token missing or expired. Reload the page and try again.' });
  }
  next();
}

function requireLogin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'LOGIN_REQUIRED', message: 'Please log in or register first.' });
  next();
}
function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'LOGIN_REQUIRED', message: 'Please log in.' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'FORBIDDEN', message: 'Admins only.' });
  if (req.user.must_change_password) return res.status(403).json({ error: 'PASSWORD_CHANGE_REQUIRED', message: 'Please change the temporary password first.' });
  next();
}

module.exports = { loadUser, csrf, requireLogin, requireAdmin, createSession, destroySession, destroyAllSessions, SID, CSRF };
