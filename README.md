
# Aarohi website — [aarohi.dsfindia.org](https://aarohi.dsfindia.org/)

Aarohi runs next to DSF's WordPress site and answers every address under `/aarohi`. Going live: `docs/DEPLOYMENT.md`.

Backend for the Aarohi website of Dream School Foundation. The database is the source of truth.
The old single-file site (`SOURCE_CODE_ARCHIVE/deliverable/index.html`) is unchanged and remains the working site until this one is complete.

## What is in it
- **Server** (`server/`): Node.js + Express + SQLite; configured only by environment variables (`server/.env.example`).
  Accounts (register, e-mail link, mobile SMS code, password reset), admin product management with automatic Product ID / SKU,
  wishlist, enquiries (WhatsApp / e-mail message with `qty × ₹unit = ₹line` and an estimated total, saved with a reference), change log.
- **Website** (`client/`): React + Motion. Home with the collection, product pages with the option picker, wishlist, account pages, admin screens.
  The server serves the built website from `client/dist`.
- Seeded from the master spreadsheet (49 rows) + 5 kept products → 25 homepage products. Corrections: `server/data/seed-report.md` after seeding.
- E-mail and SMS print to the server console until SMTP and an SMS provider are configured.

Not built yet: master spreadsheet sync; uploading a PDF as a product photo (images only for now). See `docs/DECISIONS.md`.

## Run it on your computer
1. Install **Node.js LTS** (version 20 or newer) from https://nodejs.org.
2. Unzip `aarohi-app.zip`.
3. Start it:
   - **Windows:** double-click `start.bat`.
   - **Mac / Linux:** open Terminal in the `aarohi-app` folder and run `sh start.sh`.
4. Open **http://localhost:3000/aarohi** (the same path as on aarohi.dsfindia.org ). The first start takes a few minutes (it downloads the libraries and builds the website).
5. Keep that window open while you use the site. E-mail confirmation links and SMS codes are printed there until real e-mail and SMS are set up.

To start again from an empty shop, stop the site and delete the folder `server/data` (this deletes accounts, enquiries and edits).

Manual steps (same thing):
```
cd client && npm install && npm run build
cd ../server && npm install && cp .env.example .env
npm run seed                                            # only on an empty database
npm run create-admin -- admin123@gmail.com 'admin@123'  # temporary password, changed at first login
npm start                                               # http://localhost:3000/aarohi
npm test                                                # 54 automated tests
npm run backup                                          # checked copy of the database (data/backups)
```

## Where things are
| What | Where |
|---|---|
| Admin login | **Log in** (top right) with the admin e-mail and password. First time: choose a new password. Then **Admin** appears in the top menu (address `/admin`). |
| Add a product / variant | Admin → **Add**. Product ID and SKU are created automatically. New items start as Draft; press **Publish** to show them. |
| Edit price or stock | Admin → **Products**: change the numbers, press **Save**. |
| Hide, restore, delete | Admin → **Products**: **Unpublish**, **Archive** (hidden, can be restored), **Delete** (asks to confirm; hidden, record kept). Works for one variant or a whole product. |
| Descriptions | Admin → **Products** → **Description** under each product. Filled from the printed catalogue's text; used on the product page and in today's catalogue. |
| Photos | Admin → **Products**: **Upload / Replace / Remove** for each product's cover photo and each variant (JPEG, PNG or WebP up to 10 MB; saved as WebP, 1600 px). |
| Printed catalogue 2026 | Home page → **The Aarohi catalogue** → **Catalogue 2026** → **View catalogue 2026** / **Download PDF**. Your 14-page catalogue exactly as designed. The download (`client/public/catalogue/Aarohi-Catalogue-2026.pdf`, 9 MB) is your 66 MB original with its photos re-compressed: same pages, text still selectable. Page images for the viewer: `client/public/img/original/`. To offer the 66 MB file instead, put it there under the same name. |
| Today's catalogue | Same section → **Today's collection** → **View today's catalogue** / **Download PDF**. The printed catalogue's look (cover, photo frames with text bubbles, "Rs. … Onwards", full pages for the travel kit, combos and table linen, back page) rebuilt from the live products, so additions, edits and deletions show. Only published products with a photo. |
| Customer's own catalogue | **Enquiry list** → **Your own catalogue** → **Preview my catalogue** / **Download my catalogue**. Unlocks at 6 or more pieces. Same covers; product pages show the customer's pieces with quantity × price and the estimated total. |
| Catalogue templates | `client/public/img/catalogue/front.jpg`, `middle.jpg`, `back.jpg` (your Front_Cover / Middle / Back-Cover template PDFs at 150 dpi). Replace a file with a new A4 image of the same size (1241 × 1755 px) to change a template. Layout code: `client/src/catalogue/catalogue.js`. |
| Your own details (FAQ answers, address, reply time, bulk-order terms, legal name) | `client/src/content/site.js`. Anything left `null` is not shown on the site. Rebuild the website after editing (`npm run build` in `client/`). |
| Spreadsheets | Admin → **Spreadsheet**: download products (with prices and stock), enquiries, bulk requests and customers as Excel; upload the products sheet to change Price, Stock, Status or Short description (you see every change before it is applied). |
| Team members | Admin → **Team** (owners only): add people by e-mail as **Owner** or **Editor**, change roles, switch accounts off. Editors cannot see customers or the team. |
| Fabric and colour | Admin → **Products**: **Fabric** and **Colour** boxes on each variant (comma-separated, e.g. “Cotton, Zari”), or the Fabric / Colour columns of the products spreadsheet. They feed the home-page Fabric and Colour filters, which appear once a product has a value. |
| Occasions and slideshow | Admin → **Products**: “Occasions” tags feed the home-page occasion filter; “Front-page slideshow position” picks the slideshow pieces. |
| Google | `https://www.dsfindia.org/aarohi/sitemap.xml`: submit it in Google Search Console. Product pages carry product data for Google. |
| Instagram feed | Home page section with the latest 8 posts, footer and Contact links. Settings `INSTAGRAM_HANDLE` (link only) and `INSTAGRAM_ACCESS_TOKEN` (posts); both empty = nothing shown. Pictures are copied to our server; the token renews itself weekly. Setup: `docs/DEPLOYMENT.md` section 11. Wording: `client/src/content/home.js` (INSTAGRAM). |
| Visitor statistics (Google Analytics 4) | Off until `GA_MEASUREMENT_ID` is set in `server/.env` (then restart). Visitors are asked first; nothing loads from Google before “Accept”. Counts page views and the events `whatsapp_click`, `enquiry_submit`, `custom_order_submit`, `corporate_form_submit` (no names, e-mails, phones or typed text). Visitors change their choice with **Analytics settings** in the footer. The privacy policy's cookie section changes by itself when analytics is on. Setup: `docs/DEPLOYMENT.md` section 9. Browser check: `tests-e2e/analytics_check.cjs`. |
| Custom orders | Website → **Custom orders** (`/custom-orders`, no account needed): how it works, ideas, form with an optional reference picture. Admin → **Custom orders**: see them, open the picture, set a status; Excel download under **Spreadsheet**. The team e-mail has the picture attached. Pictures are private (`PRIVATE_UPLOADS_DIR`), never on the public site. Page wording: `client/src/content/custom.js`. |
| Corporate and bulk requests | Website → **Corporate orders** (no account needed). Admin → **Bulk requests** to see them and set a status. |
| Privacy policy, terms | `/privacy`, `/terms`. Drafts written from what the site does; DSF must approve them (set `LEGAL.approved` in `site.js`). |
| Enquiries | Admin → **Enquiries** (status: New, Contacted, Confirmed, Completed, Cancelled). Customers see theirs under **Account**. |

While changing the website code: keep `npm start` running in `server/`, run `npm run dev` in `client/` and open http://localhost:5173/aarohi/.

## API
All POST/PATCH requests need the header `X-CSRF-Token` with the value of the `aarohi_csrf` cookie.

Public: `GET /api/products`, `GET /api/products/:slug`, `GET /api/config`, `GET /api/health`, `GET /api/instagram`, `POST /api/bulk-enquiries`, `GET /api/custom-orders/options`, `POST /api/custom-orders`

Customer: `GET|POST /api/wishlist`, `PATCH|DELETE /api/wishlist/:id`, `GET|POST /api/enquiries`; without an account: `POST /api/enquiries/guest`

Auth: `GET /api/auth/me`, `POST /api/auth/register`, `/login`, `/logout`, `/verify-email`, `/resend-verification`, `/forgot-password`, `/reset-password`, `/change-password`, `/mobile/send-otp`, `/mobile/verify`

Admin: `GET /api/admin/products[?include_deleted=1]`, `POST /api/admin/products`, `PATCH /api/admin/products/:slug`,
`POST /api/admin/products/:slug/{publish|unpublish|archive|restore|delete}`,
`POST /api/admin/products/:slug/variants`, `PATCH /api/admin/variants/:AAR-code`,
`POST /api/admin/variants/:AAR-code/{publish|unpublish|archive|restore|delete}`,
`GET /api/admin/next-ids?product=&design=&modifiers=`, `GET|POST /api/admin/sku-codes`,
`POST /api/admin/{variants/:code|products/:slug}/photo`, `GET /api/admin/enquiries`, `PATCH /api/admin/enquiries/:ref` (`{status?, notes?}`), `GET /api/admin/custom-orders`, `GET /api/admin/custom-orders/:ref/image`, `PATCH /api/admin/custom-orders/:ref`, `GET /api/admin/low-stock`, `GET /api/admin/dashboard?period=7|30|90|year`, `GET /api/admin/dashboard/report`, `GET /api/admin/attention`, `GET|POST /api/admin/sales`, `POST /api/admin/sales/:ref/undo|checked`, `GET /api/admin/sales/template`, `POST /api/admin/sales/import`, `GET /api/admin/customers`, `GET /api/admin/change-log?entity=&ref=`

## Files
```
server/src/app.js            routes, security headers, rate limits
server/src/schema.sql        database tables
server/src/routes/auth.js    accounts
server/src/routes/admin.js   admin product management
server/src/lib/catalogue.js  Product ID / SKU rules, public catalogue
server/src/lib/mailer.js     e-mail (console or SMTP)
server/src/lib/sms.js        SMS for OTP (console; add provider here)
server/seed/                 master sheet + grouping/corrections map
server/scripts/              seed, create-admin
server/test/                 automated tests
client/src/                  website (pages/, admin/, components/, styles.css, motion.js)
docs/DESIGN.md               design system and motion rules
plans/README.md              animation audit
docs/DECISIONS.md            decisions, defaults, open questions
docs/DEPLOYMENT.md           how to put it on a VPS (nginx + Node 20), step by step
deploy/                      VPS files: install.sh, update.sh (with automatic roll-back), backup.sh, run.sh,
                             aarohi.service (systemd), aarohi.env.example, nginx/ (subdomain or /aarohi path), aarohi.cron
```

# Aarohi-Website-
Developed a responsive e-commerce website for Dream School Foundation's Aarohi handmade collection, featuring dynamic product catalogues, WhatsApp/email enquiries, custom orders, and an admin dashboard for product, enquiry, and sales management, backed by a centralised database.
0e761e8213963022da0d96b0f91ed3e4edeb3c35
