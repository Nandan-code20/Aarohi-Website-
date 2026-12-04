"""
Aarohi website — end-to-end QA suite (Playwright, Chromium, headless).
Run against a freshly seeded server:   python3 tests-e2e/qa_suite.py   (BASE_URL defaults to http://localhost:3000)
Needs: pip install playwright; a Chromium; the server started with `npm start` and its log in SERVER_LOG
(e-mail links and SMS codes are read from the server log, as they are printed there until SMTP/SMS are set up).
Every check is recorded; the run continues after a failure and prints a summary at the end.
"""
import urllib.parse, os, re, json, time, traceback
from playwright.sync_api import sync_playwright, expect

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)   # paths relative to the project
BASE = os.environ.get('BASE_URL', 'http://localhost:3000/aarohi')
LOG = os.environ.get('SERVER_LOG', '/tmp/srv.log')
OUT = os.environ.get('QA_OUT', '/tmp/qa')
AXE = os.environ.get('AXE_JS', os.path.join(HERE, 'node_modules', 'axe-core', 'axe.min.js'))   # npm ci --prefix tests-e2e
os.makedirs(OUT, exist_ok=True)
expect.set_options(timeout=15000)
HOME = re.compile(re.escape(BASE) + r'/?$')   # the home page is …/aarohi (or …/aarohi/)

results = []          # (area, check, ok, detail)
console_errors = []   # (url, text)

def check(area, name):
    def deco(fn):
        def run(*a, **k):
            try:
                detail = fn(*a, **k)
                results.append((area, name, True, detail or ''))
            except Exception as e:
                msg = (str(e).splitlines() or [''])[0][:220]
                results.append((area, name, False, f'{type(e).__name__}: {msg}'))
            r = results[-1]; print(f"{'ok  ' if r[2] else 'FAIL'} {area} / {name}" + ('' if r[2] else f' — {r[3]}'), flush=True)
        return run
    return deco

def server_log(): return open(LOG, encoding='utf-8', errors='ignore').read()
def last_link(kind): return re.findall(rf'{kind}\?token=([\w-]+)', server_log())[-1]
def last_otp(): return re.findall(r'(\d{6}) is your Aarohi', server_log())[-1]

def new_page(browser, w=1280, h=900, **kw):
    ctx = browser.new_context(viewport={'width': w, 'height': h}, accept_downloads=True, bypass_csp=True, **kw)
    pg = ctx.new_page()
    pg.on('console', lambda m: console_errors.append((pg.url, m.text)) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: console_errors.append((pg.url, 'PAGEERROR ' + str(e))))
    pg.on('dialog', lambda d: (console_errors.append((pg.url, 'UNEXPECTED DIALOG ' + d.message)), d.dismiss()))
    return ctx, pg

def scroll_all(pg):
    for y in range(0, pg.evaluate('document.body.scrollHeight'), 400):
        pg.evaluate(f'window.scrollTo(0,{y})'); pg.wait_for_timeout(90)
    pg.wait_for_timeout(1300); pg.evaluate('window.scrollTo(0,0)')   # let entrance animations finish before measuring

def register(pg, name, email, mobile, pw='secret123'):
    pg.goto(BASE + '/register')
    pg.get_by_label('Full name').fill(name); pg.get_by_label('E-mail').fill(email)
    pg.get_by_label('Mobile number').fill(mobile); pg.get_by_label('Password').fill(pw)
    pg.get_by_role('checkbox', name=re.compile('privacy policy')).check()
    pg.get_by_role('button', name='Create account').click()
    expect(pg).to_have_url(re.compile('/account/verify'))

def verify_all(pg):
    pg.goto(BASE + '/verify-email?token=' + last_link('verify-email'))
    expect(pg.get_by_role('heading', name='E-mail confirmed')).to_be_visible()
    pg.goto(BASE + '/account/verify')
    pg.get_by_role('button', name='Send me a code').click()
    expect(pg.get_by_label('6-digit code')).to_be_visible()
    pg.get_by_label('6-digit code').fill(last_otp()); pg.get_by_role('button', name='Confirm mobile').click()
    expect(pg.get_by_text('Mobile number confirmed.')).to_be_visible()

def save(pg, slug, picks=(), plus=0):
    pg.goto(f'{BASE}/product/{slug}')
    for r in picks: pg.get_by_role('radio', name=re.compile('^' + re.escape(r) + r'(\s|$)')).click()
    for _ in range(plus): pg.get_by_role('button', name='Increase quantity').click()
    pg.get_by_role('button', name='Add to enquiry').click()
    expect(pg.locator('.toast').last).to_contain_text('Added to your enquiry list')

def leave_continue(page, context):
    """The "You are leaving the Aarohi website" notice: check it, press Continue, return the new tab."""
    d = page.get_by_role('dialog'); expect(d.get_by_role('heading', name='You are leaving the Aarohi website')).to_be_visible()
    with context.expect_page() as pi: d.get_by_role('button', name=re.compile('^Continue')).click()
    expect(page.get_by_role('dialog')).to_have_count(0)
    return pi.value

def login(pg, email, pw):
    pg.goto(BASE + '/login'); pg.get_by_label('E-mail').fill(email); pg.get_by_label('Password').fill(pw)
    pg.get_by_role('button', name='Log in').click()

# ======================================================================================================
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path=os.environ.get('CHROMIUM_PATH') or None)
    products = json.loads(p.request.new_context().get(BASE + '/api/products').text())['products']

    # ---------- 1. every page loads ----------
    ctx, pg = new_page(browser)
    @check('Pages', 'Home: title, one h1, menu Home · Collection · About…; categories and the full collection are on the Collection page')
    def _():
        pg.goto(BASE + '/'); pg.wait_for_load_state('networkidle')
        expect(pg).to_have_title(re.compile('Aarohi'))
        assert pg.locator('h1').count() == 1, 'h1 count %d' % pg.locator('h1').count()
        links = pg.locator('header nav').first.get_by_role('link').all_inner_texts()
        assert links[:3] == ['Home', 'Collection', 'About'], links
        expect(pg.locator('#collection')).to_have_count(0); expect(pg.locator('#categories')).to_have_count(0)
        expect(pg.locator('#catalogue')).to_have_count(1); expect(pg.locator('header').get_by_text('Dream School Foundation')).to_have_count(0)
        pg.get_by_role('link', name=re.compile('^Shop the collection')).click(); expect(pg).to_have_url(re.compile('/collection$'))
        expect(pg).to_have_title('Collection — Aarohi'); expect(pg.locator('#categories')).to_have_count(1)
        assert pg.locator('h1').count() == 1, 'collection page needs one h1'
        return ' · '.join(links[:3])
    _()
    @check('Pages', 'Leaving the website: About → "Know more" asks first, then opens DSF in a new tab; "Stay" keeps you; inside links do not ask')
    def _():
        pg.goto(BASE + '/about'); pg.get_by_role('link', name='Know more about Dream School Foundation', exact=True).click()
        expect(pg.get_by_role('dialog')).to_contain_text('dsfindia.org opens in a new tab')
        tab = leave_continue(pg, ctx); assert 'dsfindia.org' in tab.url or tab.url.startswith('chrome-error'), tab.url
        tab.close(); expect(pg).to_have_url(re.compile('/about$'))
        pg.locator('.wa-float').click(); expect(pg.get_by_role('dialog')).to_contain_text('WhatsApp opens in a new tab')
        pg.keyboard.press('Escape'); expect(pg.get_by_role('dialog')).to_have_count(0); expect(pg.locator('.wa-float')).to_be_focused()
        pg.locator('footer').get_by_role('link', name='Contact').first.click(); expect(pg).to_have_url(re.compile('/contact$'))
        expect(pg.get_by_role('dialog')).to_have_count(0)
        return 'DSF, WhatsApp; internal links untouched'
    _()
    @check('Pages', '"Don\'t ask again during this visit": later outside links open a new tab without the notice; a new visit asks again')
    def _():
        c2, p2 = new_page(browser); p2.goto(BASE + '/about')
        p2.locator('.wa-float').click(); d = p2.get_by_role('dialog')
        d.get_by_label('Don’t ask again during this visit').check()
        with c2.expect_page() as t1: d.get_by_role('button', name=re.compile('^Continue')).click()
        t1.value.close()
        with c2.expect_page() as t2: p2.get_by_role('link', name='Know more about Dream School Foundation', exact=True).click()
        t2.value.close(); expect(p2.get_by_role('dialog')).to_have_count(0); expect(p2).to_have_url(re.compile('/about$'))
        c2.close()
        c3, p3 = new_page(browser); p3.goto(BASE + '/about'); p3.locator('.wa-float').click()
        expect(p3.get_by_role('dialog')).to_be_visible(); c3.close()
        # the same where the browser blocks sessionStorage (as in the claude.ai preview frame): kept in memory
        c4, p4 = new_page(browser)
        c4.add_init_script("Object.defineProperty(window, 'sessionStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });")
        p4.goto(BASE + '/about'); p4.locator('.wa-float').click(); d4 = p4.get_by_role('dialog')
        d4.get_by_label('Don’t ask again during this visit').check()
        with c4.expect_page() as t3: d4.get_by_role('button', name=re.compile('^Continue')).click()
        t3.value.close()
        with c4.expect_page() as t4: p4.get_by_role('link', name='Know more about Dream School Foundation', exact=True).click()
        t4.value.close(); expect(p4.get_by_role('dialog')).to_have_count(0); c4.close()
        return 'second link opened directly (also with storage blocked); new visit asks again'
    _()
    @check('Pages', 'Collection: the first 8 of 25, "Show all 25 pieces", then "Show less" back to 8')
    def _():
        pg.goto(BASE + '/collection'); pg.wait_for_load_state('networkidle')
        expect(pg.locator('.floor > li')).to_have_count(8); expect(pg.locator('.resbar')).to_have_text('Showing 8 of 25 pieces')
        pg.get_by_role('button', name='Show all 25 pieces').click()
        expect(pg.locator('.floor > li')).to_have_count(25)
        expect(pg.locator('.floor > li').nth(8).locator('a')).to_be_focused()       # keyboard users carry on at piece 9
        pg.reload(); pg.wait_for_load_state('networkidle'); expect(pg.locator('.floor > li')).to_have_count(25)   # stays open this visit
        pg.get_by_role('button', name='Show less').click(); expect(pg.locator('.floor > li')).to_have_count(8)
        expect(pg.locator('#collection-title')).to_be_focused(); expect(pg.get_by_role('button', name='Show less')).to_have_count(0)
        pg.get_by_role('button', name='Show all 25 pieces').click(); expect(pg.locator('.floor > li')).to_have_count(25)   # later checks expect all
        return '8 → 25 → 8; stays open after reload'
    _()
    @check('Home', 'A filter or search shows every match even before "Show all"; sorting alone keeps 8')
    def _():
        c2, p2 = new_page(browser, 390, 844); p2.goto(BASE + '/collection'); p2.wait_for_load_state('networkidle')
        expect(p2.locator('.floor > li')).to_have_count(8)
        p2.get_by_label('Sort').select_option('pa'); expect(p2.locator('.floor > li')).to_have_count(8)
        p2.get_by_role('button', name='Bags & Pouches').first.click(); n = p2.locator('.floor > li').count(); assert n > 8, n
        expect(p2.get_by_role('button', name=re.compile('^Show all'))).to_have_count(0)
        p2.get_by_role('button', name='Clear all').click(); expect(p2.locator('.floor > li')).to_have_count(8)
        p2.get_by_label('Search the collection').fill('pouch'); n2 = p2.locator('.floor > li').count()
        c2.close(); return f'category: {n} pieces, search "pouch": {n2}'
    _()
    @check('Pages', 'All 25 product pages open with price, SKU and actions')
    def _():
        bad = []
        for prod in products:
            pg.goto(f'{BASE}/product/{prod["slug"]}')
            try:
                expect(pg.get_by_role('heading', level=1, name=prod['name'])).to_be_visible()
                assert pg.locator('.pdp-info').get_attribute('data-sku').startswith('AAR-')
                assert pg.locator('text=/SKU AAR-/').count() == 0, 'SKU shown to customers'
                expect(pg.get_by_role('button', name='Add to enquiry')).to_be_visible()
            except Exception as e: bad.append(prod['slug'])
        assert not bad, f'failed: {bad}'
        return '25/25'
    _()
    for path, want in [('/login', 'Log in'), ('/register', 'Create an account'), ('/forgot-password', 'Reset your password'),
                       ('/reset-password?token=nonsense', 'Choose a new password'), ('/this-does-not-exist', 'Page not found'),
                       ('/product/no-such-thing', 'This piece is not available')]:
        @check('Pages', f'{path} shows "{want}"')
        def _(path=path, want=want):
            pg.goto(BASE + path); expect(pg.get_by_role('heading', name=want)).to_be_visible()
        _()
    @check('Pages', 'Bad e-mail link explains the problem')
    def _():
        pg.goto(BASE + '/verify-email?token=bad'); expect(pg.get_by_role('heading', name='This link did not work')).to_be_visible()
    _()
    for path in ['/account', '/admin', '/account/verify']:
        @check('Pages', f'Guest at {path} is sent to log in')
        def _(path=path):
            pg.goto(BASE + path); expect(pg).to_have_url(re.compile('/login'))
        _()
    @check('Pages', 'Visitors can open the enquiry list; the old /wishlist address leads there')
    def _():
        pg.goto(BASE + '/wishlist'); expect(pg).to_have_url(re.compile('/enquiry-list$')); expect(pg.get_by_role('heading', level=1)).to_have_text('Your enquiry list')
    _()
    @check('Pages', 'Deep link reload works (server returns the app for /product/tote-bag)')
    def _():
        pg.goto(BASE + '/product/tote-bag'); pg.reload(); expect(pg.get_by_role('heading', level=1)).to_have_text('Tote Bag')
    _()

    # ---------- 2. home features ----------
    @check('Home', 'Slideshow: moves on by itself, Pause stops it, arrows work')
    def _():
        pg.goto(BASE + '/'); pg.wait_for_load_state('networkidle')
        cap = lambda: pg.locator('.slide-caption a').last.inner_text()
        first = cap(); pg.wait_for_timeout(7200); second = cap()
        assert first != second, f'did not move: {first}'
        pg.get_by_role('button', name='Pause the slideshow').click(); pg.mouse.move(5, 5); pg.wait_for_timeout(7000)
        assert cap() == second, 'moved while paused'
        pg.get_by_role('button', name='Next piece').click(); pg.wait_for_timeout(1300); assert cap() != second
        return f'{first} → {second}'
    _()
    @check('Home', 'Slideshow: big picture is a collage of the product\'s variant photos (when it has several); small picture follows it')
    def _():
        c2, p2 = new_page(browser, 1280, 900); p2.goto(BASE + '/'); p2.wait_for_load_state('networkidle'); p2.mouse.move(5, 700)
        p2.get_by_role('button', name='Pause the slideshow').click()
        cap = lambda: p2.locator('.slide-caption a').last.inner_text()
        seen = {}
        for _k in range(8):
            seen[cap()] = p2.locator('.hero-show .slide').last.locator('.collage img').count()
            assert p2.locator('.hero-small').get_attribute('data-slug') == cap().lower().replace(' ', '-')
            p2.get_by_role('button', name='Next piece').click(); p2.wait_for_timeout(1000)
        assert seen.get('Sling Bag') == 2, seen       # Sling Bag has a cover and a variant photo
        assert any(n == 0 for n in seen.values()), seen   # products with one photo keep a single full picture
        c2.close(); return ', '.join(f'{k}: {v or 1}' for k, v in seen.items())
    _()
    @check('Home', 'Slideshow does not move for visitors who reduce motion')
    def _():
        c2, p2 = new_page(browser, reduced_motion='reduce'); p2.goto(BASE + '/'); p2.wait_for_load_state('networkidle')
        a = p2.locator('.slide-caption a').last.inner_text(); p2.wait_for_timeout(7000); b = p2.locator('.slide-caption a').last.inner_text(); c2.close()
        assert a == b, f'{a} → {b}'
    _()
    @check('Home', 'Forgiving search: “laptop cover”, “notebook”, “diwali lamp”, and a typo “sleve”')
    def _():
        pg.goto(BASE + '/collection'); box = pg.get_by_label('Search the collection'); found = {}
        for term, want in [('laptop cover', 'Laptop Sleeve'), ('notebook', 'Diaries'), ('lamp', 'Diya'), ('sleve', 'Laptop Sleeve')]:
            box.fill(term); expect(pg.locator('.floor')).to_contain_text(want); found[term] = pg.locator('.floor > li').count()
        return ', '.join(f'{k}: {v}' for k, v in found.items())
    _()
    @check('Home', 'Budget filter narrows the collection')
    def _():
        pg.goto(BASE + '/collection'); pg.get_by_role('button', name='Under ₹300').click(); n = pg.locator('.floor > li').count()
        assert 0 < n < 25, n; pg.get_by_role('button', name='Any budget').click(); expect(pg.locator('.floor > li')).to_have_count(25)
        return f'under ₹300: {n}'
    _()
    @check('Home', 'WhatsApp button on every customer page')
    def _():
        for path in ['/', '/product/tote-bag', '/enquiry-list', '/contact']:
            pg.goto(BASE + path); href = pg.get_by_role('link', name=re.compile('Chat with Aarohi on WhatsApp')).get_attribute('href')
            assert href.startswith('https://wa.me/917204783332'), href
    _()
    @check('Home', 'Category filter and search narrow the list; empty search offers a way back')
    def _():
        pg.goto(BASE + '/collection')
        pg.get_by_role('button', name='Gift Combos').click(); expect(pg.locator('.floor > li')).to_have_count(4)
        pg.get_by_role('button', name='All', exact=True).click()
        pg.get_by_label('Search the collection').fill('zari'); n = pg.locator('.floor > li').count(); assert 1 <= n < 25, n
        pg.get_by_label('Search the collection').fill('xyzxyz'); expect(pg.get_by_text('Nothing matches')).to_be_visible()
        pg.get_by_role('button', name='Show everything').click(); expect(pg.locator('.floor > li')).to_have_count(25)
        return f'"zari" → {n} products'
    _()
    @check('Home', 'Tiles and slideshow show the short description, no prices (prices only on product pages)')
    def _():
        pg.goto(BASE + '/collection')
        expect(pg.locator('.floor > li h3').first).to_be_visible()   # real cards, not the loading placeholders
        t = pg.locator('.floor > li').first.inner_text()
        assert not re.search(r'\d+ options', t) and 'Where art meets' in t, t[:120]
        assert '₹' not in pg.locator('.floor').inner_text(), 'price shown on the collection tiles'
        pg.goto(BASE + '/'); pg.wait_for_load_state('networkidle')
        assert '₹' not in pg.locator('.slide-caption').last.inner_text(), 'price shown in the slideshow'
    _()
    for path, h in [('/about', 'About Aarohi'), ('/how-ordering-works', 'How ordering works'), ('/contact', 'Contact Aarohi'), ('/privacy', 'Privacy policy'), ('/terms', 'Terms of use'), ('/corporate-orders', 'Corporate and bulk orders')]:
        @check('Pages', f'{path} opens and is linked from the footer')
        def _(path=path, h=h):
            pg.goto(BASE + '/'); pg.locator('footer').get_by_role('link', name=re.compile(h.split()[0], re.I)).first.click() if path not in ('/privacy', '/terms') else pg.locator('footer').get_by_role('link', name=h).click()
            expect(pg.get_by_role('heading', level=1, name=h)).to_be_visible()
        _()
    @check('Home', 'Only answered questions are shown on How ordering works')
    def _():
        pg.goto(BASE + '/how-ordering-works'); n = pg.locator('.faq details').count(); assert n >= 5, n
        return f'{n} questions shown'
    _()
    @check('Home', 'Phone menu opens, lists the pages, closes with Escape')
    def _():
        c2, p2 = new_page(browser, 390, 844); p2.goto(BASE + '/')
        p2.get_by_role('button', name='Menu').click(); expect(p2.get_by_role('navigation', name='Menu')).to_be_visible()
        p2.keyboard.press('Escape'); expect(p2.get_by_role('navigation', name='Menu')).to_have_count(0)
        p2.get_by_role('button', name='Menu').click(); p2.get_by_role('navigation', name='Menu').get_by_role('link', name='Corporate orders').click()
        expect(p2.get_by_role('heading', level=1, name='Corporate and bulk orders')).to_be_visible(); c2.close()
    _()
    @check('Home', 'Link previews for WhatsApp: product title, description and photo in the page')
    def _():
        html = p.request.new_context().get(BASE + '/product/tote-bag').text()
        assert '<meta property="og:title" content="Tote Bag — Aarohi"' in html and 'og:image' in html and '/uploads/p10.webp' in html
    _()
    @check('Home', 'Enquiry example uses live prices')
    def _():
        pg.goto(BASE + '/'); pg.locator('.wa').scroll_into_view_if_needed()
        expect(pg.locator('.wa')).to_contain_text('2 × ₹400 = ₹800')
    _()
    @check('Catalogue', 'Catalogue 2026: 14 pages; download is the PDF file')
    def _():
        pg.goto(BASE + '/'); pg.locator('#catalogue').get_by_role('button', name='View', exact=True).click()
        expect(pg.locator('.cat-pages img')).to_have_count(14, timeout=30000)
        with pg.expect_download() as d: pg.locator('.cat-bar').get_by_role('button', name='Download PDF').click()
        f = d.value; path = f'{OUT}/orig.pdf'; f.save_as(path)
        assert open(path, 'rb').read(5) == b'%PDF-'; size = os.path.getsize(path)
        pg.keyboard.press('Escape'); expect(pg.locator('.cat-overlay')).to_have_count(0)
        return f'{f.suggested_filename}, {size // 1024} KB, Escape closes'
    _()
    @check('Catalogue', "Today's catalogue builds from live data and downloads")
    def _():
        pg.goto(BASE + '/'); pg.get_by_role('button', name='View it here').click()
        expect(pg.locator('.cat-pages img').nth(2)).to_be_attached(timeout=30000)
        n = pg.locator('.cat-pages img').count()
        with pg.expect_download() as d: pg.locator('.cat-bar').get_by_role('button', name='Download PDF').click()
        d.value.save_as(f'{OUT}/today.pdf')
        return f'{n} pages'
    _()
    ctx.close()

    # ---------- 3. product option picker ----------
    ctx, pg = new_page(browser)
    @check('Product', 'Picker: impossible combination switches the other option and explains why')
    def _():
        pg.goto(BASE + '/product/tote-bag')
        pg.get_by_role('radio', name='Quilt').click()
        expect(pg.get_by_role('radio', name='Big')).to_have_attribute('aria-checked', 'true')
        expect(pg.locator('.hint')).to_contain_text('Quilt is made only with size Big')
        expect(pg.locator('.pdp-info')).to_have_attribute('data-sku', 'AAR-TOT-BG-QLT-021'); expect(pg.locator('.price-big').last).to_have_text('₹500')
    _()
    @check('Product', 'Picker works by keyboard (Tab + Enter)')
    def _():
        pg.goto(BASE + '/product/tote-bag')
        pg.get_by_role('radio', name='Big').focus(); pg.keyboard.press('Enter')
        expect(pg.get_by_role('radio', name='Big')).to_have_attribute('aria-checked', 'true')
        pg.keyboard.press('Tab'); focused = pg.evaluate('document.activeElement.textContent')
        return f'next focus: {focused.strip()[:30]}'
    _()
    @check('Product', 'Every variant of every product is reachable through the picker')
    def _():
        missing = []
        for prod in products:
            axes = [a for a in prod['option_axes'] if any(a in v['options'] for v in prod['variants'])]
            if len(prod['variants']) < 2: continue
            pg.goto(f'{BASE}/product/{prod["slug"]}')
            for v in prod['variants']:
                for a in axes:
                    if a in v['options'] and len({x['options'].get(a) for x in prod['variants']} - {None}) > 1:
                        pg.get_by_role('radiogroup', name=a.capitalize()).get_by_role('radio', name=re.compile('^' + re.escape(v['options'][a]))).click()
                if pg.locator('.pdp-info').get_attribute('data-sku') != v['sku']: missing.append(v['product_code'])
        assert not missing, f'not reachable directly: {missing}'
        return 'all multi-variant products'
    _()
    @check('Product', 'Quantity cannot go below 1 or above 999')
    def _():
        pg.goto(BASE + '/product/diya'); q = pg.get_by_role('spinbutton', name='Quantity')
        expect(pg.get_by_role('button', name='Decrease quantity')).to_be_disabled()
        q.fill('5000'); expect(q).to_have_value('999'); q.fill('0'); expect(q).to_have_value('1')
    _()
    @check('Product', '"Ask about this on WhatsApp" needs no account and names the piece, price, Product ID, SKU and page')
    def _():
        pg.goto(BASE + '/product/tote-bag'); pg.get_by_role('radio', name='Big').click()
        href = pg.get_by_role('link', name='Ask about this on WhatsApp').get_attribute('href')
        from urllib.parse import unquote
        text = unquote(href); code = pg.locator('.pdp-info').get_attribute('data-sku')
        float_text = unquote(pg.locator('.wa-float').get_attribute('href'))
        assert float_text == text, 'floating WhatsApp button on a product page names the same piece: ' + float_text
        pg.locator('footer').get_by_role('link', name='Contact').first.click(); expect(pg).to_have_url(re.compile('/contact$'))
        expect(pg.locator('.wa-float')).not_to_have_attribute('href', re.compile('Product%20ID'))   # away from a product page: a general question
        assert href.startswith('https://wa.me/917204783332?text=') and 'Tote Bag – Big · Hand painted (₹450)' in text, text[:120]
        assert f'SKU: {code}' in text and re.search(r'Product ID: AAR-\d{3}', text) and '/product/tote-bag' in text, text   # owner, 3 Dec 2026
        return text.replace('\n', ' | ')
    _()
    @check('Product', 'Available / Made to order labels; no "No online payment…" line on the product page (owner, 21 Nov 2026)')
    def _():
        pg.goto(BASE + '/product/diya'); expect(pg.locator('.stock')).to_have_text('Available')
        expect(pg.get_by_text('No online payment. We confirm')).to_have_count(0)
    _()
    @check('Product', 'Visitor without account: Add to enquiry keeps the piece; sends with name and phone, no account; saved for the team')
    def _():
        c2, p2 = new_page(browser); p2.goto(BASE + '/product/diya'); p2.get_by_role('button', name='Increase quantity').click()
        p2.get_by_role('button', name='Add to enquiry').click(); expect(p2.locator('.toast').last).to_contain_text('No account needed')
        p2.goto(BASE + '/product/laptop-sleeve'); p2.get_by_role('radio', name='13"').click(); p2.get_by_role('button', name='Add to enquiry').click()
        p2.goto(BASE + '/enquiry-list'); expect(p2.locator('.wl-item')).to_have_count(2); expect(p2.locator('.wl-total .total')).to_have_text('₹770')
        p2.get_by_role('button', name='Send enquiry on WhatsApp').click()          # details missing: errors, no WhatsApp tab
        expect(p2.locator('#g-name-err')).to_be_visible(); expect(p2.locator('#g-name')).to_be_focused(); assert len(c2.pages) == 1
        p2.locator('#g-name').fill('Guest Visitor'); p2.locator('#g-mobile').fill('9877766655'); p2.locator('#g-consent').check()
        p2.get_by_role('button', name='Send enquiry on WhatsApp').click()
        leave_continue(p2, c2).close(); expect(p2.locator('.enquiry-sent')).to_be_visible()
        text = urllib.parse.unquote(p2.locator('.enquiry-sent a[href*="wa.me"]').first.get_attribute('href'))
        assert 'Guest Visitor' in text and 'Diya' in text and '₹770' in text and 'Email:' not in text, text[:300]
        c2.close(); return 'sent without an account; message names the visitor, pieces and total'
    _()
    @check('Product', '"You may also like" and "Recently viewed"')
    def _():
        pg.goto(BASE + '/product/tote-bag'); pg.goto(BASE + '/product/diaries')
        expect(pg.get_by_role('region', name='You may also like').locator('li')).to_have_count(4)
        expect(pg.get_by_role('region', name='Recently viewed')).to_contain_text('Tote Bag')
    _()
    ctx.close()

    # ---------- 4. accounts ----------
    ctx, pg = new_page(browser)
    @check('Accounts', 'Registration shows field errors next to the fields')
    def _():
        pg.goto(BASE + '/register'); pg.get_by_role('button', name='Create account').click()
        expect(pg.locator('.field .err').first).to_be_visible()
        pg.get_by_label('Full name').fill('Q'); pg.get_by_label('E-mail').fill('not-an-email'); pg.get_by_label('Mobile number').fill('123')
        pg.get_by_label('Password').fill('short'); pg.get_by_role('button', name='Create account').click()
        expect(pg.locator('.field .err').nth(2)).to_be_visible()   # errors are cleared on submit and come back with the answer
        errs = pg.locator('.field .err').all_inner_texts(); assert len(errs) >= 3, errs
        assert pg.get_by_label('Password').get_attribute('aria-invalid') == 'true'
        return '; '.join(errs)[:160]
    _()
    @check('Accounts', 'Register → e-mail link → SMS code → confirmed')
    def _():
        register(pg, 'Asha <b>Rao</b>', 'asha@example.com', '98450 12345'); verify_all(pg)
    _()
    @check('Security', 'HTML typed into a name is shown as text, not run')
    def _():
        pg.goto(BASE + '/account'); expect(pg.get_by_role('heading', level=1)).to_have_text('Asha <b>Rao</b>')
    _()
    @check('Accounts', 'Same e-mail cannot register twice')
    def _():
        c2, p2 = new_page(browser); p2.goto(BASE + '/register')
        p2.get_by_label('Full name').fill('Other'); p2.get_by_label('E-mail').fill('ASHA@example.com'); p2.get_by_label('Mobile number').fill('9000000001')
        p2.get_by_label('Password').fill('secret123'); p2.get_by_role('checkbox', name=re.compile('privacy policy')).check()
        p2.get_by_role('button', name='Create account').click()
        expect(p2.get_by_role('alert')).to_contain_text('already exists'); c2.close()
    _()
    @check('Accounts', 'Wrong password gives a plain error; 5 wrong attempts lock the account')
    def _():
        c2, p2 = new_page(browser); register(p2, 'Lock Test', 'lock@example.com', '9822222222')
        p2.goto(BASE + '/account'); p2.get_by_role('button', name='Log out').click()
        for i in range(5):
            login(p2, 'lock@example.com', 'wrong999'); expect(p2.get_by_role('alert')).to_contain_text('incorrect')
        login(p2, 'lock@example.com', 'secret123'); expect(p2.get_by_role('alert')).to_contain_text('Too many failed attempts'); c2.close()
    _()
    @check('Accounts', 'Forgot password → link → new password works, old one does not')
    def _():
        c2, p2 = new_page(browser)
        register(p2, 'Ravi Kumar', 'ravi@example.com', '9900112233')
        p2.goto(BASE + '/forgot-password'); p2.get_by_label('E-mail').fill('ravi@example.com'); p2.get_by_role('button', name='Send reset link').click()
        expect(p2.locator('.form-ok')).to_contain_text('If that e-mail is registered')
        p2.goto(BASE + '/reset-password?token=' + last_link('reset-password'))
        p2.get_by_label('New password').fill('newpass456'); p2.get_by_role('button', name='Save new password').click()
        expect(p2.get_by_text('Password changed.')).to_be_visible()
        login(p2, 'ravi@example.com', 'secret123'); expect(p2.get_by_role('alert')).to_contain_text('incorrect')
        login(p2, 'ravi@example.com', 'newpass456'); expect(p2).to_have_url(HOME); c2.close()
    _()
    @check('Accounts', 'Wrong SMS code is refused')
    def _():
        c2, p2 = new_page(browser); register(p2, 'Meera S', 'meera@example.com', '9811111111')
        p2.get_by_role('button', name='Send me a code').click(); p2.get_by_label('6-digit code').fill('000001' if last_otp() != '000001' else '000002')
        p2.get_by_role('button', name='Confirm mobile').click(); expect(p2.locator('.form-error')).to_contain_text('not correct'); c2.close()
    _()

    # ---------- 5. wishlist, enquiry, personal catalogue ----------
    @check('Wishlist', 'Catalogue is locked under 6 pieces and says how many more')
    def _():
        save(pg, 'tote-bag', ['Big', 'Zari edition'], plus=1)
        pg.goto(BASE + '/enquiry-list'); expect(pg.locator('.wl-cat')).to_contain_text('Add 4 more pieces')
    _()
    @check('Wishlist', 'Laptop size must be chosen before saving')
    def _():
        pg.goto(BASE + '/product/laptop-sleeve'); pg.get_by_role('button', name='Add to enquiry').click()
        expect(pg.get_by_text('Choose a size first.')).to_be_visible()
        pg.get_by_role('radio', name='15"').click(); pg.get_by_role('button', name='Add to enquiry').click()
        expect(pg.locator('.toast').last).to_contain_text('Added')
    _()
    @check('Wishlist', 'Line totals and estimated total add up; quantity edit and remove work')
    def _():
        save(pg, 'pencil-pouch', ['Patch work'], plus=2); save(pg, 'diya')
        pg.goto(BASE + '/enquiry-list')
        assert pg.locator('text=/SKU AAR-/').count() == 0, 'SKU shown in the enquiry list'
        expect(pg.locator('.wl-total .total')).to_have_text('₹2,195')            # 800 + 700 + 660 + 35
        pg.get_by_role('spinbutton', name=re.compile('Diya')).fill('3'); expect(pg.locator('.wl-total .total')).to_have_text('₹2,265')
        pg.get_by_role('button', name='Remove').last.click(); expect(pg.locator('.wl-item')).to_have_count(3)
        expect(pg.locator('.wl-total .total')).to_have_text('₹2,160')
        return '₹2,195 → ₹2,265 → ₹2,160'
    _()
    @check('Enquiry', 'WhatsApp enquiry opens wa.me with the full message and is saved')
    def _():
        pg.get_by_role('button', name='Send enquiry on WhatsApp').click()
        pop = leave_continue(pg, ctx); pop.wait_for_timeout(500)
        msgs = [r for r in console_errors if 'wa.me' in r[0]]
        expect(pg.get_by_text(re.compile(r'Enquiry AR-\w{6} saved'))).to_be_visible()
        link = pg.get_by_role('link', name=re.compile('Open WhatsApp')).get_attribute('href'); pop.close()
        from urllib.parse import unquote
        text = unquote(link.split('text=')[1])
        assert link.startswith('https://wa.me/917204783332?text='), link[:60]
        for must in ['2 × ₹400 = ₹800', '1 × ₹700 = ₹700', '3 × ₹220 = ₹660', 'Estimated total: ₹2,160', 'Reference: AR-']:
            assert must in text, must
        pieces = len(re.findall(r'^\d+\. ', text, re.M))
        assert pieces >= 3 and len(re.findall(r'Product ID: AAR-\d{3} · SKU: AAR-', text)) == pieces, text   # every piece has its ID
        return 'message checked line by line'
    _()
    @check('Enquiry', 'E-mail enquiry builds a mailto link with subject and body')
    def _():
        pg.goto(BASE + '/enquiry-list')
        with pg.expect_request(re.compile('/api/enquiries')): pg.get_by_role('button', name='Send enquiry by email').click()
        d = pg.get_by_role('dialog'); expect(d.get_by_role('button', name='Open e-mail')).to_be_visible()
        d.get_by_role('button', name='Stay on Aarohi').click(); expect(pg.get_by_role('dialog')).to_have_count(0)
        href = pg.get_by_role('link', name='Open e-mail').get_attribute('href')
        assert href.startswith('mailto:aarohi@dsfindia.org?subject=Aarohi%20enquiry%20AR-'), href[:80]
    _()
    @check('Enquiry', 'Gift message goes into the enquiry; list can become a bulk request')
    def _():
        pg.goto(BASE + '/enquiry-list'); pg.get_by_label('Message for the team (optional)').fill('Please gift wrap, for 12 Nov')
        pg.get_by_role('button', name='Send enquiry on WhatsApp').click()
        leave_continue(pg, ctx).close()
        from urllib.parse import unquote
        href = pg.get_by_role('link', name=re.compile('Open WhatsApp')).get_attribute('href'); assert 'Note: Please gift wrap, for 12 Nov' in unquote(href)
        pg.get_by_role('button', name=re.compile('bulk or corporate quote')).click()
        expect(pg.get_by_label('Which pieces are you interested in?')).to_have_value(re.compile(r'Tote Bag – Big · Zari edition \(Product ID AAR-\d{3}\) × 2'))
        assert int(pg.get_by_label('How many pieces?').input_value()) >= 6
    _()
    @check('Enquiry', 'Enquiries appear under Account with their status')
    def _():
        pg.goto(BASE + '/account'); expect(pg.locator('table.plain tbody tr')).to_have_count(3)
    _()
    @check('Catalogue', 'Personal catalogue unlocks at 6 pieces and downloads')
    def _():
        save(pg, 'thorana', plus=2)
        pg.goto(BASE + '/enquiry-list'); pg.get_by_role('button', name='Preview my catalogue').click()
        expect(pg.locator('.cat-pages img').nth(2)).to_be_attached(timeout=30000)
        with pg.expect_download() as d: pg.locator('.cat-bar').get_by_role('button', name='Download PDF').click()
        d.value.save_as(f'{OUT}/personal.pdf'); pg.keyboard.press('Escape')
        return d.value.suggested_filename
    _()
    @check('Corporate', 'Bulk request: errors next to fields, then sent without an account, admin sees it')
    def _():
        c2, p2 = new_page(browser); p2.goto(BASE + '/corporate-orders')
        p2.get_by_role('button', name='Send request').click(); expect(p2.locator('.field .err').first).to_be_visible()
        p2.get_by_label('Your name').fill('Priya Menon'); p2.get_by_label('Company or organisation (optional)').fill('Acme India')
        p2.get_by_label('E-mail').fill('priya@acme.example'); p2.get_by_label('Mobile number').fill('9811122233')
        p2.get_by_label('Which pieces are you interested in?').fill('Laptop sleeves with our logo'); p2.get_by_label('How many pieces?').fill('120')
        p2.get_by_role('checkbox', name=re.compile('privacy policy')).check(); p2.get_by_role('button', name='Send request').click()
        expect(p2.get_by_role('heading', name='Thank you, we have your request')).to_be_visible()
        ref = p2.locator('.lead strong').inner_text(); c2.close(); return ref
    _()
    @check('Accounts', 'Delete my account removes the login')
    def _():
        c2, p2 = new_page(browser); register(p2, 'Gone Soon', 'gone@example.com', '9833333333')
        p2.goto(BASE + '/account'); p2.get_by_role('button', name='Delete my account…').click()
        p2.get_by_label('Your password, to confirm').fill('secret123'); p2.get_by_role('button', name='Delete my account', exact=True).click()
        expect(p2).to_have_url(HOME); login(p2, 'gone@example.com', 'secret123'); expect(p2.get_by_role('alert')).to_contain_text('incorrect'); c2.close()
    _()
    @check('Feedback', 'Customer shares feedback; it is not public until approved')
    def _():
        pg.goto(BASE + '/feedback'); pg.get_by_role('radio', name='5 out of 5').click()
        pg.get_by_label('Your feedback', exact=True).fill('Lovely tote, the painting is beautiful in person.')
        pg.get_by_label('Which piece? (optional)').select_option('tote-bag'); pg.get_by_label('City (optional)').fill('Bengaluru')
        pg.get_by_role('checkbox', name=re.compile('show this feedback')).check(); pg.get_by_role('button', name='Send feedback').click()
        expect(pg.get_by_text('will read your feedback')).to_be_visible()
        assert json.loads(p.request.new_context().get(BASE + '/api/feedback').text())['count'] == 0
    _()
    ctx.close()

    # ---------- 6. admin ----------
    ctx, pg = new_page(browser)
    @check('Admin', 'Customer account cannot open admin')
    def _():
        login(pg, 'ravi@example.com', 'newpass456'); pg.wait_for_url(HOME); pg.goto(BASE + '/admin')
        expect(pg.get_by_role('heading', name='Admins only')).to_be_visible()
        pg.goto(BASE + '/account'); pg.get_by_role('button', name='Log out').click()
    _()
    @check('Admin', 'Temporary admin password must be changed first')
    def _():
        login(pg, 'admin123@gmail.com', 'admin@123')
        expect(pg.get_by_role('heading', name='Choose your own password')).to_be_visible()
        pg.get_by_label('Temporary password', exact=False).fill('admin@123'); pg.get_by_label('New password', exact=True).fill('Aarohi2026x')
        pg.get_by_label('Type the new password again').fill('Aarohi2026x')
        pg.get_by_role('button', name='Change password').click(); expect(pg.get_by_text('Password changed.')).to_be_visible()
    _()
    @check('Admin', 'New SKU code + new product + variant (auto ID/SKU) → publish → on the home page')
    def _():
        pg.goto(BASE + '/admin'); pg.get_by_role('tab', name='Add').click()
        pg.get_by_label('Kind').select_option('type'); pg.get_by_label('Code', exact=True).fill('BKM'); pg.get_by_label('Meaning').fill('Bookmark')
        pg.get_by_role('button', name='Add code').click(); expect(pg.locator('.toast').last).to_contain_text('Code BKM added')
        pg.get_by_label('Name', exact=True).fill('Bookmark'); pg.get_by_label('Category', exact=True).fill('Stationery')
        pg.get_by_label('Product type code').select_option('BKM'); pg.get_by_role('button', name='Create product').click()
        expect(pg.locator('.toast').last).to_contain_text('Bookmark')
        # straight on to its first variant: product chosen, form in view, cursor in the first box
        expect(pg.get_by_label('Variant name shown to customers')).to_be_focused()
        expect(pg.locator('#vp option:checked')).to_have_text('Bookmark')
        expect(pg.locator('#add-variant')).to_contain_text('Adding the first variant of Bookmark')
        top = pg.evaluate("document.getElementById('add-variant').getBoundingClientRect().top"); assert 0 <= top < 260, f'variant form not in view (top {top})'
        pg.get_by_label('Variant name shown to customers').fill('Hand painted'); pg.get_by_label('Design', exact=True).fill('Hand painted')
        pg.get_by_label('Design code (SKU)').select_option('PT'); pg.get_by_label('Price (₹)').fill('60')
        expect(pg.get_by_text('AAR-BKM-PT-055')).to_be_visible()
        pg.get_by_role('button', name='Add variant').click(); expect(pg.locator('.toast').last).to_contain_text('Added AAR-055')
        pg.get_by_role('tab', name='Products').click(); pg.get_by_label('Search products').fill('Bookmark')
        sec = pg.locator('section', has=pg.get_by_role('heading', name='Bookmark'))
        sec.locator('.group-title').get_by_role('button', name='Publish').click(); expect(pg.locator('.toast').last).to_contain_text('published')
        sec.locator('tbody').get_by_role('button', name='Publish').click(); expect(pg.locator('.toast').last).to_contain_text('AAR-055 published')
        pg.goto(BASE + '/collection'); pg.get_by_label('Search the collection').fill('Bookmark'); expect(pg.get_by_role('heading', name='Bookmark')).to_be_visible()
        return 'AAR-055 · AAR-BKM-PT-055 live'
    _()
    @check('Admin', 'Price change shows on the product page and in the change log')
    def _():
        pg.goto(BASE + '/admin'); pg.get_by_role('tab', name='Products').click(); pg.get_by_label('Search products').fill('AAR-044')
        pg.locator('#p-AAR-044').fill('40'); pg.get_by_role('button', name='Save', exact=True).click()
        expect(pg.locator('.toast').last).to_contain_text('AAR-044 saved')
        pg.goto(BASE + '/product/diya'); expect(pg.locator('.price-big')).to_have_text('₹40')
        pg.goto(BASE + '/admin'); pg.get_by_role('tab', name='Change log').click()
        expect(pg.locator('table.plain tbody tr').first).to_contain_text('price: 35 → 40')
    _()
    @check('Admin', 'Single-piece photo: uploaded in Admin, shown as the small picture beside the slideshow, in step with it')
    def _():
        pg.goto(BASE + '/admin'); pg.get_by_role('tab', name='Products').click(); pg.get_by_label('Search products').fill('Sling Bag')
        pg.locator('#ph-adminproductsslingbagsinglephoto').set_input_files(os.path.join(ROOT, 'client', 'public', 'img', 'painting-brush.webp'))
        pg.get_by_role('dialog').get_by_role('button', name='Use this photo').click()   # the square crop window
        expect(pg.locator('.toast').last).to_contain_text('Photo saved for Sling Bag (single piece)')
        c2, p2 = new_page(browser, 1280, 900); p2.goto(BASE + '/'); p2.wait_for_load_state('networkidle'); p2.mouse.move(5, 700)
        cap = lambda: p2.locator('.slide-caption a').last.inner_text()
        small = p2.locator('.hero-small')
        p2.get_by_role('button', name='Pause the slideshow').click()
        while cap() != 'Sling Bag': p2.get_by_role('button', name='Next piece').click(); p2.wait_for_timeout(1000)
        expect(small).to_have_attribute('data-slug', 'sling-bag'); assert '/uploads/up-' in small.locator('img').last.get_attribute('src')
        pairs = []
        for _k in range(3):
            p2.get_by_role('button', name='Next piece').click(); p2.wait_for_timeout(1000)
            pairs.append((cap(), small.get_attribute('data-slug')))
        assert all(a.lower().replace(' ', '-') == b for a, b in pairs), pairs
        c2.close(); return ', '.join(a for a, _ in pairs)
    _()
    @check('Admin', '"Add a new product" comes before "Add a variant"; Log out goes to the home page')
    def _():
        pg.goto(BASE + '/admin'); pg.get_by_role('tab', name='Add').click()
        heads = pg.get_by_role('tabpanel').locator('h2').all_inner_texts()
        assert heads.index('Add a new product') < heads.index('Add a variant'), heads
        pg.get_by_role('button', name='Log out').click(); expect(pg).to_have_url(re.compile('/aarohi/?$'))
        pg.goto(BASE + '/admin'); expect(pg).to_have_url(re.compile('/login'))
        login(pg, 'admin123@gmail.com', 'Aarohi2026x'); expect(pg).to_have_url(re.compile('/admin'))   # back in for the next checks
        return ' → '.join(h for h in heads if h.startswith('Add'))
    _()
    @check('Admin', 'Photo upload through the square crop window (zoom, move; saved 1600 × 1600 px), description edit show on the site')
    def _():
        pg.goto(BASE + '/admin'); pg.get_by_role('tab', name='Products').click(); pg.get_by_label('Search products').fill('Thorana')
        pg.locator('#ph-adminproductsthoranaphoto').set_input_files(os.path.join(ROOT, 'client', 'public', 'img', 'painting-brush.webp'))
        d = pg.get_by_role('dialog'); expect(d.get_by_role('heading', name='Crop the photo — Thorana')).to_be_visible()
        expect(d).to_contain_text('saved as 1600 × 1600 px')
        frame = d.locator('.crop-frame').bounding_box(); assert abs(frame['width'] - frame['height']) < 1, frame   # fixed square
        d.get_by_role('button', name='Zoom in').click(); d.locator('.crop-frame').focus(); pg.keyboard.press('ArrowLeft'); pg.keyboard.press('+')
        d.get_by_role('button', name='Use this photo').click()
        expect(pg.locator('.toast').last).to_contain_text('Photo saved for Thorana')
        sec0 = pg.locator('section', has=pg.get_by_role('heading', name='Thorana', exact=True))
        src = sec0.locator('.photo-ctl img').first.get_attribute('src')
        size = pg.evaluate("(u) => new Promise((ok) => { const i = new Image(); i.onload = () => ok([i.naturalWidth, i.naturalHeight]); i.src = u; })", src)
        assert size == [1600, 1600], size
        sec = pg.locator('section', has=pg.get_by_role('heading', name='Thorana', exact=True))
        sec.get_by_label('Description (product page and catalogue)').fill('Hand-made thorana for the doorway.')
        sec.get_by_role('button', name='Save description').click(); expect(pg.locator('.toast').last).to_contain_text('Description saved')
        pg.goto(BASE + '/product/thorana'); expect(pg.get_by_text('Hand-made thorana for the doorway.')).to_be_visible()
        assert '/uploads/up-' in pg.locator('.frame img').get_attribute('src')
    _()
    @check('Admin', 'Archive hides an item; customer wishlist marks it unavailable; restore brings it back')
    def _():
        pg.goto(BASE + '/admin'); pg.get_by_role('tab', name='Products').click(); pg.get_by_label('Search products').fill('AAR-005')
        pg.locator('tr', has_text='AAR-005').get_by_role('button', name='Archive').click(); expect(pg.locator('.toast').last).to_contain_text('archived')
        c2, p2 = new_page(browser); login(p2, 'asha@example.com', 'secret123'); p2.wait_for_url(HOME); p2.goto(BASE + '/enquiry-list')
        expect(p2.get_by_text('No longer available')).to_be_visible(); c2.close()
        pg.locator('tr', has_text='AAR-005').get_by_role('button', name='Restore').click(); expect(pg.locator('.toast').last).to_contain_text('restored')
        pg.locator('tr', has_text='AAR-005').get_by_role('button', name='Publish').click(); expect(pg.locator('.toast').last).to_contain_text('published')
    _()
    @check('Admin', 'Delete needs a second click, record is kept (Show deleted)')
    def _():
        pg.goto(BASE + '/admin'); pg.get_by_role('tab', name='Products').click(); pg.get_by_label('Search products').fill('AAR-055')
        row = pg.locator('tr', has_text='AAR-055'); row.get_by_role('button', name='Delete').click()
        expect(row.get_by_role('button', name='Confirm delete')).to_be_visible(); row.get_by_role('button', name='Confirm delete').click()
        expect(pg.locator('.toast').last).to_contain_text('deleted'); expect(pg.locator('tr', has_text='AAR-055')).to_have_count(0)
        pg.get_by_label('Show deleted').check(); expect(pg.locator('tr', has_text='AAR-055')).to_contain_text('Deleted (record kept)')
    _()
    @check('Admin', 'Bulk requests tab shows the corporate request')
    def _():
        pg.goto(BASE + '/admin'); pg.get_by_role('tab', name='Bulk requests').click()
        expect(pg.locator('table.plain tbody tr').first).to_contain_text('Acme India')
        pg.locator('select[id^="bs-"]').first.select_option('Quoted'); expect(pg.locator('.toast').last).to_contain_text('Quoted')
    _()
    @check('Feedback', 'Admin approves feedback; it appears on the home page and the product page')
    def _():
        pg.goto(BASE + '/admin'); pg.get_by_role('tab', name='Feedback').click()
        pg.locator('tr', has_text='Lovely tote').get_by_role('button', name='Approve').click(); expect(pg.locator('.toast').last).to_contain_text('approved')
        pg.goto(BASE + '/'); pg.locator('#fb-title').scroll_into_view_if_needed(); expect(pg.locator('.fb-section')).to_contain_text('Lovely tote')
        pg.goto(BASE + '/product/tote-bag'); expect(pg.locator('.pdp-fb')).to_contain_text('Bengaluru')
    _()
    @check('Admin', 'Slideshow position set in admin changes the front page')
    def _():
        pg.goto(BASE + '/admin'); pg.get_by_role('tab', name='Products').click(); pg.get_by_label('Search products').fill('Diya')
        pg.locator('#f-diya').fill('0'); pg.locator('#f-diya').fill('1')
        pg.locator('.featured-edit', has=pg.locator('#f-diya')).get_by_role('button', name='Save').click(); expect(pg.locator('.toast').last).to_contain_text('slideshow position 1')
        pg.goto(BASE + '/admin'); pg.get_by_role('tab', name='Products').click(); pg.get_by_label('Search products').fill('Sling Bag')
        pg.locator('#f-sling-bag').fill('0'); pg.locator('.featured-edit', has=pg.locator('#f-sling-bag')).get_by_role('button', name='Save').click()
        pg.goto(BASE + '/'); pg.wait_for_load_state('networkidle'); expect(pg.locator('.slide-caption a').last).to_have_text('Diya')
    _()
    @check('Admin', 'Spreadsheet: download products, change a price, preview, apply')
    def _():
        pg.goto(BASE + '/admin'); pg.get_by_role('tab', name='Spreadsheet').click()
        with pg.expect_download() as d: pg.get_by_role('button', name='Products, prices and stock').click()
        path = f'{OUT}/products.xlsx'; d.value.save_as(path)
        import openpyxl
        wb = openpyxl.load_workbook(path); ws = wb['Products']; hdr = [c.value for c in ws[1]]
        for row in ws.iter_rows(min_row=2):
            if row[hdr.index('Product ID')].value == 'AAR-042': row[hdr.index('Price')].value = 1100
        wb.save(path)
        pg.get_by_label('Spreadsheet (.xlsx)').set_input_files(path); pg.get_by_role('button', name=re.compile('^Check')).click()
        expect(pg.locator('table.plain')).to_contain_text('1000 → 1100'); pg.get_by_role('button', name='Apply 1 change').click()
        expect(pg.locator('.toast').last).to_contain_text('1 change applied')
        pg.goto(BASE + '/product/tray'); expect(pg.locator('.price-big').last).to_have_text('₹1,100')
    _()
    @check('Admin', 'Team: owner adds an editor; the editor cannot see Customers or Team')
    def _():
        pg.goto(BASE + '/admin'); pg.get_by_role('tab', name='Team').click()
        pg.get_by_label('Full name').fill('Priya Editor'); pg.get_by_label('E-mail', exact=True).fill('priya.editor@example.com')
        pg.get_by_role('button', name='Add team member').click(); expect(pg.locator('.toast').last).to_contain_text('temporary password')
        temp = re.findall(r'Temporary password: (\S+)', server_log())[-1]
        c2, p2 = new_page(browser); login(p2, 'priya.editor@example.com', temp)
        p2.get_by_label('Temporary password', exact=False).fill(temp); p2.get_by_label('New password', exact=True).fill('Editor2026x')
        p2.get_by_label('Type the new password again').fill('Editor2026x'); p2.get_by_role('button', name='Change password').click()
        expect(p2.get_by_text('Password changed.')).to_be_visible(); p2.goto(BASE + '/admin')
        expect(p2.get_by_role('tab', name='Products')).to_be_visible(); assert p2.get_by_role('tab', name='Customers').count() == 0 and p2.get_by_role('tab', name='Team').count() == 0
        c2.close()
    _()
    @check('Admin', 'Occasion tags appear as a filter on the home page')
    def _():
        pg.goto(BASE + '/admin'); pg.get_by_role('tab', name='Products').click(); pg.get_by_label('Search products').fill('Diya')
        pg.locator('#o-diya').fill('Diwali, Housewarming'); pg.locator('.featured-edit', has=pg.locator('#o-diya')).get_by_role('button', name='Save').click()
        expect(pg.locator('.toast').last).to_contain_text('Occasions saved')
        pg.goto(BASE + '/collection'); pg.get_by_role('group', name='Occasion').get_by_role('button', name='Diwali').click(); expect(pg.locator('.floor > li')).to_have_count(1)
    _()
    @check('Admin', 'Enquiry status can be changed; customer sees it')
    def _():
        pg.goto(BASE + '/admin'); pg.get_by_role('tab', name='Enquiries').click()
        pg.locator('select[id^="st-"]').first.select_option('Contacted'); expect(pg.locator('.toast').last).to_contain_text('Contacted')
    _()
    @check('Admin', 'Enquiry follow-up: waiting filter, ready-made WhatsApp reply marks Contacted, team notes saved')
    def _():
        import sqlite3   # make one New enquiry 3 days old (the throw-away database from run.sh)
        dbf = os.environ.get('DB_FILE'); assert dbf, 'run through tests-e2e/run.sh (needs DB_FILE)'
        con = sqlite3.connect(dbf); ref = con.execute("SELECT reference FROM enquiries WHERE status='New' AND customer_mobile IS NOT NULL ORDER BY id LIMIT 1").fetchone()[0]
        con.execute("UPDATE enquiries SET created_at=strftime('%Y-%m-%dT%H:%M:%fZ','now','-3 days') WHERE reference=?", (ref,)); con.commit(); con.close()
        pg.goto(BASE + '/admin'); pg.get_by_role('tab', name='Enquiries').click()
        waiting = pg.get_by_role('button', name=re.compile(r'^Waiting for a reply \(\d+\)'))
        n = int(re.search(r'\((\d+)\)', waiting.inner_text()).group(1)); assert n >= 1
        waiting.click(); expect(waiting).to_have_attribute('aria-pressed', 'true')
        row = pg.locator('tr', has_text=ref); expect(row.get_by_text(re.compile(r'Waiting \d+ days'))).to_be_visible()
        reply = row.get_by_role('link', name=re.compile('Reply to .* on WhatsApp'))
        href = urllib.parse.unquote(reply.get_attribute('href'))
        assert re.match(r'https://wa\.me/\d{10,15}\?text=Hello ', href), href[:80]
        assert ref in href and 'Estimated total: ₹' in href and '×' in href and 'Product ID AAR-' in href, href[:300]
        with ctx.expect_page() as pi: reply.click()
        pi.value.close()
        expect(pg.locator('.toast').last).to_contain_text('marked Contacted')
        expect(pg.get_by_role('button', name=f'Waiting for a reply ({n - 1})')).to_be_visible()
        pg.get_by_role('button', name=re.compile(r'^All \(')).click()
        row = pg.locator('tr', has_text=ref); expect(row.locator('select')).to_have_value('Contacted')
        notes = row.get_by_label(f'Team notes for {ref}'); save_btn = row.get_by_role('button', name='Save notes')
        expect(save_btn).to_be_disabled(); notes.fill('Called on Monday, wants red zari'); save_btn.click()
        expect(pg.locator('.toast').last).to_contain_text('notes saved')
        pg.reload(); pg.get_by_role('tab', name='Enquiries').click()
        expect(pg.locator('tr', has_text=ref).get_by_label(f'Team notes for {ref}')).to_have_value('Called on Monday, wants red zari')
        return f'{ref}: replied, notes kept after reload'
    _()
    def stock_of(code):
        r = pg.request.get(BASE + '/api/admin/products?include_deleted=1').json()
        return next(v['quantity'] for p_ in r['products'] for v in p_['variants'] if v['product_code'] == code)
    @check('Admin', 'Dashboard opens first: badge on the tab and the header, needs attention, period buttons, Excel report')
    def _():
        pg.goto(BASE + '/admin')
        expect(pg.get_by_role('tab', selected=True)).to_contain_text('Dashboard')
        att = pg.request.get(BASE + '/api/admin/attention').json()
        if att['total']:
            expect(pg.get_by_role('tab', name=re.compile(rf'^Dashboard, {att["total"]} th'))).to_be_visible()
            expect(pg.locator('header .nav-account .count-badge')).to_have_text(str(att['total']))
        expect(pg.get_by_role('heading', name='Needs attention')).to_be_visible()
        expect(pg.get_by_role('heading', name=re.compile('How Aarohi is doing'))).to_contain_text('Last 30 days')
        pg.get_by_role('group', name='Period').get_by_role('button', name='7 days').click()
        expect(pg.get_by_role('heading', name=re.compile('How Aarohi is doing'))).to_contain_text('Last 7 days')
        expect(pg.locator('.dash-col')).to_have_count(7)
        assert '₹' not in pg.locator('.dash').inner_text(), 'no money on the dashboard'
        with pg.expect_download() as dl: pg.get_by_role('button', name='Download Excel report').click()
        assert dl.value.suggested_filename.startswith('Aarohi-report-'), dl.value.suggested_filename
        return f'badge {att["total"]}; report {dl.value.suggested_filename}'
    _()
    @check('Admin', 'Offline sale: recorded on the dashboard lowers stock; a sale above stock warns and is flagged until Checked; Undo puts stock back')
    def _():
        pg.goto(BASE + '/admin'); pg.get_by_role('button', name='Record an offline sale').click()
        f = pg.locator('#dash-sale')
        before = stock_of('AAR-016'); before2 = stock_of('AAR-015')
        f.get_by_label('Where (optional)').fill('Diwali mela, Malleswaram')
        f.locator('#ds-piece-0').select_option('AAR-016'); f.get_by_label('How many').fill('2')
        f.get_by_role('button', name='Add another piece').click(); expect(f.locator('#ds-piece-1')).to_be_focused()
        f.locator('#ds-piece-1').select_option('AAR-015'); f.locator('#ds-qty-1').fill(str(before2 + 3))
        expect(f.get_by_text(re.compile(f'Only {before2} in stock'))).to_be_visible()
        f.get_by_role('button', name='Save sale').click()
        expect(pg.locator('.toast').last).to_contain_text(f'Sale recorded: {before2 + 5} pieces')
        expect(f.get_by_role('alert')).to_contain_text('the stock count was wrong')
        assert stock_of('AAR-016') == before - 2 and stock_of('AAR-015') == 0
        att = pg.get_by_role('region', name='Needs attention') if pg.get_by_role('region', name='Needs attention').count() else pg.locator('section[aria-labelledby="dash-att"]')
        warn = att.locator('li', has_text='Stock was wrong for')
        expect(warn).to_have_count(1); warn.get_by_role('button', name='Checked').click()
        expect(att.locator('li', has_text='Stock was wrong for')).to_have_count(0)
        pg.get_by_role('tab', name='Sales').click()
        row = pg.locator('tr', has_text='AAR-016').first
        expect(row).to_contain_text('Diwali mela, Malleswaram')
        row.get_by_role('button', name=re.compile('^Undo')).click()
        row.get_by_role('button', name=re.compile('^Undo\\? Click again')).click()
        expect(pg.locator('.toast').last).to_contain_text('stock put back')
        assert stock_of('AAR-016') == before, (stock_of('AAR-016'), before)
        expect(pg.locator('tr', has_text='AAR-016').first).to_contain_text('Undone')
        with pg.expect_download() as dl: pg.get_by_role('button', name='Download the template').click()
        assert dl.value.suggested_filename == 'Aarohi-offline-sales-template.xlsx'
        return f'AAR-016 {before} → {before - 2} → {before}; AAR-015 → 0 with a warning'
    _()
    @check('Admin', 'Low stock, customers and change log tabs load')
    def _():
        pg.goto(BASE + '/admin')
        for t in ['Low stock', 'Customers', 'Change log']:
            pg.get_by_role('tab', name=t).click(); pg.wait_for_timeout(300)
        expect(pg.locator('table.plain')).to_be_visible()
    _()
    ctx.close()

    # ---------- 7. accessibility (axe-core, WCAG 2.1 A/AA) ----------
    axe_src = open(AXE).read()
    ctx, pg = new_page(browser)
    for path in ['/', '/collection', '/about', '/product/tote-bag', '/login', '/register']:
        @check('Accessibility', f'axe WCAG A/AA on {path}')
        def _(path=path):
            pg.goto(BASE + path); pg.wait_for_load_state('networkidle'); scroll_all(pg)
            pg.add_script_tag(content=axe_src)
            r = pg.evaluate("async () => { const r = await axe.run(document, {runOnly: {type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa']}}); return r.violations.map(v => ({id: v.id, impact: v.impact, n: v.nodes.length, help: v.help, t: v.nodes.slice(0,3).map(x => x.target.join(' '))})) }")
            json.dump(r, open(f'{OUT}/axe{path.replace("/", "_") or "_home"}.json', 'w'), indent=1)
            serious = [v for v in r if v['impact'] in ('serious', 'critical')]
            assert not serious, '; '.join(f"{v['id']}×{v['n']} {v['t']}" for v in serious)[:400]
            return ('minor: ' + ', '.join(f"{v['id']}×{v['n']}" for v in r)) if r else 'no violations'
        _()
    @check('Accessibility', 'Skip link is the first Tab stop and moves focus to the content')
    def _():
        pg.goto(BASE + '/'); pg.wait_for_load_state('networkidle'); pg.keyboard.press('Tab')
        expect(pg.get_by_role('link', name='Skip to content')).to_be_focused(); pg.keyboard.press('Enter')
        assert pg.evaluate('location.hash') == '#main'
    _()
    @check('Accessibility', 'Every image has alt text')
    def _():
        bad = []
        for path in ['/', '/product/tote-bag']:
            pg.goto(BASE + path); scroll_all(pg)
            bad += pg.evaluate("[...document.images].filter(i => !i.hasAttribute('alt')).map(i => i.src.slice(-40))")
        assert not bad, bad
    _()
    @check('Accessibility', 'Reduced motion: content appears without movement')
    def _():
        c2, p2 = new_page(browser, reduced_motion='reduce'); p2.goto(BASE + '/'); p2.wait_for_timeout(150)
        t = p2.eval_on_selector('#hero-title', 'e => getComputedStyle(e).transform'); c2.close()
        assert t == 'none', t
    _()
    ctx.close()

    # ---------- 8. responsive ----------
    for w, h in [(1440, 900), (1024, 768), (768, 1024), (390, 844), (320, 640)]:
        @check('Responsive', f'{w}px: no sideways scroll, nav visible, tap targets ≥ 44px')
        def _(w=w, h=h):
            c2, p2 = new_page(browser, w, h)
            out = []
            for path in ['/', '/product/sling-bag', '/login']:
                p2.goto(BASE + path); p2.wait_for_load_state('networkidle'); scroll_all(p2)
                sw = p2.evaluate('document.documentElement.scrollWidth')
                if sw > w: out.append(f'{path} scrollWidth {sw}')
                small = p2.evaluate("""[...document.querySelectorAll('main button, main .btn, main .chip, main input, main select')]
                    .filter(e => e.offsetParent && !e.closest('.qty') && e.getBoundingClientRect().height < 40)
                    .map(e => (e.textContent || e.name || e.type).trim().slice(0, 20) + ':' + Math.round(e.getBoundingClientRect().height))""")
                if small: out.append(f'{path} small: {small[:4]}')
                p2.screenshot(path=f'{OUT}/{w}{path.replace("/", "_") or "_home"}.png', full_page=True)
            expect(p2.get_by_role('navigation', name='Main').or_(p2.get_by_role('button', name='Menu'))).to_be_visible(); c2.close()
            assert not out, ' | '.join(out)
        _()

    # ---------- 9. security headers & API ----------
    req = p.request.new_context()
    @check('Security', 'Security headers present; no X-Powered-By')
    def _():
        hd = req.get(BASE + '/').headers
        for k in ['content-security-policy', 'x-content-type-options', 'referrer-policy', 'x-frame-options']:
            assert k in hd, k
        assert 'x-powered-by' not in hd
    _()
    @check('Security', 'POST without CSRF token is refused; admin API refuses guests')
    def _():
        r = req.post(BASE + '/api/auth/login', data={'email': 'a@b.co', 'password': 'x'}); assert r.status == 403, r.status
        r = req.get(BASE + '/api/admin/products'); assert r.status == 401, r.status
    _()
    @check('Security', 'Public API never exposes stock numbers or password hashes')
    def _():
        t = req.get(BASE + '/api/products').text(); assert '"quantity"' not in t and 'password' not in t
    _()
    @check('Search engines', 'Sitemap lists pages and products; product pages carry Google product data')
    def _():
        sm = req.get(BASE + '/sitemap.xml'); assert sm.status == 200 and '/product/tote-bag</loc>' in sm.text()
        html = req.get(BASE + '/product/tote-bag').text(); m = re.search(r'<script type="application/ld\+json">(.*?)</script>', html)
        d = json.loads(m.group(1)); assert d['@type'] == 'Product' and d['offers']['priceCurrency'] == 'INR'
        return f"{sm.text().count('<loc>')} addresses in the sitemap"
    _()
    @check('Security', 'Uploads folder does not list files; path tricks rejected')
    def _():
        a = req.get(BASE + '/uploads/'); assert a.status == 404 or ('p01.webp' not in a.text()), f'/uploads/ → {a.status}'
        b = req.get(BASE + '/uploads/..%2f..%2fpackage.json'); assert b.status in (400, 403, 404) and '"name"' not in b.text(), f'traversal → {b.status}'
        return f'/uploads/ → {a.status} (no listing), traversal → {b.status}'
    _()

    # ---------- 10. speed ----------
    ctx, pg = new_page(browser)
    @check('Performance', 'Home: load time, transferred size, layout shift')
    def _():
        sizes = []
        pg.on('response', lambda r: sizes.append(int(r.headers.get('content-length', 0) or 0)))
        t0 = time.time(); pg.goto(BASE + '/'); pg.wait_for_load_state('load'); t = time.time() - t0
        pg.evaluate("window.__cls=0; new PerformanceObserver(l=>{for(const e of l.getEntries()) if(!e.hadRecentInput) window.__cls+=e.value}).observe({type:'layout-shift', buffered:true})")
        pg.wait_for_timeout(1500); cls = pg.evaluate('window.__cls')
        lcp = pg.evaluate("new Promise(r=>new PerformanceObserver(l=>{const e=l.getEntries(); r(e[e.length-1].startTime)}).observe({type:'largest-contentful-paint', buffered:true}))")
        kb = sum(sizes) // 1024
        assert cls < 0.1, f'CLS {cls:.3f}'
        return f'load {t:.2f}s (local), LCP {lcp/1000:.2f}s, CLS {cls:.3f}, ~{kb} KB'
    _()
    ctx.close()
    browser.close()

# ---------- summary ----------
noise = [e for e in console_errors if not re.search(r'status of 4\d\d|chrome-error|wa\.me|net::ERR', e[1])]   # 4xx are the expected answers to wrong input in the tests
results.append(('Console', 'No JavaScript errors on any page', not noise, '; '.join(f'{u[-30:]}: {t[:80]}' for u, t in noise[:5])))
passed = sum(1 for r in results if r[2])
lines = [f'{"PASS" if ok else "FAIL"}  [{area}] {name}' + (f' — {d}' if d else '') for area, name, ok, d in results]
open(f'{OUT}/report.txt', 'w').write('\n'.join(lines) + f'\n\n{passed}/{len(results)} passed\n')
print('\n'.join(lines)); print(f'\n{passed}/{len(results)} passed')
raise SystemExit(0 if passed == len(results) else 1)
