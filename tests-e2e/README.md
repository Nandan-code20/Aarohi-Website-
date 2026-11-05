# Browser tests (end to end)

`qa_suite.py` drives the real website in Chromium with Playwright: 66 checks covering every page, the option picker,
accounts (register, e-mail link, SMS code, lockout, password reset), wishlist and totals, WhatsApp/e-mail enquiries,
all three catalogues, the admin (add, publish, price, photo, description, archive, delete, enquiry status),
accessibility (axe-core WCAG 2.1 A/AA, keyboard, skip link, reduced motion), five screen widths, security headers and
CSRF, and page speed.

Run on a freshly seeded local server (it creates accounts and changes products):
```
cd server && rm -rf data && npm run seed && npm run create-admin -- admin123@gmail.com 'admin@123'
npm start > /tmp/srv.log 2>&1 &            # the tests read e-mail links and SMS codes from this log
cd .. && pip install playwright && python -m playwright install chromium
npm i --prefix /tmp/qa axe-core@4.10.2
AXE_JS=/tmp/qa/node_modules/axe-core/axe.min.js python3 tests-e2e/qa_suite.py
```
Screenshots and a report go to /tmp/qa (set QA_OUT to change). `last-report.txt` is the latest run.

## Screen sizes
`responsive_sweep.py` opens 13 pages at 13 sizes (280 px folding phone to 2560 px monitor, phones sideways, tablets)
plus 200% zoom, and reports sideways scrolling, anything sticking out, cut-off text, tiny text and small tap targets.
`ONLY=390,1440` limits the sizes. Screenshots go to /tmp/rs (RS_OUT). Latest results: last-responsive-*.json (empty = no problems).

## Analytics check (Node, no Python)
`analytics_check.cjs` checks the Google Analytics consent banner and events with a test ID (Google is never contacted).
How to start the test server and run it: see the comment at the top of the file. 29 checks, exit code 0 = passed.
