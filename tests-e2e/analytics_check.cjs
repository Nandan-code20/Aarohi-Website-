// Browser check for Google Analytics consent and events (Phase 2 D). Node + Playwright, no Python needed.
// Google is never contacted: requests to googletagmanager.com are answered with an empty script and counted.
//
// 1. Start a server with a test ID and no enquiry verification, on a throw-away database, e.g. (in server/):
//      DB_FILE=/tmp/ga.db UPLOADS_DIR=/tmp/ga-up PRIVATE_UPLOADS_DIR=/tmp/ga-priv GA_MEASUREMENT_ID=G-TEST12345 \
//      RATE_LIMIT_SCALE=50 PORT=3998 sh -c 'npm run seed && npm start' > /tmp/ga-server.log 2>&1
// 2. node tests-e2e/analytics_check.cjs http://localhost:3998/aarohi /tmp/ga-server.log
//    (the log file is read for the SMS code of a test customer, for the enquiry check; without it that part is skipped)
// Exit code 0 = all checks passed.
const { chromium } = require('playwright');
const B = (process.argv[2] || 'http://localhost:3998/aarohi').replace(/\/$/, '');
const LOG = process.argv[3];
const fs = require('fs');
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };

async function newPage(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ...opts });
  const google = [];
  await ctx.route(/googletagmanager\.com|google-analytics\.com/, (r) => { google.push(r.request().url()); r.fulfill({ status: 200, contentType: 'text/javascript', body: '/* stub */' }); });
  await ctx.route(/^https:\/\/wa\.me\//, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'WhatsApp (blocked in test)' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && /Content Security Policy/.test(m.text())) errors.push(m.text()); });
  return { ctx, page, google, errors };
}
// GA events as pushed to dataLayer: ['event', name, params]
const events = (page) => page.evaluate(() => (window.dataLayer || []).filter((a) => a[0] === 'event').map((a) => ({ name: a[1], ...a[2] })));
const banner = (page) => page.locator('.consent-bar');

(async () => {
  const browser = await chromium.launch();

  // --- A. Before any choice: banner shown, nothing from Google; "No, thanks" keeps it that way ---
  {
    const { page, google, errors, ctx } = await newPage(browser);
    await page.goto(B + '/');
    await banner(page).waitFor();
    check(google.length === 0, 'no request to Google before consent');
    await page.goto(B + '/about'); await banner(page).waitFor();
    await page.getByRole('button', { name: 'No, thanks' }).click();
    await banner(page).waitFor({ state: 'detached' });
    await page.reload(); await page.waitForTimeout(800);
    check(await banner(page).count() === 0, 'banner stays away after "No, thanks"');
    check(google.length === 0, 'still no request to Google after declining');
    check(!(await page.evaluate(() => document.cookie)).includes('_ga'), 'no _ga cookie');
    check(errors.length === 0, 'no page or CSP errors (declined) ' + errors.join(' | '));
    await ctx.close();
  }

  // --- B. Accept: script loads once, page views without ?query, events for WhatsApp and the three forms ---
  {
    const { page, google, errors, ctx } = await newPage(browser);
    await page.goto(B + '/reset-password?token=secret-token-123');
    await page.getByRole('button', { name: 'Accept' }).click();
    await page.waitForFunction(() => (window.dataLayer || []).some((a) => a[0] === 'event' && a[1] === 'page_view'));
    check(google.length === 1 && /gtag\/js\?id=G-TEST12345/.test(google[0]), 'gtag.js requested once with the measurement ID');
    let ev = await events(page);
    check(ev[0].page_location === B + '/reset-password', 'page_view without the ?token query: ' + ev[0].page_location);
    const cfg = await page.evaluate(() => window.dataLayer.find((a) => a[0] === 'config'));
    check(cfg[2].allow_google_signals === false && cfg[2].allow_ad_personalization_signals === false && cfg[2].send_page_view === false, 'ad features off, manual page views');
    check(cfg[2].cookie_path === new URL(B).pathname, 'GA cookies limited to ' + cfg[2].cookie_path);

    await page.goto(B + '/');   // full load: consent remembered, script loads again on the new page
    await page.waitForFunction(() => (window.dataLayer || []).some((a) => a[1] === 'page_view'));
    check(await banner(page).count() === 0, 'no banner once accepted');
    await page.getByRole('link', { name: 'About', exact: true }).first().click().catch(async () => { await page.goto(B + '/about'); });
    await page.waitForTimeout(300);
    await page.click('a.wa-float'); await page.waitForTimeout(300);
    await page.keyboard.press('Escape');   // the "You are leaving the Aarohi website" notice (counted on the click already)
    ev = await events(page);
    check(ev.some((e) => e.name === 'page_view' && e.page_location.endsWith('/about')), 'page_view on in-app navigation');
    check(ev.some((e) => e.name === 'whatsapp_click' && e.link_location === 'floating_button'), 'whatsapp_click from the floating button');

    // product page "Ask about this on WhatsApp"
    await page.goto(B + '/product/tote-bag'); await page.getByText('Ask about this on WhatsApp').click(); await page.waitForTimeout(300); await page.keyboard.press('Escape');
    check((await events(page)).some((e) => e.name === 'whatsapp_click' && e.link_location === 'product_page'), 'whatsapp_click from a product page');

    // corporate form
    await page.goto(B + '/corporate-orders');
    await page.fill('#contact_name', 'Test Person'); await page.fill('#email', 'test@example.com'); await page.fill('#mobile', '9845012345');
    await page.fill('#products', 'Laptop sleeves'); await page.fill('#quantity', '40'); await page.check('.check-line input');
    await page.getByRole('button', { name: 'Send request' }).click(); await page.getByText('Thank you, we have your request').waitFor();
    ev = await events(page);
    const corp = ev.find((e) => e.name === 'corporate_form_submit');
    check(corp && corp.quantity === 40, 'corporate_form_submit with quantity');
    check(!JSON.stringify(ev).match(/test@example|9845012345|Test Person|Laptop sleeves/), 'no personal details or typed text in any event');

    // custom order form
    await page.goto(B + '/custom-orders'); await page.waitForSelector('#product_type option:nth-child(3)', { state: 'attached' });
    await page.fill('#name', 'Test Person'); await page.fill('#mobile', '9845012345'); await page.fill('#email', 'test@example.com');
    await page.selectOption('#product_type', 'Tote bag'); await page.fill('#quantity', '5'); await page.fill('#notes', 'Secret note'); await page.check('#consent');
    await page.getByRole('button', { name: 'Send my idea' }).click(); await page.getByText('Thank you, we have your idea').waitFor();
    ev = await events(page);
    const co = ev.find((e) => e.name === 'custom_order_submit');
    check(co && co.product_type === 'Tote bag' && co.quantity === 5 && co.with_picture === 'no', 'custom_order_submit with type and quantity');
    check(!JSON.stringify(ev).match(/Secret note|test@example/), 'custom order: no personal details in events');

    // enquiry: a test customer confirms the mobile code (read from the server log) and sends one WhatsApp enquiry
    if (!LOG) console.log('skip enquiry_submit check (no server log file given)');
    else {
    const reg = await page.evaluate(async () => {
      const t = () => decodeURIComponent((document.cookie.match(/aarohi_csrf=([^;]+)/) || [])[1] || '');
      const post = (u, b) => fetch('/aarohi/api' + u, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': t() }, body: JSON.stringify(b) }).then((r) => r.status);
      const a = await post('/auth/register', { full_name: 'Test Person', email: `t${Date.now()}@example.com`, mobile: `98${String(Date.now()).slice(-8)}`, password: 'Testing2026x', consent: true });
      const b = await post('/wishlist', { product_code: 'AAR-013', quantity: 2 });
      const c = await post('/auth/mobile/send-otp', {});
      return [a, b, c];
    });
    check(reg[0] === 201 && reg[1] === 201 && reg[2] < 300, 'test customer registered, piece added, code sent ' + reg);
    await page.waitForTimeout(300);
    const log = fs.readFileSync(LOG, 'utf8');
    const code = (log.slice(log.lastIndexOf('[sms:console]')).match(/\b\d{6}\b/) || [])[0];   // the latest SMS
    const ver = await page.evaluate(async (code) => {
      const t = decodeURIComponent((document.cookie.match(/aarohi_csrf=([^;]+)/) || [])[1] || '');
      return (await fetch('/aarohi/api/auth/mobile/verify', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': t }, body: JSON.stringify({ code }) })).status;
    }, code);
    check(ver === 200, 'mobile confirmed with the code from the log');
    await page.goto(B + '/enquiry-list');
    await page.getByRole('button', { name: 'Send enquiry on WhatsApp' }).first().click();
    const popup = page.context().waitForEvent('page', { timeout: 10000 }).catch(() => null);
    await page.getByRole('dialog').getByRole('button', { name: /^Continue/ }).click();   // leaving-the-website notice
    await popup; await page.waitForTimeout(1200);
    ev = await events(page);
    const enq = ev.find((e) => e.name === 'enquiry_submit');
    check(enq && enq.method === 'whatsapp' && enq.items === 1 && enq.value === 800 && enq.currency === 'INR', 'enquiry_submit with method, items and value ' + JSON.stringify(enq));
    check(ev.some((e) => e.name === 'whatsapp_click' && e.link_location === 'enquiry'), 'whatsapp_click for the WhatsApp enquiry');
    check(!JSON.stringify(ev).match(/Test Person|@example\.com|\+91/), 'enquiry: no personal details in events');
    }

    // admin pages are never counted
    await page.goto(B + '/admin'); await page.waitForTimeout(1200);
    check(!(await events(page)).some((e) => e.name === 'page_view'), 'no page_view on /admin');
    check(await banner(page).count() === 0, 'no banner on /admin');

    // withdraw from the footer: cookies removed, page reloads, Google not loaded again
    await page.evaluate(() => { document.cookie = `_ga=GA1.1.123.456; path=${new URL(document.baseURI).pathname.replace(/\/[^/]*$/, '') || '/'}`; document.cookie = '_ga_TEST12345=GS1.1.1; path=/'; });
    await page.goto(B + '/privacy');
    await page.waitForFunction(() => (window.dataLayer || []).some((a) => a[1] === 'page_view'));   // Google loaded for this page
    const before = google.length;
    await page.getByRole('button', { name: 'Analytics settings' }).last().click();
    await Promise.all([page.waitForNavigation(), page.getByRole('button', { name: 'No, thanks' }).click()]);
    await page.waitForTimeout(800);
    check(!(await page.evaluate(() => document.cookie)).includes('_ga'), '_ga cookies deleted on withdrawal');
    check(google.length === before, 'Google not loaded after withdrawal');
    check(await page.evaluate(() => !window.gtag), 'no gtag on the page after withdrawal');
    check(errors.length === 0, 'no page or CSP errors (accepted) ' + errors.join(' | '));
    await ctx.close();
  }

  // --- C. Reduced motion: banner appears without movement ---
  {
    const { page, ctx } = await newPage(browser, { reducedMotion: 'reduce' });
    await page.goto(B + '/'); await banner(page).waitFor(); await page.waitForTimeout(50);
    check((await banner(page).evaluate((e) => getComputedStyle(e).transform)) === 'none', 'banner does not slide with reduced motion');
    await ctx.close();
  }

  await browser.close();
  console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll analytics checks passed');
  process.exit(failed ? 1 : 0);
})();
