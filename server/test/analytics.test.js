// Google Analytics 4 switched ON by GA_MEASUREMENT_ID (this file runs in its own process, so the setting only
// applies here). The OFF case is checked in team.test.js.
process.env.GA_MEASUREMENT_ID = ' g-abc123xyz9 ';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp, seed, client } = require('./helpers');

let app;
test.before(async () => { app = createApp({ limitScale: 100 }); await seed({ quiet: true }); });

test('analytics on: /api/config gives the tidied measurement ID; CSP allows only the Google Analytics hosts', async () => {
  const anon = await client(app).init();
  const r = await anon.get('/api/config');
  assert.equal(r.body.analyticsId, 'G-ABC123XYZ9');
  const csp = (await anon.get('/')).headers['content-security-policy'];
  assert.match(csp, /script-src 'self' https:\/\/www\.googletagmanager\.com/);
  assert.match(csp, /connect-src 'self' https:\/\/\*\.google-analytics\.com https:\/\/\*\.analytics\.google\.com https:\/\/\*\.googletagmanager\.com/);
  assert.match(csp, /img-src [^;]*https:\/\/\*\.google-analytics\.com/);
  assert.doesNotMatch(csp, /unsafe-inline[^;]*script|script-src[^;]*unsafe/, 'no inline scripts allowed');
});
