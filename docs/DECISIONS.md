# Decisions log (latest first)

## Enquiries without an account (17 Nov 2026) — owner: "10-14" (recommendation 10)
- Replaces "Registration itself is kept" (2 Nov 2026) for enquiries: anyone can send an enquiry with name + phone
  (+ optional e-mail) and consent; no SMS code (WhatsApp shows the team who is writing). Accounts stay optional, for
  keeping the list, past enquiries and the personal catalogue. Account enquiries still follow ENQUIRY_VERIFICATION.
- Also approved: the duplicate photo gallery on the home page removed (recommendation 14).

## Quiet pass REVERTED (6 Nov 2026) — owner: "Go back to the earlier look completely."
The look stays as it was before the quiet pass. Do not apply the design review's changes without asking again.

## Quiet pass (6 Nov 2026, later reverted) — owner: "ok go on" to the design review's changes 1 and 2
- Same look (palette, Fraunces + Work Sans, photographs, pill buttons) without the ornaments, and a shorter home
  page. Details: docs/DESIGN.md "Quiet pass"; numbers: docs/DESIGN-REVIEW.md. Reversible: client/src/quiet.css.
- Waiting for the owner: photographs of Vanity Pouch, Lunch Bag, Card Holder and Thorana.

## Phase 2 — owner's answers (5 Nov 2026)
- Look: keep the current website look (website.zip: Fraunces/Work Sans, terracotta/maroon, rounded) for Phase 2 work.
  DESIGN.md's original Anek Latin / square-corner system is not applied. Settle the overall look later.
- Delivery: a zip after each task (no repository).
- Fabric and colour belong to variants (a tote's zari and canvas pieces differ). Values come from the team (Admin or
  Excel); the 5 Nov sheet had none. Filters hidden until used.
- Instagram feed (task C): waiting for the owner.
- Analytics (task D): Google Analytics 4 only after the visitor accepts (opt-in banner; no Google request before);
  choice kept in the browser; withdrawal deletes the cookies. Admin pages not counted; Google signals and ad
  personalisation off; cookies limited to /aarohi; page addresses sent without their ?query. The measurement ID is a
  server setting (GA_MEASUREMENT_ID), so no rebuild is needed. Events: whatsapp_click, enquiry_submit,
  custom_order_submit, corporate_form_submit. The privacy text changes only when analytics is on.
  Waiting for the owner: the measurement ID, retention choice, DSF approval of the new privacy wording.
- Instagram (task C, built ahead of the owner's details): server fetches the latest 8 posts every 6 h with the
  Instagram API with Instagram Login (professional account, long-lived token renewed weekly), copies the pictures to
  our server (480 px), and the home page loads the section only when scrolled near. Off without settings; handle only
  = Follow link. Waiting for the owner: the Instagram username and a token (DEPLOYMENT.md section 11).
- Deployment (task E): small VPS, Ubuntu, nginx + certbot, Node 20, systemd service (no pm2), releases with automatic
  roll-back, data in /var/lib/aarohi, nightly backups. Both addresses prepared; recommended: aarohi.dsfindia.org unless
  WordPress moves to the same VPS (a path on www.dsfindia.org must be served by whatever serves www.dsfindia.org).
  Waiting for the owner: which address, where WordPress is hosted, the VPS provider, SMTP details.

## Owner's answers — 29 Oct 2026
| Q | Answer | Applied as |
|---|---|---|
| a) Admin e-mail | admin123@gmail.com / admin@123, temporary | Created by `npm run create-admin`, not stored in code. Must be changed at first login. Replace with the real NGO address before launch. |
| b) Zari totes | Both ₹400 | AAR-016 ₹450→₹400, AAR-020 ₹300→₹400 |
| c) Travel kit | "yes" (unclear) | **Not resolved.** Kept the spreadsheet: Travel Kit ₹450, 2 compartment ₹500. No separate ₹1000 Travel Combo was added. Please confirm. |
| d) Kept products | Stock 10; Eco Tote → Tote Bags; combos → Gift Combos | AAR-050 Eco Crafted Tote ₹400, AAR-051–054 Combo Sets 1–4 (₹1000, ₹1000, ₹1000, ₹500) |
| e) Catalogue products without photo | Leave out | Applies in phase e. Website shows "Photo coming soon". |
| f) Guests | Must register before adding to wishlist | Wishlist needs login. Default (please confirm): sending an enquiry also needs a verified e-mail and mobile (`REQUIRE_VERIFIED_FOR_ENQUIRY=true`). |
| g) Spelling | Correct it | Embridered→Embroidered, Dairies→Diaries, Hand Painted-new→Hand painted (New), "com"→"compartment", torona→thorana, consistent capitals. Existing SKUs not changed. Full list: `server/data/seed-report.md`. |
| h) SMS/SMTP/hosting | Later | Console mode now; switch by environment variables. |

## Product IDs and SKUs
- Product ID = `AAR-` + 3 digits, one higher than the highest number ever issued; deleted numbers are never reused. After seeding, the next is **AAR-055**.
- SKU = `AAR-<product prefix>[-<modifier>…]-<design>-<NNN>`, NNN = the Product ID number. Example: Big Zari tote → `AAR-TOT-BG-ZR-055`.
- Admins cannot type or edit a Product ID or SKU. Existing SKUs are kept as they are, including AAR-039…048 whose SKU number is one lower than the ID.
- Codes come from a table (seeded from codes already used in the sheet). New codes: ECO, CMB, S1–S4 for the kept products. Admins can add codes.

## Homepage grouping (25 products)
Tote Bag (size, design) · Sling Bag (compartments, size, design) · Phone Sling · Laptop Sleeve (style, design; size 13"/15" chosen separately, same price) · Tab Sleeve (style) · Travel Kit (style, design) · Pencil Pouch · Vanity Pouch · Lunch Bag · String Bag · Small Pouch · Prosperity Purse · Diaries · File Folder · Table Linen (runner/mats/coasters) · Tray · Key Holder · Card Holder · Diya · Thorana · Eco Crafted Tote · Combo Sets 1–4.

## Statuses
draft (not public) → published → archived (hidden, can be restored to draft) → deleted (hidden, record kept with date, not restorable from the admin screens). Only published products with published variants are public.

## Build plan
a) **Done:** database, accounts, admin product management, automatic IDs/SKUs
b) Master spreadsheet sync + history sheet — next
c) **Done:** wishlist + enquiries, enquiry statuses
d) **Done, with 520px photos:** React website + admin screens, option picker. Full-size photos from PRODUCTS_2026.zip still needed; admin photo upload not built
e) **Done:** catalogue PDFs from the owner's Front / Middle / Back templates — full catalogue (home page, published products with photos) and personal catalogue (wishlist, 6+ pieces, 6 per page); admin photo upload
f) **Done:** design and motion pass (docs/DESIGN.md, plans/README.md)
g) Final tests + deployment

## Website decisions (29 Oct 2026)
- Greyed-out options stay clickable: picking one switches the other choices and says why (e.g. "Quilt is made only with size Big").
- Laptop sleeve size 13"/15" must be chosen; it does not change price or SKU and is written into the enquiry.
- Where a design has no photo of its own, the product's range photo is shown with a note saying so.
- Thorana has no photo: the earlier site used the Combo Set 4 photo for it, which shows a different product.
- Images on the site: your product photos, and crops of your catalogue (cover border, page 14 artisan and stall photos, page 14 text adapted). Nothing else.

## Catalogue (31 Oct 2026)
- Built in the browser from the live product data, so it always matches the website; A4, 150 dpi pages.
- Full catalogue: everyone can view and download it; only published products with a photo (owner: "leave out").
- Personal catalogue: logged-in customers with 6 or more pieces in total in the wishlist ("more than 5 items"); unavailable items are left out; a piece without a photo shows "Photo coming soon".
- Where a design has no photo of its own, the product's range photo is used in the PDF (no note on the page).

## Catalogue, revised (31 Oct 2026) — owner: "the original catalog is not the one you are showing"
- Home page now offers the printed 2026 catalogue itself (view all 14 pages, download the PDF unchanged).
- The live catalogue ("Today's collection") follows the printed catalogue's layout and order instead of a 6-card grid,
  and uses the printed catalogue's product descriptions (seeded into products, editable in Admin).
- The customer's wishlist catalogue keeps the owner's rule from the earlier request: front cover, middle pages with max 6 products, back cover.
- The PDF is the 2.9 MB web copy made earlier; the 66 MB original was not in the handover.

## Original catalogue received (31 Oct 2026)
- Aarohi_catalogue_2026.pdf (66 MB, Canva). Download copy made by re-compressing its 108 photos to JPEG (max 1700 px, quality 80):
  9.3 MB, 14 pages, text and fonts untouched, visually checked against the original.
- Fonts embedded in it: Lexend Giga (body text), Poppins Medium/SemiBold, Rubik Distressed ("2026"), Courier Prime.
  "Today's collection" now uses Lexend Giga.
- Its photos are at most about 720 px wide, so they are not used to replace the product photos; full-size photos (PRODUCTS_2026.zip) are still wanted.

## Enquiry-site changes (owner: "do all the changes you recommended", 2 Nov 2026)
Done:
- Words: "Wishlist" → "Enquiry list" (/enquiry-list; /wishlist redirects), "Save to wishlist" → "Add to enquiry";
  stock shown only as "Available" / "Made to order"; a "No online payment" note beside every price.
- Product page: one main action (Add to enquiry) and "Ask about this on WhatsApp" (no account; message names the piece and price).
  E-mail enquiry moved to the enquiry list. SKUs hidden from customers (kept in the WhatsApp message and admin).
- Enquiries now need only the SMS-confirmed mobile (ENQUIRY_VERIFICATION=mobile); e-mail confirmation optional.
  Registration itself is kept, as the owner decided earlier.
- Sign-up: date of birth removed from the form; privacy consent tick-box required and recorded (users.consent_at).
- New pages: About, How ordering works (FAQ), Corporate and bulk orders (form, no account), Contact, Privacy policy, Terms.
  Phone menu; footer links.
- Bulk/corporate requests stored (bulk_enquiries), receipt e-mailed to the sender, alert to NOTIFY_EMAIL; Admin → Bulk requests.
- Every enquiry: receipt e-mail to the customer and alert e-mail to the team (console until SMTP is set up).
- "Delete my account" on the Account page (personal details removed, enquiry records kept without them).
- One catalogue action on the home page ("Download catalogue (PDF)"); the printed 2026 edition is a small link.
  One price style (₹) in the generated catalogue.
- WhatsApp/social link previews (title, description, photo) for product pages, written by the server.
Waiting for the owner (see content/site.js and the requirements list): FAQ answers on payment, delivery, timing,
customisation, damage and reply time; address, hours, legal name and registration; bulk-order minimum and lead time;
legal approval; SVG logo; impact figures; analytics decision; individual product descriptions; product photos;
domain, hosting, SMTP and SMS.

## Privacy policy and terms adapted from dsfindia.org (2 Nov 2026)
Source: the owner pasted DSF's privacy policy and website terms. Adapted, not copied:
- Kept: ethical-use commitment, anonymous browsing, cookie explanation and refusal, access only by authorised people,
  legal disclosure, outside links, right to update, copyright and permitted use, "as is" information, liability,
  availability by location, prohibited content, no framing, registered office and DSF contacts.
- Removed (not true for this site): age, occupation, postal address and payment details; newsletters, promotions and donation
  reminders; visitor statistics shared "with any person"; "GoDaddy-certified"; old browser/Flash/Acrobat notes.
- Changed for the DPDP Act 2023: consent by tick-box (not "using the site means consent"); 18+ accounts; sharing only with
  hosting/e-mail/SMS services; DSF stays responsible for them (DSF text disclaimed liability); rights to access, correction,
  erasure and nomination; complaint contact and the Data Protection Board; e-mail notice before changes that affect
  existing data.
- Removed from terms: "anything you transmit becomes DSF property for any purpose" (would contradict the privacy policy
  for enquiries) and "supersedes any other agreement" (the confirmed purchase terms apply to purchases).
- Added for Aarohi: enquiries are not orders, prices are a guide, handmade variation, accounts.
- Every statement was checked against the code (e.g. sessions store IP address and browser type; deletion is immediate).
Filled in from dsfindia.org: registered office address, office phone and e-mail, founding line (About page).
Still needed: DSF approval; grievance officer name (optional); retention period; legal form/registration if to be shown.

## Part of dsfindia.org (3 Nov 2026) — owner: attached to www.dsfindia.org/aarohi, DSF site is WordPress
- The app answers everything under BASE_PATH=/aarohi (server) and is built for VITE_BASE=/aarohi/ (website); WordPress keeps
  the rest of the domain. Images, PDFs, photos, API, e-mail links and link previews all use /aarohi.
- Login and form cookies are limited to the /aarohi path, separate from WordPress cookies.
- A "← Dream School Foundation" bar links back to the main site.
- docs/DEPLOYMENT.md covers cPanel Node.js App, VPS (nginx/Apache) and hosting without Node.js (Cloudflare route or
  the aarohi.dsfindia.org fallback), plus the WordPress steps (.htaccess rule, menu item, cache exclusion).
- Still needed: which hosting plan dsfindia.org uses.

## Customer feedback and front-page slideshow (3 Nov 2026)
- Feedback: logged-in customers send rating + text + optional piece, display name and city, with consent to publish.
  Nothing is public until the team approves it (Admin → Feedback); the team can add feedback received elsewhere,
  with the customer's permission. Shown on the home page (only once there is approved feedback), /feedback and the
  product page. E-mail/mobile never shown. Deleting an account deletes its feedback. Privacy policy and terms updated.
- Slideshow: products with a cover photo and a slideshow position (Admin → Products) slide in one after another every
  5.5 s; pauses on hover/focus and with the Pause button; arrows; no automatic movement for visitors who reduce motion.
- The preview/demo shows two feedback entries labelled "Example review (preview only)"; the real site starts empty.
- Fixed while testing: the server now picks up a new website build without a restart, and missing files return 404.

## Prices only on product pages (3 Nov 2026) — owner: show short descriptions instead of price tags
- Home page tiles and the slideshow show the short description (tiles up to 3 lines, slideshow 2) and no price.
- Prices appear on the product page, the enquiry list, the enquiry message and the catalogues.
- WhatsApp/social link previews no longer include a price.

## Shop-easier pass (3 Nov 2026) — owner: "do the modifications available"
- Visitors add pieces to the enquiry list without an account (kept in their browser); an account is created only to send it,
  and the pieces move into the account once (fixed a double-add found by the tests).
- WhatsApp button on every customer page; budget filter; occasion filter (tags set in admin, hidden until used);
  search with everyday words (laptop cover → sleeve, notebook → diaries, lamp → diya) and small spelling mistakes.
- Product page: "You may also like" (same category/occasion) and "Recently viewed" (this browser).
- Enquiry list: optional message for the team (added as "Note:" in the message); "Need many? Ask for a bulk quote"
  fills the corporate form with the pieces and total quantity.
- Admin: Spreadsheet tab (Excel download of products, enquiries, bulk requests, customers; upload products sheet →
  preview → apply, every change logged); Team tab (owner/editor, add by e-mail with temporary password, switch off;
  at least one active owner); occasion tags.
- Photos uploaded in admin get 480 px and 960 px copies; pages use them on phones (srcset).
- Google: sitemap.xml; schema.org Product data on product pages (price range in INR, availability, rating when there is
  approved feedback) and NGO data on other pages.
- Not built (needs DSF input or later): see the list in the reply of 3 Nov 2026 / docs/DEPLOYMENT.md.

## Prototype look restored (4 Nov 2026)
Owner: changing the template would confuse people who saw the prototype. All features kept; the look follows the
prototype index.html (details in docs/DESIGN.md). The enquiry list opens as the prototype's cart drawer; the full page
(/enquiry-list) keeps the message, catalogue and bulk-quote options.

## 20 Nov 2026 — scrolling and transitions
Owner: "i found some glitches and lag while scrolling fix this and apply smooth minimal transitions".
Section entrances are now short and small (350 ms, 8 px); the product grid and Instagram pictures no longer animate
in; the sticky header has no blur; pages fade in over 180 ms (this relaxes the earlier "page change is instant" rule:
nothing waits for the fade).

## 20 Nov 2026 — home page collection
Owner: show the first 8 products with "Show all 25 pieces"; filters, search and sort keep working on all; a filter
or search shows every match. Pieces without a photo go last in the default order.

## 21 Nov 2026 — seven changes (owner's answers to four questions)
- Slideshow small picture: a separate **single-piece photo** per product, uploaded in Admin; the small picture
  follows the big one exactly. Until uploaded: a close-up of the cover photo.
- Menu: **Home** and a new **Collection** page (Shop by Category + full collection). Collection shows the first 8 with
  **Show all** / **Show less**.
- Leaving the website: a notice before **every** outside link, WhatsApp and e-mail included (also when sending an
  enquiry); then a new tab. (Not on the admin pages.)
- DSF links: "← Dream School Foundation" removed from the top bar and phone menu only; footer badge/link stay;
  "Know more" button on About.
- Admin: Log out button; "Add a new product" before "Add a variant". Product page: no "No online payment…" line.
- 21 Nov 2026 (later): the leaving notice has "Don't ask again during this visit"; after adding a product, Admin goes
  straight on to its first variant.

## 25 Nov 2026 — admin dashboard and offline sales
- Dashboard for **both** the team's daily work (needs attention) and results; first tab, **all admins**; default
  period **last 30 days** vs the 30 before (7 / 90 days / this year buttons).
- Numbers: enquiries and pieces, popular products, replies and follow-up, bulk/custom/stock, **inventory**.
- **No money on screen** (counts and pieces); sale prices are recorded and appear only in the Excel report.
- **Offline sales** are recorded in Admin (form + Sales tab + Excel upload for bulk), with place, price each, buyer
  name/phone (owners only see these), note; they **lower stock at once**. Website enquiries do not change stock.
- A sale above the stock is **saved** (stock to 0), with a warning and a "Needs attention" item until Checked.
- A **badge** with the number of things needing attention on the Dashboard tab and the header's Admin button.
- Editors see everything except buyers' names and phone numbers.
