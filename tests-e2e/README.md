# Browser tests (end to end)

`qa_suite.py` drives the real website in Chromium with Playwright: 93 checks covering every page, the option picker,
accounts (register, e-mail link, SMS code, lockout, password reset), the enquiry list and totals, enquiries without an
account, WhatsApp/e-mail enquiries, all three catalogues, the admin (first login, add, publish, price, photo,
description, archive, delete, enquiry status, team, spreadsheet), accessibility (axe-core WCAG 2.1 A/AA, keyboard,
skip link, reduced motion), five screen widths, security headers and CSRF, and page speed.

## Run
Once:
```bash
cd client && npm ci && npm run build && cd ..
cd server && npm ci && cd ..
npm ci --prefix tests-e2e
pip install playwright==1.63.0 && python3 -m playwright install chromium
```
Then:
```bash
sh tests-e2e/run.sh
```
It starts a throw-away server (fresh database, seeded, test admin `admin123@gmail.com`) on port 3100 (`PORT=` to
change), runs the checks, then stops it and deletes its data. Your own `server/data` is not touched. Each check
prints as it runs; exit code 0 = all passed. Screenshots and `report.txt` go to /tmp/qa (`QA_OUT`).
`last-report.txt` is the latest full run. Set `CHROMIUM_PATH` to use a browser that is already installed.

To run against a server you started yourself: `BASE_URL=http://localhost:3000/aarohi SERVER_LOG=<its log file>
python3 tests-e2e/qa_suite.py` (the tests read e-mail links and SMS codes from the log, so it needs
`MAIL_TRANSPORT=console` and `SMS_PROVIDER=console`, and a freshly seeded database: the tests change products).

## Screen sizes
`responsive_sweep.py` (`sh tests-e2e/run.sh responsive`) opens 20 pages (including admin tabs) at 13 sizes (280 px folding phone to 2560 px monitor, phones sideways, tablets)
plus 200% zoom, and reports sideways scrolling, anything sticking out, cut-off text, tiny text and small tap targets.
`ONLY=390,1440` limits the sizes. Screenshots go to /tmp/rs (RS_OUT). Latest result: last-responsive.json (`{}` = no problems, 17 Nov 2026: 13 sizes × 20 pages + 200% zoom).

## Analytics check (Node, no Python)
`analytics_check.cjs` checks the Google Analytics consent banner and events with a test ID (Google is never contacted).
How to start the test server and run it: see the comment at the top of the file. 29 checks, exit code 0 = passed.
