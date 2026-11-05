// Each test file gets its own temporary database.
const os = require('os'), path = require('path'), fs = require('fs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aarohi-test-'));
process.env.NODE_ENV = 'test';
process.env.DB_FILE = path.join(dir, 'test.db');
process.env.UPLOADS_DIR = path.join(dir, 'uploads');
process.env.PRIVATE_UPLOADS_DIR = path.join(dir, 'private');
process.env.BCRYPT_ROUNDS = '4';
process.env.BASE_PATH = '';            // API tests call /api/... directly
process.env.APP_URL = 'http://localhost:3000';
process.env.MAIL_TRANSPORT = 'console';
process.env.SMS_PROVIDER = 'console';
const request = require('supertest');
const { createApp } = require('../src/app');
const { seed } = require('../scripts/seed');
const { createAdmin } = require('../scripts/create-admin');
const mailer = require('../src/lib/mailer');
const sms = require('../src/lib/sms');

// An agent that keeps cookies and sends the CSRF header automatically.
function client(app) {
  const agent = request.agent(app);
  let csrf = null;
  const grab = (res) => {
    const set = [].concat(res.headers['set-cookie'] || []);
    for (const c of set) { const m = /^aarohi_csrf=([^;]+)/.exec(c); if (m) csrf = decodeURIComponent(m[1]); }
    return res;
  };
  const api = {
    async init() { grab(await agent.get('/api/auth/me')); return api; },
    get: async (url) => grab(await agent.get(url)),
    getBinary: async (url) => grab(await agent.get(url).buffer(true)
      .parse((res, cb) => { const d = []; res.on('data', (c) => d.push(c)); res.on('end', () => cb(null, Buffer.concat(d))); })),
    post: async (url, body, { noCsrf } = {}) => { let r = agent.post(url); if (!noCsrf) r = r.set('X-CSRF-Token', csrf || ''); return grab(await r.send(body || {})); },
    patch: async (url, body) => grab(await agent.patch(url).set('X-CSRF-Token', csrf || '').send(body || {})),
  };
  return api;
}
module.exports = { createApp, seed, createAdmin, client, mailer, sms, request };
