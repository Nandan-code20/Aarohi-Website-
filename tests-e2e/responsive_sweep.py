"""
Responsive sweep: every main page at many screen sizes. Reports sideways scrolling, anything sticking out of the
screen, text cut off, too-small text and tap targets, and saves a screenshot of each page at each size.
Run on a seeded server (see README.md). Output: /tmp/rs (RS_OUT).
"""
import os, re, json
from playwright.sync_api import sync_playwright, expect
BASE = os.environ.get('BASE_URL', 'http://localhost:3000/aarohi'); OUT = os.environ.get('RS_OUT', '/tmp/rs'); LOG = os.environ.get('SERVER_LOG', '/tmp/srv.log')
os.makedirs(OUT, exist_ok=True)
SIZES = [s for s in [(280, 653, 'fold'), (320, 568, 'small'), (360, 740, 'android'), (390, 844, 'iphone'), (430, 932, 'large'),
         (667, 375, 'phone-landscape'), (844, 390, 'iphone-landscape'), (768, 1024, 'tablet'), (1024, 768, 'tablet-landscape'),
         (1280, 800, 'laptop'), (1440, 900, 'desktop'), (1920, 1080, 'fullhd'), (2560, 1440, 'wide')] if not os.environ.get('ONLY') or str(s[0]) in os.environ['ONLY'].split(',')]
PROBE = """() => {
  const W = document.documentElement.clientWidth, out = [];
  if (document.documentElement.scrollWidth > W + 1) out.push('page scrolls sideways: ' + document.documentElement.scrollWidth + 'px');
  const skip = (e) => e.closest('.table-wrap, .admin-tabs, .cat-pages, .visually-hidden, .skip, [aria-hidden=true], .hero-photo, .tile .pic');
  for (const e of document.querySelectorAll('main *, header *, footer *')) {
    if (!e.offsetParent || skip(e)) continue;
    const r = e.getBoundingClientRect();
    if (r.width && (r.right > W + 1 || r.left < -1)) out.push('sticks out: ' + (e.className || e.tagName) + ' ' + Math.round(r.left) + '→' + Math.round(r.right));
    const cs = getComputedStyle(e);
    if (e.childElementCount === 0 && e.textContent.trim() && e.scrollWidth > e.clientWidth + 2 && cs.overflow !== 'visible' && !/clamp|ellipsis/.test(cs.textOverflow + cs.webkitLineClamp) && cs.webkitLineClamp === 'none')
      out.push('text cut: ' + e.textContent.trim().slice(0, 30));
    if (e.childElementCount === 0 && e.textContent.trim() && parseFloat(cs.fontSize) < 12) out.push('tiny text ' + cs.fontSize + ': ' + e.textContent.trim().slice(0, 25));
    if (e.matches('button, a.btn, .chip, input:not([type=checkbox]):not([type=file]), select') && r.height < 40 && !e.closest('.qty'))
      out.push('small target ' + Math.round(r.height) + 'px: ' + (e.textContent || e.name || '').trim().slice(0, 20));
  }
  return [...new Set(out)].slice(0, 12);
}"""
def scroll(pg):
    h = pg.evaluate('document.body.scrollHeight')
    for y in range(0, h, 500): pg.evaluate(f'window.scrollTo(0,{y})'); pg.wait_for_timeout(70)
    pg.wait_for_timeout(600); pg.evaluate('window.scrollTo(0,0)')

problems = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None)
    # one customer with a wishlist and an enquiry, and the admin, signed in once and reused
    setup = b.new_context(); s = setup.new_page()
    s.goto(BASE + '/register'); s.get_by_label('Full name').fill('Lakshmi Narayanan Venkataraman'); s.get_by_label('E-mail').fill('sweep@example.com')
    s.get_by_label('Mobile number').fill('9876501234'); s.get_by_label('Password', exact=True).fill('secret123'); s.get_by_role('checkbox', name=re.compile('privacy policy')).check(); s.get_by_role('button', name='Create account').click()
    s.wait_for_url(re.compile('verify'))
    s.goto(BASE + '/verify-email?token=' + re.findall(r'verify-email\?token=([\w-]+)', open(LOG).read())[-1]); s.get_by_role('heading', name='E-mail confirmed').wait_for()
    s.goto(BASE + '/account/verify'); s.get_by_role('button', name='Send me a code').click(); s.get_by_label('6-digit code').wait_for(); s.wait_for_timeout(300); s.get_by_label('6-digit code').fill(re.findall(r'(\d{6}) is your', open(LOG).read())[-1])
    s.get_by_role('button', name='Confirm mobile').click(); s.get_by_text('Mobile number confirmed.').wait_for()
    for slug, picks in [('laptop-sleeve', ['15"']), ('tote-bag', []), ('sling-bag', []), ('combo-set-1', []), ('table-linen', []), ('pencil-pouch', [])]:
        s.goto(f'{BASE}/product/{slug}')
        for r in picks: s.get_by_role('radio', name=r).click()
        s.get_by_role('button', name='Add to enquiry').click(); s.locator('.toast').last.wait_for()
    cust = setup.storage_state()
    a = b.new_context(); ap = a.new_page()
    ap.goto(BASE + '/login'); ap.get_by_label('E-mail').fill('admin123@gmail.com'); ap.get_by_label('Password', exact=True).fill('admin@123'); ap.get_by_role('button', name='Log in').click()
    try:
        ap.get_by_label('Temporary password', exact=False).fill('admin@123', timeout=6000); ap.get_by_label('New password', exact=True).fill('Aarohi2026x')
        ap.get_by_label('Type the new password again').fill('Aarohi2026x'); ap.get_by_role('button', name='Change password').click(); ap.get_by_text('Password changed.').wait_for()
    except Exception: pass
    admin = a.storage_state()

    PAGES = [('home', '/', None), ('collection', '/collection', None), ('product', '/product/sling-bag', None), ('laptop', '/product/laptop-sleeve', None), ('login', '/login', None),
             ('register', '/register', None), ('enquiry-list', '/enquiry-list', cust), ('corporate', '/corporate-orders', None), ('feedback', '/feedback', cust), ('how', '/how-ordering-works', None), ('contact', '/contact', None), ('privacy', '/privacy', None), ('account', '/account', cust), ('verify', '/account/verify', cust),
             ('admin', '/admin', admin), ('admin-sale-form', '/admin#sale-form', admin), ('admin-sales', '/admin#sales', admin), ('admin-products', '/admin#products', admin), ('admin-add', '/admin#add', admin), ('admin-enq', '/admin#enq', admin), ('admin-sheet', '/admin#sheet', admin), ('admin-team', '/admin#team', admin), ('catalogue', '/#cat', None), ('404', '/nope', None)]
    for w, h, label in SIZES:
        for name, path, state in PAGES:
            ctx = b.new_context(viewport={'width': w, 'height': h}, storage_state=state, bypass_csp=True); pg = ctx.new_page()
            pg.goto(BASE + path.split('#')[0]); pg.wait_for_load_state('networkidle')
            if path.endswith('#add'): pg.get_by_role('tab', name='Add').click()
            if path.endswith('#enq'): pg.get_by_role('tab', name='Enquiries').click()
            if path.endswith('#sheet'): pg.get_by_role('tab', name='Spreadsheet').click()
            if path.endswith('#team'): pg.get_by_role('tab', name='Team').click()
            if path.endswith('#sales'): pg.get_by_role('tab', name='Sales').click()
            if path.endswith('#products'): pg.get_by_role('tab', name='Products').click()
            if path.endswith('#sale-form'): pg.get_by_role('button', name='Record an offline sale').click()
            if path.endswith('#cat'):
                pg.locator('#catalogue').get_by_role('button', name='View', exact=True).click(); pg.locator('.cat-pages img').nth(1).wait_for(state='attached', timeout=20000)
            else: scroll(pg)
            found = pg.evaluate(PROBE)
            if found: problems[f'{w}x{h} {label} · {name}'] = found
            pg.screenshot(path=f'{OUT}/{w}_{name}.png', full_page=not path.endswith('#cat'))
            ctx.close()
    # 200% browser zoom on a laptop (same as a 640px-wide screen with large text)
    ctx = b.new_context(viewport={'width': 640, 'height': 400}, device_scale_factor=2, bypass_csp=True); pg = ctx.new_page()
    pg.goto(BASE + '/product/tote-bag'); pg.wait_for_load_state('networkidle'); found = pg.evaluate(PROBE)
    if found: problems['200% zoom · product'] = found
    b.close()
json.dump(problems, open(f'{OUT}/problems.json', 'w'), indent=1)
print(f'{len(SIZES)} sizes × {len(PAGES)} pages + 200% zoom'); print(json.dumps(problems, indent=1) if problems else 'NO PROBLEMS FOUND')
raise SystemExit(1 if problems else 0)
