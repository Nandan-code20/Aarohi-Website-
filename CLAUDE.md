# CLAUDE.md — Aarohi (Dream School Foundation)

Website for Aarohi: handmade fabric bags, pouches, sleeves and festive décor made by women artisans of
Dream School Foundation, Bangalore. Customers **enquire** (WhatsApp / e-mail); there is no online payment.
Lives at `www.dsfindia.org/aarohi` next to DSF's WordPress site (fallback: `aarohi.dsfindia.org`).

**Do not change the stack.** React 18 + Vite + Motion (`client/`), Node.js 20+ + Express + SQLite (`server/`).

## Run, build, test
```bash
cd client && npm ci && npm run build          # builds for /aarohi/ into client/dist (VITE_BASE=/ for a subdomain)
cd server && npm ci && cp .env.example .env
npm run seed                                  # only on an empty database (refuses to run twice)
npm run create-admin -- admin123@gmail.com 'admin@123'   # local only; refused with NODE_ENV=production
npm run launch-check                          # what must be fixed before going live (docs/LAUNCH-CHECKLIST.md)
npm start                                     # http://localhost:3000/aarohi  (serves client/dist)
npm test                                      # node:test + supertest, 81 tests, temp DB per file
```
Dev: keep `npm start` in `server/`, run `npm run dev` in `client/`, open http://localhost:5173/aarohi/ (Vite proxies `/aarohi/api` and `/aarohi/uploads`).
Browser checks: `sh tests-e2e/run.sh` (105 checks, throw-away seeded server on port 3100) and `sh tests-e2e/run.sh responsive`; setup in `tests-e2e/README.md`.

**Definition of done for every task:** `npm test` passes in `server/`, `npm run build` passes in `client/`,
tests added/updated, `CHANGELOG.md` updated, one commit with a clear message.

## Layout
```
server/src/app.js          express app: helmet CSP, rate limits, routers, SPA shell with per-page meta/OG/JSON-LD, sitemap
server/src/config.js       ALL settings from env vars (documented in server/.env.example)
server/src/schema.sql      tables (idempotent CREATE IF NOT EXISTS)
server/src/db.js           opens SQLite (WAL) + additive migrations in migrate() — new columns go here
server/src/routes/*.js     auth, admin (products), customer (wishlist/enquiries), bulk, feedback, team, sales (offline sales + dashboard)
server/src/lib/            catalogue (IDs/SKUs, public listing), mailer, sms, audit, text, security
server/test/*.test.js      add new test files to the "test" script in server/package.json
client/src/App.jsx         routes + CSS import order (tokens → styles → theme → ui; last wins)
client/src/pages/          Home, Collection (/collection: categories + full collection), Product, Wishlist (enquiry list), Corporate, Info (About/FAQ/Contact/Privacy/Terms), Auth, Feedback
client/src/admin/Admin.jsx admin tabs (Dashboard.jsx and Sales.jsx are separate: dashboard + offline sales)
client/src/content/        editable wording (site.js: ORG, FAQ, BULK, LEGAL; home.js)
client/src/motion.js       shared Motion helpers that respect reduced motion
client/src/demo/           static preview build (vite.demo.config.js) with demo data
deploy/                    VPS: systemd unit, nginx files, install/update/backup/run scripts (see docs/DEPLOYMENT.md)
                           godaddy/: `sh deploy/godaddy/make-package.sh` → zip for GoDaddy Node.js Apps (docs/GODADDY.md)
docs/                      DECISIONS.md (owner decisions — read before changing behaviour), DESIGN.md, DEPLOYMENT.md
```

## Server conventions
- CommonJS, `better-sqlite3` synchronous queries with `?` placeholders (never string-built SQL from input).
- Route modules export `function (limits) → express.Router()`; admin parts as `module.exports.admin = () => Router`,
  mounted under `/api/admin` behind `requireAdmin` in `app.js`.
- Validate every body with **zod**; on failure respond `400 { error: 'VALIDATION', message, fields: [{field, message}] }`.
  Other errors: `{ error: 'CODE', message: 'Plain sentence for the visitor.' }`.
- Public forms (see `routes/bulk.js`): no account, `limits.enquiry` rate limit, hidden `website` honeypot (bots get a fake 201),
  required `consent: true`, mobile via `normaliseMobile`, reference like `AB-XXXXXX`, receipt mail to sender + alert to
  `config.notifyEmail` via `mailer.send(...).catch(log)` (never block the response), `audit.log(...)` on create/status change.
- Statuses are a fixed list validated with `z.enum`; admin PATCH `/:ref` changes status and logs `{status:[before,after]}`.
- All POST/PATCH need the `X-CSRF-Token` header (= `aarohi_csrf` cookie). Tests use `client(app)` from `test/helpers.js`.
- Everything is under `config.basePath` (`/aarohi`); cookies are scoped to it. Never hard-code `/aarohi` — use `BASE_PATH`/`APP_URL`.
- Uploaded product photos: cropped square in Admin (`admin/PhotoCrop.jsx`), base64 JSON → `sharp` → always 1600 × 1600 WebP
  (EXIF stripped) + square 480/960 copies. `/uploads` is **public static**. Big JSON bodies only on the routes listed in app.js.
  Customer files (custom-order pictures) go to `config.privateDir` (`PRIVATE_UPLOADS_DIR`) and are served only by an admin route.
- Prices: whole rupees (INTEGER). Public API never exposes stock numbers; prices public only when `SHOW_PRICES=true`.
- Stock changes only by hand (Admin, spreadsheet) or by an offline sale (`routes/sales.js`, which also logs it); the admin
  dashboard shows counts and pieces, never money (owner, 25 Nov 2026).
- New settings: add to `config.js` **and** `.env.example` with a comment (and `deploy/aarohi.env.example` if production needs it).
- Production layout (VPS): code in /opt/aarohi/releases/<date> (current → live), settings /etc/aarohi/aarohi.env (linked as
  server/.env), data /var/lib/aarohi, backups /var/backups/aarohi. The systemd unit makes everything else read-only:
  the app must write only under DB_FILE's folder, UPLOADS_DIR and PRIVATE_UPLOADS_DIR.
- Database changes: additive only (new tables / `ALTER TABLE ADD COLUMN` in `db.js` migrate()), so `deploy/update.sh` can roll back.

## Client conventions
- ESM, function components + hooks, no state library (`state.jsx` context). Fetch only through `api()` in `api.js`.
- Every path to an image/PDF/API goes through `asset()` / `BASE` from `base.js` (site works under any base path).
- Money: `rupees(n)` → `₹1,234` (en-IN). Never show stock counts to customers ("Available" / "Made to order").
- Forms: reuse `Field` from `pages/Auth.jsx`, `.form`, `.field`, `.help`, `.err`, `aria-invalid` + `aria-describedby`,
  `form-error` with `role="alert"`, honeypot `.hp`, consent tick-box linking to `/privacy`, busy text on the button.
- Owner-editable wording lives in `content/*.js`; values left `null` are not shown. Don't invent claims (impact numbers,
  years, materials) — mark unconfirmed copy with a `CONFIRM` comment.
- Analytics: call `track(name, params)` from `lib/analytics.js` only after a successful action; it does nothing without
  consent or on /admin. Params must never include personal data or free text. WhatsApp links (`https://wa.me/…`) are
  counted automatically; add `data-track="place"` to name a new one. Check with `node tests-e2e/analytics_check.cjs`.
- Speed (17 Nov 2026): every page except Home is loaded with React.lazy in App.jsx — keep Home's imports light
  (shared bits like the form field live in components/, not in a page). The server puts products + settings in the
  page (`#aarohi-data`, read once in state.jsx); keep that JSON escaped (`<` → `\u003c`).
- Preview page for claude.ai: `npx vite build --config vite.demo.config.js`, then
  `SPLIT=1 OUT=<dir>/aarohi-preview.html CATALOGUE_PDF_URL=catalogue/Aarohi-Catalogue-2026.pdf node scripts-inline.mjs`
  and publish the page with the files listed in `<dir>/files.json` (plus the catalogue PDF).
- Links that leave the site (other websites, WhatsApp, e-mail) are caught by `components/LeaveDialog.jsx`, which asks
  first and opens a new tab; code that opens an address itself calls `leave(url)` from `lib/leave.js` (never `window.open`).
- Set `document.title` per page; add new public pages to the sitemap list in `server/src/app.js` and to footer/menu links in `Layout.jsx`.

## Design rules (docs/DESIGN.md)
- Mobile-first; checked from 280 px to 2560 px; no horizontal scroll; tap targets ≥ 44 px (pills ≥ 40 px).
- Motion: only `transform`/`opacity`; UI motion ≤ 300 ms with ease-out (`EASE` in `motion.js`); section reveals once on scroll;
  hover effects only under `(hover: hover) and (pointer: fine)`; no `transition: all`, no `ease-in`, no `scale(0)`.
  **Reduced motion:** `MotionConfig reducedMotion="user"` + `useRise/useReveal/useSettle` drop transforms and keep short fades; CSS drops transforms.
- Section reveals (`useReveal`): 350 ms fade + 8 px rise, ≤ 3 × 40 ms stagger, start 25% below the fold; never on repeated
  items (product grid, Instagram). No `backdrop-filter` on scrolling/sticky things. (Owner, 20 Nov 2026: smooth, minimal.)
- High-frequency things (nav, admin tables) are instant; page changes only fade in over 180 ms (opacity, `.page-in`). Admin is quiet: table rows, no decoration.
- Contrast ≥ 4.5:1; real lists/labels; focus rings visible; skip link.
- No third-party requests from the visitor's browser before they opt in or click: Instagram pictures are copied to our
  server (lib/instagram.js); Google Analytics only after consent; the Google map only after "Show map"; fonts are self-hosted.
- Text left-aligned; prices in ₹; enquiry, not "buy".
- ⚠ **Open question (see below):** palette, typeface and corner shape.

### Design-system state — CONFLICT to resolve with the owner
`docs/DESIGN.md` has three layers that disagree:
1. Original system (29 Oct): cream `#f9f6f0`, deep blue `#1e3a8a` field, terracotta `#c05a3b` actions, forest green
   `#2f5d46`; **Anek Latin** only; **square corners**; no shadows at rest.
2. "Back to the prototype's look" (4 Nov): Segoe UI / Georgia, 8–12 px corners (`theme.css`).
3. What the code ships today (CHANGELOG Phase 1–3, `tokens.css` + `ui.css` loaded last): website.zip look — terracotta
   `#B5502E`, maroon `#7A2B29`, cream `#FBF3E6`, olive, gold; **Fraunces** headings + **Work Sans** body; pill buttons,
   rounded cards with shadows. Anek Latin is loaded but used only for the catalogue PDFs.
**Owner, 5 Nov 2026: keep the current (layer 3) look for Phase 2.** A "quiet pass" (no shadows/labels, shorter home
page) was tried on 6 Nov 2026 and **reverted at the owner's request** — don't change the look without asking. New UI must **reuse existing classes and tokens** (`.btn`, `.pill`, `.field`, `.form`,
`var(--…)` from `tokens.css`) so it matches the pages around it, and must not introduce a third look.
