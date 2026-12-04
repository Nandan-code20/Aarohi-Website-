# Changelog — Aarohi redesign (website.zip look)

## Phase 0 — Safety check (5 Nov 2026)
- 0.1 Read both projects (read-only). No files changed.
- 0.2 Baseline in a clean sandbox: client build OK;
      server tests 35/35 pass; browser checks 93/93 pass
      (fresh database). Home: LCP 0.42 s, CLS 0.001, ~2 MB
      (local desktop).
      Note: qa_suite.py expects the project at
      /home/claude/aarohi-app (fixed path in one admin test).
      Note: README says 26 server tests; there are 35.
- 0.3 Started this changelog.

## Phase 1 — Foundation
- 1.1 Added design tokens from website.zip (no visible change yet).
      New: client/src/tokens.css (website.zip's 52 tokens +
      --dur-press 120ms). Edited: client/src/App.jsx (imports
      tokens.css first, so current styles still win on the 6 shared
      names). Check: build OK; server tests 35/35; browser checks
      93/93; screenshots unchanged to the eye.
- 1.2 Fonts: Fraunces (headings) + Work Sans (text), self-hosted via
      @fontsource-variable (no Google servers). Anek Latin kept for
      the catalogue PDFs. Edited: client/package.json,
      client/package-lock.json, client/src/App.jsx, client/src/tokens.css.
- 1.3 New client/src/ui.css (loaded last), the website.zip look:
      - old colour names now point at the new tokens (blue -> maroon,
        Georgia/Segoe -> Fraunces/Work Sans); old hero band recoloured
      - base text, headings, focus ring, skip link
      - buttons: pill shape, hover lift, press scale(0.97) 120 ms,
        focus ring, spinner while busy, success tick; variants
        primary / ghost / light / secondary / WhatsApp / e-mail / danger
      - form fields, chips, toast, skeleton (sweep uses transform)
      - ready for Phase 2: .band sections, eyebrow, product card,
        category card, feature list, stat row, quote card, pillars,
        gallery, testimonial card, info/contact cards, modal
      - two old "transition: all" rules replaced; reduced motion = no movement
- 1.4 New components: Button.jsx (blocks double clicks, spinner, tick),
      Modal.jsx (Esc / backdrop / close, Tab stays inside, scroll lock,
      focus returns; lightbox mode), Skeleton.jsx (card-shaped).
      Not used on pages yet (Phases 2-3). Tested on a separate test page.
- 1.5 Header (Layout.jsx + ui.css): cream bar that turns glassy with a
      shadow on scroll (fade only), pill search, ghost account button,
      enquiry-list pill with count (pulse kept), underline nav links,
      animated hamburger + floating phone menu (Esc and focus kept).
      Header stays on layer 50 so the catalogue viewer and enquiry
      drawer stay on top.
- 1.6 Footer (Layout.jsx): website.zip layout: dark, 4 columns, wordmark,
      DSF badge, all old links kept, contact from site.js only (WhatsApp
      +91 72047 83332, e-mail, Malleswaram address). Website.zip's
      newsletter box NOT copied (it does nothing). Round WhatsApp button.
      client/index.html: browser bar colour now cream.
- Phase 1 check: build OK; server tests 35/35; browser checks 93/93
  (incl. axe WCAG A/AA on 4 pages); Home LCP 0.56 s, CLS 0.006,
  ~2.17 MB (local; +0.18 MB fonts).

## Phase 2 — Home page
- 2.1 Optimised website.zip's 20 photos into client/public/img/site/
      (23 WebP: 20 photos + 3 small avatars for testimonials;
      6.5 MB -> 1.1 MB; longest side max 1600 px; EXIF/GPS removed).
      Alt texts listed in client/public/img/site/ALT-TEXTS.md.
      website.zip's alt text for "add this for about aarohi.jpg" does not
      match the photo (renamed zari-purse-embroidered.webp; flagged).
      Not used on pages yet. Build OK; server tests 35/35.
- 2.2-2.11 Home page rebuilt in website.zip order (approved "go for the whole phase"):
      hero -> trust strip -> story -> featured -> shop by category ->
      [full collection with filters, catalogue box, how an enquiry works:
      kept, placed here so no feature is lost] -> craftsmanship ->
      community (dark) -> gallery -> reviews -> contact -> footer.
      - Hero: existing slideshow (admin picks) as the main picture, zari purse
        floating, live "N handmade pieces" card.
      - Live data: featured = admin's slideshow picks; categories with live
        counts (a click filters the collection); gallery = product photos with
        lightbox (Modal); story stats = live counts.
      - Wording: new client/src/content/home.js. Unconfirmed website.zip claims
        (9+ years, 53%, natural & upcycled materials, every rupee...) replaced
        by confirmed wording; originals kept as "CONFIRM" comments.
      - Old "The women who make Aarohi" section merged into Community.
      - Reviews: website.zip testimonial cards; hidden while nothing is approved.
        The 3 website.zip quotes are added as PENDING by
        server/scripts/add-site-testimonials.js (seed + every start; never twice).
      - Contact: website.zip form (opens e-mail app, same message format, now
        checks required fields); info cards from site.js; map of the Malleswaram
        address, click-to-load (nothing from Google before "Show map").
        server/src/app.js: CSP frame-src allows https://www.google.com only.
      - site.js: replyTime = 'within 24 hours' (also shows on corporate and
        how-ordering pages).
      - motion.js: website.zip ease (.16,1,.3,1) and 80 ms stagger, site-wide.
      Files: client/src/pages/Home.jsx, client/src/pages/Feedback.jsx,
      client/src/content/home.js (new), client/src/content/site.js,
      client/src/ui.css, client/src/motion.js, server/src/app.js,
      server/seed/testimonials.js (new), server/scripts/add-site-testimonials.js
      (new), server/scripts/seed.js, server/package.json, start.sh, start.bat.
- Phase 2 check: build OK; server tests 35/35; browser checks 93/93 (incl. axe
  WCAG A/AA on the new home page); Home LCP 0.35 s, CLS 0.000, ~1.5 MB (local).
  Manual checks: category jump, lightbox keyboard/Esc/focus, contact status,
  map loads nothing before click, slideshow buttons clickable at 390/768/1440.
- Still open: +91 98440 60478 shown as "Office" on /contact (Phase 4 decision);
  privacy page should mention the optional Google map (Phase 4).

## Phase 3 — Shop pages
- 3.0 Listed every place a price appears (17 places; see chat). Admin,
      spreadsheets, database and the team's "New enquiry" e-mail keep prices.
- 3.1 Added the SHOW_PRICES switch (default false), no visible change yet.
      server/src/config.js (showPrices), server/src/app.js (/api/config also
      sends showPrices), server/.env.example (SHOW_PRICES=false, documented),
      client/src/state.jsx (reads it once; false until loaded or if it fails).
      Check: build OK; /api/config false by default, true with SHOW_PRICES=true;
      server tests 35/35; browser checks 93/93.

## Phase 2 (website features) — A. Fabric and colour filters (5 Nov 2026)
- Owner's sheet (Aarohi_Rearranged_Master_Product_Data-v2.xlsx, sent 5 Nov) is the same as the seed sheet
  (only the first header cell differs) and has no fabric or colour columns, so no values were imported.
  The team fills them in Admin or in Excel (below).
- Database: variants.fabric and variants.colours (comma-separated; added to existing databases on start).
  Typed values are tidied: trimmed, first letter capital, no repeats (" cotton , Zari; COTTON " -> "Cotton, Zari").
- API: every variant carries fabrics[] and colours[]; every product carries the fabrics[] and colours[] of its
  published variants (unpublished/archived variants are not offered as filters).
- Admin -> Products: Fabric and Colour boxes on every variant row (suggest words already used, so one filter is not
  split into "Cotton"/"Cottton"); Admin -> Add: the same two fields. Changes are in the change log.
- Admin -> Spreadsheet: products sheet has Fabric and Colour columns; uploading them shows the changes before applying;
  an empty cell clears the value; "Read me" sheet explains them.
- Home -> The full collection: Fabric and Colour pill groups next to Budget and Occasion (same look); each group
  stays hidden until some product has a value. Fabric + Colour together match only a product with ONE piece that has
  both. "Clear all" / "Show everything" reset them. Search also finds fabric and colour words.
- Product page: Fabric and Colour rows in the details table for the chosen piece; arriving from a filter opens the
  page on a matching piece (e.g. Colour: Blue opens the tote on its blue variant).
- Files: server/src/db.js, server/src/lib/text.js, server/src/lib/catalogue.js, server/src/routes/admin.js,
  server/src/routes/team.js, server/test/team.test.js, client/src/pages/Home.jsx, client/src/pages/Product.jsx,
  client/src/lib/search.js, client/src/admin/Admin.jsx, client/src/styles.css.
- Check: server tests 37/37 (2 new); client build OK; browser check at 390 and 1440 px: admin edit + save, filters,
  combined filter with no match, clear, product page opens on matching piece, no page errors, no sideways scroll.
- Not changed: when a visitor goes back from a product page the collection filters reset (as before, also budget
  and occasion).

## Phase 2 (website features) — B. Custom orders page (5 Nov 2026)
- New page /custom-orders (menu, footer, sitemap; linked from the Corporate page): intro, "How it works" (4 steps,
  reply time from site.js), "Ideas you can ask for" (4 cards with website.zip photos and their alt texts), and the form.
  Wording in client/src/content/custom.js; ideas marked CONFIRM (the team should confirm they take these on);
  minimum and lead time stay hidden until filled in.
- Form (no account): name, phone, e-mail, product type (list from the server), size, colours and fabric, quantity,
  needed-by date (future only), budget, reference picture, notes; privacy consent; hidden spam trap; errors next to
  each field and focus moves to the first one. Same pattern as the Corporate form.
- Reference picture: JPEG/PNG/WebP. Large phone photos are scaled down in the browser first (an 11.6 MB photo became
  1.4 MB). The server re-encodes it as WebP (max 1600 px), which removes photo data such as GPS, and stores it in
  PRIVATE_UPLOADS_DIR (default server/data/private), outside the public uploads folder. Only admins can open it.
- Saved in the new custom_orders table with a reference (CO-XXXXXX) and status (New, Contacted, Quoted, Confirmed,
  In progress, Completed, Cancelled). Receipt e-mail to the customer; alert to NOTIFY_EMAIL with the picture attached.
  WhatsApp follow-up link on the thank-you screen. Status changes are in the change log.
- Admin: new "Custom orders" tab (details, picture thumbnail + open, status); Spreadsheet → "Custom orders" download.
- Privacy policy: what the custom order form collects, the picture (photo data removed, team only, e-mailed to the
  team), consent wording, how to ask for erasure. Last updated 5 November 2026. Still needs DSF approval.
- Forms: two-column rows now align to the top (a help text no longer pushes the neighbouring box down; also on the
  Corporate form).
- Preview build (demo/api-demo.js): custom-order routes added (picture not kept in the preview).
- Files: server/src/routes/custom.js (new), server/src/schema.sql, server/src/config.js, server/.env.example,
  server/src/app.js, server/src/lib/mailer.js (attachments), server/src/routes/team.js, server/test/custom.test.js (new),
  server/test/helpers.js, server/package.json, client/src/pages/CustomOrders.jsx (new), client/src/content/custom.js (new),
  client/src/lib/image.js (new), client/src/App.jsx, client/src/components/Layout.jsx, client/src/pages/Corporate.jsx,
  client/src/pages/Info.jsx, client/src/content/site.js, client/src/admin/Admin.jsx, client/src/styles.css,
  client/src/demo/api-demo.js, README.md, docs/DEPLOYMENT.md, CLAUDE.md.
- Check: server tests 41/41 (4 new: validation, honeypot, past date, e-mails, picture privacy and EXIF removal,
  admin-only picture, status, export); client build OK; browser check at 320/390/1024/1440 px: no sideways scroll,
  validation and focus, 11.6 MB photo upload, thank-you screen, admin picture and status, reduced motion = no movement,
  no page errors.

## Phase 2 (website features) — D. Google Analytics 4 with consent (5 Nov 2026)
- Setting: GA_MEASUREMENT_ID in server/.env (checked: must look like G-XXXXXXXXXX, otherwise analytics stays off with a
  warning). Sent to the website by /api/config, so changing it needs only a restart, not a rebuild. Empty = no banner,
  no analytics code, privacy policy unchanged.
- Consent banner (bottom of the page, not blocking): "May we count your visit?" Accept / No, thanks, link to the
  privacy policy. Nothing is requested from Google before "Accept". The choice is kept in the browser.
  "Analytics settings" in the footer and on the privacy page reopens it; withdrawing deletes the _ga cookies and
  reloads the page so Google's script is gone. Banner slides in like the toast; reduced motion = fade only.
- What is sent (client/src/lib/analytics.js): page views on every page change, address without the ?query part
  (reset tokens, searches never leave the site); whatsapp_click (link_location), enquiry_submit (method, items,
  value, INR), custom_order_submit (product type from the list, quantity, with_picture), corporate_form_submit
  (quantity). No names, e-mails, phones or typed text. Admin pages are never counted. Google signals and ad
  personalisation off; GA cookies limited to /aarohi (separate from WordPress).
- Security header (CSP): Google's analytics addresses are allowed only when GA_MEASUREMENT_ID is set; no inline scripts.
- Privacy policy: "Cookies and analytics" section, "Who can see it" and "Your consent" mention Google Analytics,
  only when it is switched on. Retention text from ORG.analyticsRetention (default "2 months", Google's default).
- docs/DEPLOYMENT.md section 9: setting up the GA4 property (enhanced measurement settings, retention, key events).
- Files: server/src/config.js, server/src/app.js, server/.env.example, server/test/analytics.test.js (new),
  server/test/team.test.js, server/package.json, client/src/lib/analytics.js (new), client/src/state.jsx,
  client/src/components/Layout.jsx, client/src/pages/enquire.js, client/src/pages/Corporate.jsx,
  client/src/pages/CustomOrders.jsx, client/src/pages/Product.jsx, client/src/pages/Info.jsx, client/src/content/site.js,
  client/src/styles.css, tests-e2e/analytics_check.cjs (new), tests-e2e/README.md, README.md, docs/DEPLOYMENT.md,
  docs/DECISIONS.md, CLAUDE.md.
- Check: server tests 43/43 (2 new: analytics on / off, CSP); client build OK; tests-e2e/analytics_check.cjs 29/29
  (no Google request before consent, decline, accept, page views without query, every event incl. a real WhatsApp
  enquiry, no personal data in events, admin not counted, withdrawal deletes cookies, no CSP errors, reduced motion);
  with GA_MEASUREMENT_ID empty: no banner, no footer link, privacy text unchanged.

## Phase 2 (website features) — E. Deployment prep for a small VPS (5 Nov 2026)
- deploy/ (new): aarohi.service (systemd: runs as user aarohi, restarts on failure, sandboxed so it can write only
  /var/lib/aarohi and /var/backups/aarohi), aarohi.env.example (production settings with both addresses),
  nginx/aarohi-proxy.conf (shared proxy settings, 16 MB uploads, gzip), nginx/aarohi-subdomain.conf (aarohi.dsfindia.org,
  certbot adds HTTPS), nginx/aarohi-path.conf (www.dsfindia.org/aarohi inside the WordPress server block; ^~ so
  WordPress's file rules cannot catch Aarohi's files), aarohi.cron (nightly backup 02:17), install.sh (user, folders,
  settings, service, cron), update.sh (copy → build for BASE_PATH → install → back up database → switch → health
  check → automatic roll-back if it does not answer; keeps 5 versions), backup.sh, run.sh (seed / create-admin /
  add-testimonials / backup with the production settings).
- Server: HOST setting (listen on 127.0.0.1 behind nginx); clean stop on SIGTERM (open requests finish, database
  closed); /api/health also checks the database (503 if not) and is never cached; content-hashed website files cached
  for a year (immutable); `npm run backup` (SQLite online backup → one checked file, mode 600, old copies pruned).
- docs/DEPLOYMENT.md rewritten for the VPS: choosing the address (recommendation), VPS preparation, install, nginx
  and HTTPS for both addresses, Apache/Cloudflare notes, checks after going live, everyday commands, backups incl.
  off-site copy and restore, e-mail/SMS, Google Analytics; other hosting moved to an appendix.
- Tests: server 47/47 (4 new: health, cache headers, backup, SIGTERM stop). Rehearsal on Ubuntu 24.04 + nginx 1.24
  (details at the end of docs/DEPLOYMENT.md): install, first deploy, seed/admin, address A behind a stand-in WordPress
  server block with HTTPS (WordPress unaffected, browser login with secure cookies), update with backup, broken
  update rolled back automatically (exit 1), address B, nightly backup. Found and fixed during it: database backups
  left -wal/-shm files beside them; update.sh now confirms the site answers again after rolling back.
- Not tested: certbot (needs the real domain), the systemd sandbox at run time (no systemd in the test machine), real SMTP.
- Files: deploy/* (new), server/src/index.js, server/src/config.js, server/src/app.js, server/scripts/backup.js (new),
  server/test/deploy.test.js (new), server/package.json, server/.env.example, docs/DEPLOYMENT.md, docs/DECISIONS.md,
  README.md, CLAUDE.md.

## Phase 2 (website features) — C. Instagram feed on the home page (5 Nov 2026)
- Built ahead of the owner's account details; with no settings nothing changes on the site.
- Server (server/src/lib/instagram.js, new): fetches the latest posts from the Instagram API with Instagram Login
  (graph.instagram.com/me/media) at start and every INSTAGRAM_REFRESH_HOURS (6); keeps 8 (images, carousels, videos
  by their cover picture; only instagram.com links); copies each picture once as a 480 px square WebP to
  UPLOADS_DIR/instagram and removes pictures of posts no longer shown; saves the list in instagram.json next to the
  database. 10 s timeout; on any failure the last good posts stay. Long-lived token renewed weekly
  (instagram-token.json, mode 600); a new token pasted into the settings takes over again.
- GET /api/instagram (answers from the saved copy, never waits for Instagram; cached 10 minutes); /api/config gives
  the username. Settings: INSTAGRAM_HANDLE, INSTAGRAM_ACCESS_TOKEN, INSTAGRAM_REFRESH_HOURS (server/.env.example,
  deploy/aarohi.env.example).
- Home page: "New from the workshop" section before Contact: 8 square tiles (2 per row on phones, 4 on wider
  screens), video mark, Follow button; loads only when the visitor scrolls within 600 px of it; pictures lazy with
  fixed size (CLS 0.000); reveal animation as the other sections, hover zoom only with a mouse, none with reduced motion.
  Without posts: one "See new pieces first on Instagram: @…" line. Without a username: nothing.
  Footer and Contact page link to the Instagram profile when a username is set.
- Privacy policy (only when Instagram is set up): the pictures are copies on our server; Instagram's policy applies
  when a post is opened.
- docs/DEPLOYMENT.md section 11: what each setting shows, how to get the token, renewal.
- Check: server tests 54/54 (7 new, against a stand-in Instagram server: before first fetch, 8-post limit, video
  cover, foreign links dropped, small copies served by us, picture reuse and clean-up, API error and hang keep the
  last posts, weekly token renewal, settings token wins, off states); client build OK; browser check at 390 and 1440 px:
  feed not requested on the first screen, no request leaves the site, 8 tiles from our server, CLS 0.000, no sideways
  scroll; Instagram unreachable → Follow line; not set up → nothing; no page errors.
- Not tested: the real Instagram API (needs DSF's account and token).
- Files: server/src/lib/instagram.js (new), server/src/config.js, server/src/app.js, server/src/index.js,
  server/.env.example, server/test/instagram.test.js (new), server/test/team.test.js, server/package.json,
  client/src/pages/Home.jsx, client/src/content/home.js, client/src/state.jsx, client/src/components/Layout.jsx,
  client/src/pages/Info.jsx, client/src/styles.css, deploy/aarohi.env.example, docs/DEPLOYMENT.md, docs/DECISIONS.md,
  README.md, CLAUDE.md.

## Preview page (5 Nov 2026)
- client/scripts-inline.mjs: also embeds pictures from client/public/img/site/ (home page and Custom orders photos
  were missing from the single-file preview). Preview published as a private claude.ai page.
- client/src/demo/api-demo.js: the preview's pretend server now stores fabric and colour (same tidying as the
  server) and gives products their fabrics/colours, so the admin fields and home-page filters work in the preview.

## Fix: sending an enquiry on WhatsApp (5 Nov 2026) — owner: "not redirecting to WhatsApp" (in the preview)
- After an enquiry is saved, the enquiry list page now always shows a clear box: "Enquiry AR-… saved. Now send the
  prepared message to Aarohi on WhatsApp…" with an **Open WhatsApp** button (or Open e-mail). Before, sending from the
  side panel showed no button, so a phone browser that blocked the new window left the customer with nothing to press.
- Real website: WhatsApp still opens by itself as before; the box is the fallback.
- Preview (claude.ai page): its frame does not allow opening windows by script, so the preview no longer tries and
  relies on the button. Its WhatsApp links now include Aarohi's number (they had none).
- Files: client/src/pages/enquire.js, client/src/pages/Wishlist.jsx, client/src/components/Layout.jsx,
  client/src/demo/api-demo.js, client/src/styles.css.
- Check: build OK; server tests 54/54; browser: preview (side panel and page button → box, button opens WhatsApp with
  the number in a new tab) and real site (side panel → WhatsApp opens by itself with the number, and the box shows).

## Password boxes: Show / Hide (5 Nov 2026) — owner: "Current password is incorrect" when changing the admin password
- Checked: password checks in the server and the preview are correct (exact match; tested). The usual causes are a
  browser filling in a previously saved password, a password already changed earlier, or a capital letter / space.
- Every password box (log in, sign up, reset, change password, delete account) now has a Show / Hide button
  (client/src/pages/Auth.jsx Field; client/src/styles.css), so people can see what they typed.
- Check: build OK; server tests 54/54; browser (preview and real site): wrong current password → error; Show reveals
  "Admin@123 " (capital + space); with admin@123 the change succeeds and Admin opens (11 tabs).

## First-login password screen made clearer (5 Nov 2026) — owner typed the new password in both boxes
- Forced change (temporary password): first box now "Temporary password (the one you just logged in with)" with the
  help "Not your new password: the one you typed on the login page a moment ago."; browser autofill off for it.
- New box "Type the new password again"; checks before sending: empty first box, same password in the first two
  boxes (explains the first box is the temporary one), new passwords not matching. A wrong temporary password says
  "Type the password you just used on the login page." The message scrolls into view.
- Account page "Change password" keeps "Current password" and also gets the repeat box.
- Check: build OK; server tests 54/54; browser (preview and real site): same password in both → explained; wrong
  temporary → explained; repeat typo → explained; correct → "Password changed." and Admin opens; Account change works.

## Quiet pass: same look without the ornaments, shorter home page (6 Nov 2026) — owner: "ok go on"
- New client/src/quiet.css (loaded last): no resting shadows, no card borders, no background motif or hero gradient,
  one 14 px radius, five-step home type scale, running text in full ink, sentence-case form labels.
- client/src/pages/Home.jsx: title across the full width (two lines at every width), no label, italic phrase, badge
  row, floating photo or count card; sections reordered; Featured, Shop by category and Gallery removed; Our story
  and Community merged into one maroon story section; craft list and contact details without icons; pieces without
  a photo last in the collection. client/src/content/home.js tidied (unused labels and sections removed, noted).
  client/src/pages/Feedback.jsx: no label above the reviews heading. client/src/content/custom.js: card heading
  "A motif of your choice" (fits its column).
- Check: client build OK; measured at 320/390/768/1440: no headline over two lines, five text sizes on the home
  page, equal margins, no overflow; home 13,136 → ~10,200 px tall on desktop, 21,080 → ~14,400 on a phone;
  filters, category buttons, "Shop the collection" and "Our story" links work; no page errors on home, product,
  custom orders, corporate, about, contact, enquiry list, privacy, admin and login.

## Quiet pass reverted (6 Nov 2026) — owner: "Go back to the earlier look completely."
- The code of the quiet pass (commit ca1ef60) is undone: quiet.css removed, Home.jsx, home.js, Feedback.jsx,
  custom.js and App.jsx back to how they were. The site looks exactly as before 6 Nov 2026. All other fixes stay.
- The design review (docs/DESIGN-REVIEW.md) is kept for reference.

## Responsive fixes (16 Nov 2026) — owner: "responsive is not working properly"
- Checked 14 pages at 14 widths (320–1440 px) in a real browser: sideways scrolling, elements past the screen edge,
  cut-off text, tap sizes, header overlaps, plus screenshots at 360/600/768/900/1024.
- Fixed (layout only; colours, fonts and decoration unchanged), at the end of client/src/ui.css and client/src/styles.css:
  - Admin at 760–820 px scrolled sideways by 34 px: hidden labels in the product table escaped its scroll box
    (.table-wrap is now positioned).
  - Home on phones and tablets (≤980 px): the headline and "Shop the collection" now come before the slideshow,
    which is full width (up to 640 px) and 4:3; before, the photo filled the first screen and at 768–980 px sat in a
    narrow column.
  - Product page 600–860 px: photo and details side by side (before: a full-screen photo, details below it).
  - Custom orders 900–1179 px: the four steps two by two (before: four narrow columns, ~3 words a line).
  - Admin on phones: the 11 tabs in one sideways-scrolling row (before: five rows); search box kept inside the panel.
  - Header on 360–400 px phones: slightly smaller logo so Login, enquiry list and menu stay on one line (they
    needed 369 px and dropped to a second line at 360 px).
  - Footer links: 40 px tap height on touch screens (was 32).
- Check: no sideways scrolling or page errors on any page at any width; client build OK; server tests 54/54.

## Smaller WhatsApp button on phones (16 Nov 2026) — owner: "make the whatsapp button smaller on phones"
- Up to 600 px wide: 44 × 44 px (was 56 × 56), icon 22 px (was 28), 12 px from the corner (was 16). Tablets and
  desktops unchanged. Still a comfortable thumb target; label for screen readers unchanged. client/src/ui.css.
- Check: measured 44 × 44 at 360/390/600 px and 56 × 56 from 601 px; tapping it opens WhatsApp in a new tab.

## Slideshow on phones (16 Nov 2026) — owner: "image on carousel not looking good in small screen devices"
- Up to 600 px: the photo is shown clean at 4:3 (no dark overlay); the name and one line of description sit in a
  light strip under it; the buttons are 40 px in the photo's corner (they and the overlay covered 70–87% of the
  photo before; now 3–6%); the "25 handmade pieces" card is hidden on phones (it covered the top of the photo).
  Tablets and desktops unchanged. client/src/ui.css.
- Not fixable in code: the product photos in the database are at most 520 px wide, so they look slightly soft on
  sharp phone screens. Uploading the full-size photos in Admin → Products (Replace) creates 480/960/1600 px copies
  that phones use automatically.
- Check: measured at 320/360/390/414/600 px (photo 4:3 above the caption, count card hidden) and 601 px (unchanged);
  Next button works; no page errors.

## Speed and glitches (17 Nov 2026) — owner: "responsive time is slow and appearing to show glitches"
Measured on a mid-range phone (CPU 4× slower, 4G) before and after:

| | Before | After |
|---|---|---|
| Real site: first content / main picture | 2.07 s / 2.14 s (stand-in photo, then swapped) | 1.36 s / 1.36 s (the real first slide) |
| Real site: downloaded / main script | 1.47 MB / 493 KB | 0.91 MB / 127 KB |
| Real site: main thread blocked | 840 ms | 561 ms |
| Preview page: size / first content / blocked | 12.6 MB / 3.4 s / 2.3 s | 1.4 MB / 1.2 s / 0.7 s |

Layout jumps were already near zero (CLS 0.001) and scrolling had no slow frames; both stay so.
- Server: gzip compression for every response (`compression` package; nginx also compresses on a VPS).
- Server: the products and site settings are put into each page (`<script id="aarohi-data" type="application/json">`),
  so the collection and slideshow draw without a second request; the home page preloads the first slideshow photo.
- Website: every page except the home page is downloaded only when opened (React.lazy; "Loading…" meanwhile);
  the form field moved to components/Field.jsx so the home page does not load the account pages.
- Slideshow: an empty panel (not a different stand-in photo that was then swapped) while products are unknown;
  no slow 6-second zoom on phones.
- Scroll-in effects start just before a section is on screen (not when a fifth of it is), so fast scrolling on a
  slow phone does not show empty patches.
- Preview build: `SPLIT=1` in client/scripts-inline.mjs writes fonts and pictures as separate files next to the page
  (list in files.json) instead of packing them into one 12.6 MB file.
- Files: server/src/app.js, server/package.json (+ lock), server/test/deploy.test.js, client/src/App.jsx,
  client/src/state.jsx, client/src/components/Layout.jsx, client/src/components/Field.jsx (new),
  client/src/pages/Auth.jsx, Feedback.jsx, Corporate.jsx, CustomOrders.jsx, client/src/components/HeroSlideshow.jsx,
  client/src/motion.js, client/scripts-inline.mjs.
- Check: server tests 55/55 (1 new: compression, page data, preload); client build OK; every page opens on the real
  site and in the preview with no errors; all 57 pictures load in the split preview.

## Recommendations 10–14 (17 Nov 2026) — owner: "10-14"
### 14. Duplicate photo gallery removed from the home page
- "A Closer Look at the Craft" repeated the photographs of the full collection just above it. Removed (Home.jsx,
  content/home.js); every other section unchanged. Home page about 1,000 px shorter on desktop. No errors.

### 10. Enquiries without an account (owner approved, changing the 2 Nov 2026 rule)
- Server: POST /api/enquiries/guest — name, phone, optional e-mail, privacy consent, hidden spam trap; the pieces are
  checked against the live catalogue and priced from the database (never from the browser); same message, reference,
  WhatsApp/e-mail links as account enquiries; team alert marked "(no account)"; receipt only when an e-mail is given.
  A logged-in visitor with an unconfirmed mobile can use it too (their saved list; linked to their account).
  Account enquiries are unchanged (still need the confirmed mobile, ENQUIRY_VERIFICATION).
- Database: enquiries.user_id and customer_email may be empty; existing databases are rebuilt once on start, keeping
  every enquiry and its lines (tested on a copy of the local database and on an old-style test database).
- Website: the enquiry list asks visitors without an account (or with an unconfirmed mobile) for name, phone and
  optional e-mail inside the total panel, instead of sending them to register; the side panel takes them there with
  the cursor in the name box; required details are checked before WhatsApp opens. FAQ "Do I need an account?",
  home "How an enquiry works" and the privacy policy (what is collected, consent; last updated 17 November 2026)
  updated. Preview build: same behaviour.
- Code: enquiry saving shared by both routes (server/src/routes/customer.js); client/src/pages/Wishlist.jsx,
  enquire.js, components/Layout.jsx, content/site.js, pages/Info.jsx, pages/Home.jsx, ui.css, demo/api-demo.js;
  server/src/schema.sql, server/src/db.js.
- Check: server tests 60/60 (5 new in test/guest.test.js); browser at 390 and 1280 px, real site and preview: side
  panel → form with focus, empty details → messages and focus, filled → saved, WhatsApp opens with Aarohi's number.

### 12. Libraries with security warnings updated
- Before: server 11 warnings (7 high), website 7 (1 critical, 5 high). After: website 0; server 2 moderate (below).
- Compatible updates: express 4.22, body-parser, path-to-regexp, qs, compression 1.8, on-headers.
- Major updates, each tested:
  - sharp 0.33 → 0.35 (photos): upload, custom-order picture and Instagram tests pass.
  - nodemailer 6 → 10 (e-mail): message with ₹ subject and picture attachment built correctly; sent to a local fake
    SMTP server.
  - zod 3 → 4 (form checks): the 7 custom messages moved from `errorMap` to `error`; all 60 server tests pass.
  - jsPDF 2 → 4 (+ DOMPurify) (PDF catalogues): today's catalogue downloads (13 pages) and shows in the viewer.
  - React Router 6 → 7: links, Back/Forward, login redirect, "Page not found" checked in the browser.
  - Vite 5 → 7 and @vitejs/plugin-react 5 (build tool; the fixes were for the development server). Building now needs
    Node 20.19 or newer (client/package.json engines); NodeSource's Node 20 installs a newer 20.x.
- Not changed, on purpose: exceljs 4.4.0 (spreadsheets). npm's only "fix" is going back to exceljs 3.4.0, which is
  older. The warnings are in its uuid helper (buffer use the site never makes) — moderate, no practical risk here.

### 13. Accessibility re-check
- axe-core 4.10 (WCAG 2.1 A/AA) on 16 pages and 6 admin tabs at 390 and 1280 px, with a piece in the enquiry list so
  the new details form is checked. Found and fixed: Admin → Enquiries showed an empty, keyboard-reachable `mailto:null`
  link for enquiries without an account (from item 10); those rows now say "(no account)" and link the phone to
  WhatsApp. Result: no violations.
- Keyboard checks: skip link (first Tab, Enter moves to the content), visible focus outline, catalogue viewer closes
  with Esc, a no-account enquiry can be filled in and sent with the keyboard alone, reduced motion leaves nothing
  moving. Found and fixed: Tab left the enquiry side panel (a modal dialog) for the page behind it; focus now loops
  inside (Tab and Shift+Tab, 30 presses each), Esc closes it and focus returns to the enquiry-list button.
- Files: client/src/admin/Admin.jsx, client/src/components/Layout.jsx.

### 11. Browser tests runnable again and up to date
- One command: `sh tests-e2e/run.sh` (or `sh tests-e2e/run.sh responsive`) starts a throw-away, freshly seeded server
  with the test admin on port 3100, runs the checks, and deletes everything afterwards; your `server/data` is untouched.
  No more hard-coded `/home/claude/...` paths: axe-core and Playwright come from `tests-e2e/package.json`
  (`npm ci --prefix tests-e2e`), the upload photo from the project. Each check prints as it runs; both scripts exit
  with 1 when something fails.
- **Bugs found and fixed** (all from the router 7 update in item 12, which navigates a moment later than before):
  after creating an account the visitor landed on the home page instead of "Confirm your e-mail and mobile";
  an admin with a temporary password was not taken to the "Choose your own password" form; Log out and Delete my
  account on the Account page ended on the login page instead of the home page. Fixed in `pages/Auth.jsx`.
- The product page still said "you create a free account only when you send it"; now "No account needed".
- Tests updated for item 10 (a visitor sends an enquiry with name and phone; an empty form shows errors and opens no
  WhatsApp tab), the new admin first-login form (temporary password + new password twice) and the Show/Hide button.
- The screen-size sweep found two layout problems, now fixed in `ui.css`: on phones held sideways the enquiry list
  used two columns, squeezing the pieces and pushing the total panel off the screen (now one column); on 280 px
  folding phones the long button labels ("Ask about this on WhatsApp", "Send enquiry on WhatsApp") widened the page
  (they may now wrap). The sweep no longer counts tabs inside the admin's sideways-scrolling tab strip as overflow.
- Result: qa_suite.py 93/93 passed (`tests-e2e/last-report.txt`); responsive_sweep.py: no problems at 13 sizes ×
  20 pages + 200% zoom (`tests-e2e/last-responsive.json`).
- Files: tests-e2e/ (qa_suite.py, responsive_sweep.py, run.sh, package.json, README.md), client/src/pages/Auth.jsx,
  client/src/pages/Product.jsx, client/src/ui.css, CLAUDE.md.

## Enquiry follow-up in Admin (17 Nov 2026) — recommendation 22, owner: "22"
- **Reply on WhatsApp**: each enquiry with a phone number has a button that opens WhatsApp to the customer with a
  ready-made message (their first name, the reference, each piece with its price, the estimated total, and "we will
  confirm the final amount and delivery"). The team can change the text in WhatsApp before sending. The wording is in
  `content/site.js` (`ENQUIRY_REPLY`). Opening it marks a New enquiry as Contacted (the toast says so; change it back
  if the message was not sent).
- **Team notes** on every enquiry (up to 2,000 characters, Save button enabled only after a change). Team-only: never
  shown to the customer; the change log records that notes changed, not what they say.
- **Waiting for a reply**: enquiries still New after `ENQUIRY_FOLLOW_UP_DAYS` days (default 2, new setting) show
  "Waiting N days"; a filter button shows only those, with the count, and a line above the table says how many.
- Database: new `enquiries.notes` column (added automatically on start, additive). API: `PATCH /api/admin/enquiries/:ref`
  now takes `status` and/or `notes`; `GET` adds `waiting`, `waiting_count`, `follow_up_days`.
- Preview: one sample enquiry, 3 days old with no phone or e-mail, so the filter can be tried.
- Tests: server 63 (new `followup.test.js`: notes saved/cleared/limits/permissions and not in the log or the customer's
  view; waiting flag and count; old databases get the column). Browser 94/94 (new check: waiting filter → reply link
  with the right number and message → marked Contacted → notes kept after reload; axe finds no problems).
- Files: server/src/routes/customer.js, schema.sql, db.js, config.js, .env.example, server/test/followup.test.js,
  guest.test.js, client/src/admin/Admin.jsx, content/site.js, ui.css, demo/api-demo.js, tests-e2e/qa_suite.py.

## Smooth scrolling, minimal transitions (20 Nov 2026) — owner: "glitches and lag while scrolling … smooth minimal transitions"
- **Found** (phone size, processor slowed 4×, screenshots taken during a fast scroll): the scripts kept up (no long
  tasks, no layout jumps), but whole blocks were still half-faded while scrolling: every section, card and product tile
  rose 16–32 px over 0.6 s with up to 0.4 s of stagger, so content looked washed out or missing. The sticky header also
  blurred the page behind it on every scroll frame, which is slow on phone graphics.
- **Changed:** section entrances are a 350 ms fade with an 8 px rise, at most 3 × 40 ms apart, and start a quarter
  screen before the block arrives (they are done when it is read); the 25 product tiles and the Instagram pictures
  appear without animation; the header's scrolled background is plain cream (97%) instead of a blur; the "View
  options" label animates only opacity and transform; pages fade in over 180 ms when you move between them (opacity
  only, no waiting). Reduced-motion settings still turn movement off.
- **Result:** in the same fast-scroll filmstrip the content is solid in every frame (before: faded blocks in 9 of 16).
  Scrolling stays at 60 frames per second with no long tasks or layout shifts on a slowed phone. Browser checks 94/94.
- Files: client/src/motion.js, pages/Home.jsx, components/Layout.jsx, ui.css, CLAUDE.md, docs/DECISIONS.md.

## Launch readiness (20 Nov 2026) — owner: "fix the changes which you can" (recommendations 19, 23, 26, 27)
- **27. `npm run launch-check`** (on the server: `deploy/run.sh launch-check`): a read-only list of what is ready (OK),
  what must be fixed before going live (FIX, exit code 1) and what to look at (LOOK): production settings (https
  address, secure cookies, nginx settings), real e-mail and SMS, contact number, published products and those without
  a photo, admin accounts (the test login `admin123@gmail.com` and test addresses are a FIX), leftover test
  accounts/enquiries/requests, privacy policy approval, unconfirmed wording, and the age of the newest backup.
- **27. `create-admin`** asks for the password without showing it when none is given (so it is not kept in the shell
  history), and with `NODE_ENV=production` refuses the test login, test addresses and passwords under 12 characters.
  docs/DEPLOYMENT.md now says to start the live site from a fresh database, never a copy of a test one.
- **23. Backup e-mails** (`scripts/backup-report.js`, new lines in `deploy/aarohi.cron`): every morning at 06:47 the
  team (`NOTIFY_EMAIL`) is e-mailed only if the newest database copy is missing, over 26 hours old or damaged; every
  Monday at 08:43 a short "Aarohi backups: OK" report. `deploy/update.sh` now installs the timetable when it changes.
- **26 and 19. docs/LAUNCH-CHECKLIST.md** (step by step to going live, including a 10-minute test on a real phone)
  and **docs/CONFIRM-CONTENT.md** (a tick-list for DSF: 15 claims to confirm, answers to write, the Travel Kit price,
  four photos).
- Tests: server 69 (new `launch.test.js`: launch-check on test vs live settings, test data and old backups found;
  create-admin refusals; backup report quiet/OK/problem cases; deploy timetable). The hidden password prompt was tried
  in a terminal.
- Files: server/scripts/launch-check.js, backup-report.js, create-admin.js, server/package.json, server/test/launch.test.js,
  deploy/aarohi.cron, run.sh, update.sh, docs/DEPLOYMENT.md, LAUNCH-CHECKLIST.md, CONFIRM-CONTENT.md, CLAUDE.md.

## Home page: the first 8 pieces, then "Show all 25 pieces" (20 Nov 2026) — owner: "make the home page much shorter on phones"
- The collection shows the first 8 pieces with a **Show all 25 pieces** button under them. Any filter (category,
  budget, occasion, fabric, colour) or a search shows every match; sorting alone keeps the first 8. The line above
  says "Showing 8 of 25 pieces". After "Show all" the keyboard focus moves to piece 9, and the full list stays open
  for the rest of the visit (sessionStorage), so Back from a product lands in the same place.
- In the default order, pieces still waiting for a photo (Vanity Pouch, Lunch Bag, Card Holder, Thorana) now come
  after the others, so the first 8 are all pictures (before, Vanity Pouch was 8th). Other sort orders are unchanged.
- Page height: phone 19,930 → 17,276 px (13% shorter), tablet 19,251 → 14,922 px (22%), desktop 12,144 → 10,049 px
  (17%). On phones the grid is two columns, so the 17 hidden pieces were only about 2,650 px; the rest of the
  height is the other sections (featured products 3.4 screens, community 2.9, story and contact 2.2 each).
- Browser checks: new checks for the button, the count line, focus, staying open, filters/search showing every match
  and sort keeping 8; the admin "publish → on the home page" check now searches for the new piece.
- Files: client/src/pages/Home.jsx, ui.css, tests-e2e/qa_suite.py.

## Featured products two per row on phones (20 Nov 2026) — owner: "yes" (to the next cut in page height)
- Up to 620 px wide, the four featured pieces sit two per row instead of one under another: same cards, photos and
  colours; tighter padding, a two-line description, "Available now" above a full-width Enquire button (44 px tall).
  Below 340 px (folding phones) the category label on the photo is hidden (it wrapped over the picture).
- Phones now load half-width featured photos instead of full-width ones (`sizes`), so less to download.
- Featured section on a phone: 2,842 → 1,185 px. Home page on a phone (390 px): 19,930 px before the two changes
  today → 15,603 px now (22% shorter, about 18.5 screens).
- Files: client/src/pages/Home.jsx, ui.css.

## Seven changes from the owner (21 Nov 2026) — answers to four questions first
1. **Front-page slideshow: the small picture now moves with the big one.** Each product has a new **single-piece
   photo** (Admin → Products → "Single-piece photo", next to the cover photo; `products.single_photo`, upload route
   `POST /api/admin/products/:slug/single-photo`, WebP with phone-size copies like every photo). The small picture
   shows the same piece as the big one, changing at the same moment, in the same direction and with the same 0.85 s
   movement (the same short fade with reduced motion); Pause, the arrows, hover and keyboard focus hold both. Until a
   single-piece photo is uploaded, the small picture shows a close-up of the product's cover photo. (As before, the
   small picture is not shown on phones under 520 px wide.)
2. **Home and Collection.** The menu now reads Home · Collection · About · … The new **Collection** page
   (`/collection`, loaded only when opened) holds "Shop by Category" and the full collection with its filters, search
   and sort; the first 8 pieces, "Show all 25 pieces" and a new **Show less** (back to 8, at the top of the list).
   Everything else stays on Home in the same order (catalogue, "How an enquiry works" included). The search box in the
   header, "Shop the collection", "See the whole collection", the footer and every "Back to the collection" link go
   to the Collection page. Sitemap updated.
3. **About:** a **Know more** button after "…you take home something special and support that work." opens
   www.dsfindia.org. "← Dream School Foundation" is removed from the top bar and the phone menu (the footer badge and
   footer link stay).
4. **Leaving the website.** Every link to another website, WhatsApp or e-mail first shows "You are leaving the Aarohi
   website" (where it goes; "Continue to …" / "Stay on Aarohi"), then opens in a **new tab** (e-mail: the e-mail
   app); nothing opens inside the website any more. This includes sending an enquiry and the contact form. Not on the
   admin pages (the team replies to customers on WhatsApp all day). `lib/leave.js`, `components/LeaveDialog.jsx`
   (the site's existing pop-up: Esc closes, focus returns). Analytics still counts the WhatsApp click.
5. **Admin: Log out** button at the top of the admin page (goes to the home page). **Show less** on the collection.
6. **Admin → Add:** "Add a new product" now comes before "Add a variant".
7. The product page no longer says "No online payment. We confirm the price, availability and delivery with you."
- Tests: server 70 (single-piece photo upload/remove/public/permissions). Browser 101/101 (new: Home menu and
  Collection page; Show all / Show less; leaving notice with Continue / Stay / Esc and internal links untouched; the
  single-piece photo in the small picture in step with the big one; admin Add order and Log out; the enquiry checks
  press Continue; axe also on Collection and About). Analytics check passes. Screen-size sweep: 21 pages × 13 sizes, no problems. The Collection page has a heading for screen readers ("The Aarohi collection").
- Files: server/src/schema.sql, db.js, lib/catalogue.js, routes/admin.js, app.js, server/test/admin.test.js;
  client/src/components/HeroSlideshow.jsx, LeaveDialog.jsx, Layout.jsx; lib/leave.js; pages/Collection.jsx (new),
  Home.jsx, Info.jsx, Product.jsx, enquire.js, Corporate.jsx, CustomOrders.jsx, Wishlist.jsx; admin/Admin.jsx;
  App.jsx; ui.css; demo/api-demo.js; tests-e2e/qa_suite.py, responsive_sweep.py, analytics_check.cjs.

## About: button renamed (21 Nov 2026) — owner: "change the button name … to know more about dream school foundation"
- The About page button now reads **Know more about Dream School Foundation** (still opens www.dsfindia.org after the
  "leaving the website" notice). On phones up to about 400 px wide the longer label wraps onto two lines instead of
  pushing the page sideways (checked at 280–1280 px). Browser checks 101/101.
- Files: client/src/pages/Info.jsx, ui.css, tests-e2e/qa_suite.py.

## Two follow-ups (21 Nov 2026) — owner: "2&3"
- **Leaving notice: "Don't ask again during this visit".** A tick-box in the notice; with it ticked, Continue is
  remembered until the browser tab or window is closed (sessionStorage), and later outside links open a new tab
  straight away (still never inside the website). A new visit asks again. `lib/leave.js` (skipNotice / setSkipNotice).
- **Admin → Add: straight on to the first variant.** After "Add a new product" succeeds, the product list reloads,
  the new product is chosen in "Add a variant", that form jumps into view (instantly, as admin pages do) and the
  cursor waits in "Variant name shown to customers"; a line says "Adding the first variant of …".
- Browser checks 102/102 (new: the tick-box, a second link opening without the notice and a new visit asking again;
  the jump to the variant form with the product chosen). The registration check now waits for the error messages
  instead of reading them while the form was still waiting for the answer (it failed once that way).
- Files: client/src/lib/leave.js, components/LeaveDialog.jsx, admin/Admin.jsx, ui.css, tests-e2e/qa_suite.py.

## Fix: "Don't ask again during this visit" did nothing in the preview (21 Nov 2026) — owner: "i am not getting this feature"
- The choice was only saved in the browser's sessionStorage. The claude.ai preview runs in a locked-down frame where
  the browser blocks that storage (so do some private windows), so the save failed silently and the notice kept
  appearing. The choice is now also kept in the page's memory: it holds until the page is reloaded even where
  storage is blocked, and for the whole visit where storage works.
- Browser check extended with storage blocked; 102/102.
- Files: client/src/lib/leave.js, tests-e2e/qa_suite.py.

## Admin dashboard and offline sales (25 Nov 2026) — owner: "confirm" (after three rounds of questions)
**Dashboard** (new first tab in Admin, for owners and editors; counts and pieces only, no money on screen):
- **Needs attention**: enquiries waiting more than `ENQUIRY_FOLLOW_UP_DAYS` days, new enquiries, new bulk and
  custom-order requests, feedback to approve, pieces out of stock or running low, products without a photo, and
  "Stock was wrong for …" after an offline sale above the stock (with a **Checked** button). Each item opens its tab.
- **How Aarohi is doing** for the last 7 / **30** / 90 days or this year, compared with the period before: enquiries,
  pieces asked for, pieces sold offline (and at how many places), usual reply time (median time from an enquiry
  arriving to its first status change), WhatsApp vs e-mail, with vs without an account, where enquiries stand now,
  and a chart of pieces asked for vs sold offline per day / week / month (terracotta and blue, checked for
  colour-blind separation; a table for screen readers; hover shows the numbers).
- **Popular products** (top 10 by pieces asked for + sold offline, by category, and what nobody asked about),
  **Inventory** (pieces in stock, out of stock, running low, stock by category, a **Restock first** list from recent
  demand vs stock) and **Bulk and custom orders** by status.
- **Download Excel report** for the chosen period: Summary, Top products, Enquiries, Offline sales (with prices;
  buyers only for owners), Stock, Restock.
- **Badge**: a count of things needing attention on the Dashboard tab and on the header's Admin button (admins only;
  refreshed every 2 minutes and on every tab change).
**Offline sales** (stalls, events, walk-ins), new `offline_sales` table:
- **Record an offline sale** (on the dashboard and in the new **Sales** tab): date, place (earlier places offered),
  several pieces at once with quantity and price each, optional buyer name and phone, note. Saving **lowers stock
  straight away**. A sale above the stock is saved, stock goes to 0, the person sees a warning and the dashboard
  flags it until someone presses Checked. Every sale and undo is in the change log.
- **Sales** tab: every sale with filters (dates, place); **Undo** (two clicks) puts the stock back and keeps the row
  as undone. Buyers' names and phones are shown to owners only.
- **Upload sales from Excel** for big events: download the template (with a sheet listing every piece and its stock),
  upload, see every row and any problem; nothing is saved until every row is right; dates as 2026-11-25 or 25/11/2026.
- Website enquiries still do not change stock (owner's choice).
- API: `GET /api/admin/dashboard?period=7|30|90|year`, `GET /api/admin/dashboard/report`, `GET /api/admin/attention`,
  `GET|POST /api/admin/sales`, `POST /api/admin/sales/:ref/undo`, `POST /api/admin/sales/:ref/checked`,
  `GET /api/admin/sales/template`, `POST /api/admin/sales/import`.
- Preview: three sample offline sales labelled "(sample)"; Excel upload and downloads work on the real site only.
- Fixed while building: the bar class clashed with the header's `.bar` (fake bars in empty weeks), the quantity box
  with the site's `.qty` stepper, and the piece list widened the form on small phones; the Undo button's spoken name
  now starts with its visible text.
- Screen-size sweep: 24 pages (now with the dashboard, the sale form, Sales and Products) × 13 sizes, no problems.
- Tests: server 79 (new `sales.test.js`: recording, stock, over-stock warning and Checked, undo once, validation,
  editors without buyer details, Excel template / preview / refusal / apply, dashboard numbers and periods, attention
  count, Excel report). Browser 104/104 (new: dashboard first with badge, periods, report download; a sale with an
  over-stock warning, Checked, Undo, template download). Admin checks now open the Products tab themselves.
- Files: server/src/routes/sales.js (new), schema.sql, app.js, server/test/sales.test.js; client/src/admin/Dashboard.jsx,
  Sales.jsx, download.js (new), Admin.jsx, state.jsx, components/Layout.jsx, ui.css, demo/api-demo.js;
  tests-e2e/qa_suite.py, responsive_sweep.py.

## GoDaddy Node.js Apps package (26 Nov 2026) — owner: "give the steps to add aarohi site" (DSF's plan has Node.js Apps)
- **`sh deploy/godaddy/make-package.sh`** builds `aarohi-godaddy.zip` in the shape GoDaddy's upload guide asks for:
  `package.json` at the top with `start` (and `postinstall` installing the server's libraries), the website built for
  its own address (`/`), the server without data, and `server/.env` from `deploy/godaddy/aarohi.env` (no secrets).
- The database, product photos and customers' pictures live in **`public/assets/aarohi-data/`**, the only folder
  GoDaddy keeps between uploads; the zip never contains it, so an update cannot overwrite the shop.
- **First start without a command line** (`src/lib/first-run.js`): `AUTO_SEED=true` fills an empty shop from the
  master spreadsheet; `INITIAL_ADMIN_EMAIL` + `INITIAL_ADMIN_PASSWORD` create the first admin when there is none
  (temporary password; production rules of create-admin apply). Both do nothing on later starts.
- **docs/GODADDY.md**: the steps — add the app, first login, a safety test (database not downloadable; data survives a
  re-upload), attach **aarohi.dsfindia.org** (never the main domain), the WordPress redirect from dsfindia.org/aarohi,
  e-mail settings, updates and weekly downloads instead of the nightly backup.
- Tried here as GoDaddy would run it: clean folder → `npm install` → `npm start` with the admin settings: shop filled
  (25 products, photos), admin created, data in `public/assets/aarohi-data`, the database not served by the app (404);
  then everything except `public/` replaced and started again: data, admin and stock change kept, nothing re-seeded.
- Tests: server 81 (new `first-run.test.js`).
- Files: server/src/lib/first-run.js, src/index.js, src/config.js, .env.example, server/test/first-run.test.js,
  deploy/godaddy/make-package.sh, deploy/godaddy/aarohi.env, docs/GODADDY.md, docs/DEPLOYMENT.md, CLAUDE.md.

## One repository for GitHub and GoDaddy (26 Nov 2026) — owner: "i want to keep it in one place instead of multiple"
- GoDaddy updates an existing Node.js App only from GitHub, so the whole project is the repository: a top-level
  `package.json` (`start` = the server; `postinstall` = `deploy/godaddy/install.js`, which installs the server's
  libraries, builds the website for its own address with the build tools even under NODE_ENV=production, and creates
  `server/.env` from `deploy/godaddy/aarohi.env` when missing; `AAROHI_SKIP_INSTALL=1` skips it, `AAROHI_BASE=/aarohi/`
  builds for a folder). `/public/` (GoDaddy's kept folder with the shop's data) is in `.gitignore`.
- Tried as GoDaddy would: fresh clone → `NODE_ENV=production npm install` → `npm start`: website built, shop filled,
  admin created, database not served (404), data not seen by git; then a fresh copy of a newer version over it, keeping
  only `public/`: stock change and admin kept, nothing re-seeded.
- docs/GODADDY.md: "Updates through GitHub". The package log-file fix is in deploy/godaddy/make-package.sh.

## Product page: the WhatsApp question carries the Product ID and SKU (3 Dec 2026) — owner: "in the product section … ask about this in whatsapp … the reference id of the product is not going"
- "Ask about this on WhatsApp" (no account, nothing saved) now writes the chosen piece's **Product ID and SKU** — the
  same codes the enquiry list sends for each piece — and a link to the product page, e.g.
  "Hello Aarohi, I have a question about Tote Bag – Big · Hand painted (₹450). / Product ID: AAR-017 · SKU:
  AAR-TOT-BG-PT-017 / https://aarohi.dsfindia.org/product/tote-bag". (An enquiry's own AR-… reference exists only for
  sent enquiry lists, which are saved; a quick question is not saved, so it has no AR- number.)
- Browser check updated; 104/104. Files: client/src/pages/Product.jsx, tests-e2e/qa_suite.py.

## Every WhatsApp message about a piece carries its Product ID (3 Dec 2026) — owner: "for every product … no matter from where"
- **Enquiry list / side panel** (and the same text in e-mails, receipts and the team alert): each piece now has its own
  line `Product ID: AAR-020 · SKU: AAR-TOT-BG-ZR-020` under its name, before quantity × price.
- **Product page** "Ask about this on WhatsApp" and the **green floating WhatsApp button while a product page is open**:
  the same message (piece, options, price, Product ID, SKU, page link), from one helper (`client/src/lib/whatsapp.js`);
  on other pages the button still asks a general question.
- **Bulk request started from the enquiry list**: each piece is prefilled as "… (Product ID AAR-020) × 2", so the bulk
  request's WhatsApp message carries the IDs too.
- **Admin → Enquiries → Reply on WhatsApp**: each line ends "— Product ID AAR-020".
- Unchanged (no piece involved): footer / contact / FAQ WhatsApp links, custom-order and bulk thank-you references.
- Tests: server 81 (message layout, one Product ID per piece); browser 104/104 (enquiry message, floating button on and
  off a product page, bulk prefill, admin reply).
- Files: server/src/routes/customer.js, client/src/lib/whatsapp.js (new), pages/Product.jsx, components/Layout.jsx,
  pages/Wishlist.jsx, content/site.js, demo/api-demo.js, server/test/customer.test.js, tests-e2e/qa_suite.py.

## Front-page slideshow: big picture = collage of the product's variants (4 Dec 2026) — owner: "in small … the single product and in big … the collage of the same product with different variants"
- The **big picture** of each slide is now a collage of that product's photos: its cover photo plus each variant's own
  photo (Admin → Products → the variant's Photo), up to 4 — 2 side by side, 3 as one large and two small, 4 in a 2×2
  grid, with thin cream gaps. A product with only one photo keeps a single full picture (with the slow zoom).
  Today Sling Bag, Laptop Sleeve and Diaries have two photos each; adding variant photos fills the others.
- The **small picture** shows the single-piece photo (Admin → Products → "Single-piece photo"), a close-up of the
  cover until one is uploaded; it still changes with the big picture. Admin's cover-photo label mentions the collage.
- Browser checks 105/105 (new: collage on slides with several photos, single picture otherwise, small picture in step).
  A timing-dependent check (floating button after leaving a product page) now waits for the change.
- Files: client/src/components/HeroSlideshow.jsx, ui.css, admin/Admin.jsx, tests-e2e/qa_suite.py.

## Admin photos: size guidance, square crop window, every photo the same size (4 Dec 2026) — owner: "message what is the size … fix to the same size … crop button … zoom in or zoom out … ratio should be fixed"
- **Guidance:** Admin → Products shows "Square photo, at least 1200 × 1200 px (best 1600 × 1600 px), JPEG, PNG or
  WebP, up to 10 MB …"; the same text is on each upload button (tooltip) and in the crop window. Photos smaller than
  800 px get a warning that they may look blurry.
- **Crop window** for every product photo (cover, variant, single-piece): a fixed square frame (1:1, the shape of
  the website's tiles and product page); Zoom in / Zoom out buttons, a zoom slider, the mouse wheel; drag the photo
  (or arrow keys, + / −) to choose what shows; "Use this photo" / Cancel; Esc closes. Shows "Your photo: W × H px →
  saved as 1600 × 1600 px". No new libraries (`client/src/admin/PhotoCrop.jsx`, the site's existing pop-up).
- **Same size every time:** the server now saves every product photo as exactly 1600 × 1600 px (centre square if
  something else arrives; small photos enlarged), with square 480 / 960 px copies for phones. Customers' custom-order
  pictures are not changed.
- **Fixed a bug found while testing:** the larger upload allowance did not cover the single-piece photo address
  (added 21 Nov) or the two Excel uploads (product prices, offline sales), so a real-sized single-piece photo, or an
  Excel file over 200 KB, was refused. All of them now accept up to 15 MB.
- Tests: server 81 (photos are 1600 × 1600 whatever is uploaded, phone copies square, small photos enlarged, a large
  single-piece photo accepted); browser 105/105 (crop window: square frame, zoom, keyboard move, saved 1600 × 1600).
- Files: client/src/admin/PhotoCrop.jsx (new), admin/Admin.jsx, ui.css; server/src/routes/admin.js, src/app.js,
  server/test/admin.test.js; tests-e2e/qa_suite.py.
