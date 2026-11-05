# Putting Aarohi online at www.dsfindia.org/aarohi

dsfindia.org is a WordPress site. Aarohi is a separate small application (Node.js + a database file) that answers
every address starting with **/aarohi**. WordPress keeps everything else. Visitors see one website.

```
www.dsfindia.org/            → WordPress (unchanged)
www.dsfindia.org/wp-admin    → WordPress (unchanged)
www.dsfindia.org/aarohi/...  → Aarohi application (pages, enquiry list, admin, catalogues, photos, /aarohi/api)
```

The Aarohi app never touches WordPress files or its database. Its login cookies are limited to `/aarohi`.

## 1. First find out which hosting dsfindia.org is on

Ask whoever manages DSF's GoDaddy (or other) account. Then follow **one** of the three routes below.

| If the hosting is… | Route |
|---|---|
| Linux hosting with **cPanel** that shows **“Setup Node.js App”** (many GoDaddy Web Hosting plans) | **A** |
| A **VPS / dedicated server** (DSF or its developer has full control, nginx or Apache) | **B** |
| **GoDaddy Managed WordPress**, WordPress.com, or any hosting without Node.js | **C** |

Requirements in every route: Node.js 20 or newer, HTTPS, a folder outside the WordPress folder that is kept between
updates (for the database and uploaded photos), and daily backups of that folder.

## 2. Prepare the files (on any computer)

```
cd client && npm ci && npm run build        # builds the website for /aarohi into client/dist
cd ../server && npm ci --omit=dev
```
Upload the `server/` folder **and** `client/dist/` (keep the layout `aarohi-app/server` and `aarohi-app/client/dist`).
Do not upload `node_modules` if the host installs them itself (Route A), and never upload `server/data` from a test computer.

## 3. Settings (`server/.env`, or the host's “environment variables” screen)

```
NODE_ENV=production
APP_URL=https://www.dsfindia.org/aarohi
BASE_PATH=/aarohi
COOKIE_SECURE=true
TRUST_PROXY=1
DB_FILE=/home/<account>/aarohi-data/aarohi.db        # outside the WordPress folder
UPLOADS_DIR=/home/<account>/aarohi-data/uploads
PRIVATE_UPLOADS_DIR=/home/<account>/aarohi-data/private   # custom-order pictures; must NOT be inside a public web folder
MAIL_TRANSPORT=smtp                                   # plus SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS
MAIL_FROM=Aarohi <aarohi@dsfindia.org>
NOTIFY_EMAIL=aarohi@dsfindia.org
SMS_PROVIDER=…                                        # once a provider is added (section 7)
CONTACT_WHATSAPP=917204783332
CONTACT_EMAIL=aarohi@dsfindia.org
GA_MEASUREMENT_ID=G-XXXXXXXXXX                        # optional, see section 9; empty = no analytics
```
First time only, in a terminal on the server (in `aarohi-app/server`):
```
npm run seed
npm run create-admin -- <real admin e-mail> '<temporary password>'
```

## Route A — cPanel “Setup Node.js App”

1. cPanel → **Setup Node.js App** → **Create Application**.
   - Node.js version: 20 or newer · Application mode: Production
   - Application root: e.g. `aarohi-app/server` (a folder **outside** `public_html`)
   - **Application URL: `dsfindia.org/aarohi`**
   - Application startup file: `src/index.js`
2. Add the environment variables from section 3 on the same screen.
3. Press **Run NPM Install**, then open the terminal and run the two first-time commands.
4. Press **Restart**. Open `https://www.dsfindia.org/aarohi/api/health`.
   - It shows `{"ok":true}` → done.
   - It shows “Not found” from Aarohi → this host removes `/aarohi` before passing requests on. Set `BASE_PATH=`
     (empty; keep the website built for /aarohi) and restart. Check again.
5. Open `https://www.dsfindia.org/aarohi`, log in at `/aarohi/admin`, then do the WordPress steps in section 5.

## Route B — VPS with nginx or Apache

Run the app with a process manager, e.g. `pm2 start src/index.js --name aarohi` (from `aarohi-app/server`), then send
`/aarohi` to it. WordPress keeps working as before. The app expects the full path, so pass `/aarohi` on unchanged.

nginx (inside the existing `server { … }` block for www.dsfindia.org, **above** WordPress's `location /`):
```nginx
location /aarohi {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    client_max_body_size 15m;       # photo uploads in admin
}
```
Apache (needs mod_proxy, mod_proxy_http and mod_headers; in the site's VirtualHost):
```apache
ProxyPreserveHost On
ProxyPass        /aarohi http://127.0.0.1:3000/aarohi
ProxyPassReverse /aarohi http://127.0.0.1:3000/aarohi
RequestHeader set X-Forwarded-Proto "https"
```

## Route C — hosting that cannot run Node.js

Run the Aarohi app on a small separate server (a VPS, or a service such as Render or Railway with a persistent disk),
then make `www.dsfindia.org/aarohi` point to it:
- **Cloudflare** in front of dsfindia.org: a Worker or route that forwards `www.dsfindia.org/aarohi*` to the Aarohi server, keeping the path; or
- ask the host whether they can add a reverse-proxy rule for one path.

If neither is possible, the fallback is **aarohi.dsfindia.org** (one DNS record): build with `VITE_BASE=/`, set
`BASE_PATH=` (empty) and `APP_URL=https://aarohi.dsfindia.org`. Nothing else changes.

## 5. WordPress steps (every route)

1. **Let /aarohi pass.** If WordPress still shows its “Page not found” at `/aarohi`, add this to the `.htaccess` in the
   WordPress folder, **above** `# BEGIN WordPress`:
   ```apache
   RewriteEngine On
   RewriteRule ^aarohi(/.*)?$ - [L]
   ```
   Make sure no WordPress page or post uses the address (slug) `aarohi`.
2. **Menu:** WordPress admin → Appearance → Menus → add a **Custom Link** “Aarohi” → `https://www.dsfindia.org/aarohi`.
3. **Optional:** a WordPress page or footer line “Handmade by our women artisans — visit Aarohi”.
4. **Privacy:** add to DSF's WordPress privacy policy: “The Aarohi collection has its own privacy policy:
   www.dsfindia.org/aarohi/privacy”.
5. **Caching plugins and CDN:** exclude `/aarohi` from page caching (WP Rocket, LiteSpeed Cache, W3 Total Cache,
   Cloudflare cache rules), or logins and enquiry lists will show the wrong person's data or old pages.
6. Security plugins (Wordfence etc.) protect only WordPress; they do not affect /aarohi.

## 6. Check after going live

- `https://www.dsfindia.org/aarohi` shows the collection; `https://www.dsfindia.org/` is still the normal DSF site.
- Register, confirm the mobile code, add a piece, send an enquiry; the receipt e-mail arrives.
- Log in at `/aarohi/admin` and change the temporary admin password.
- Share a product link on WhatsApp: it shows the photo, name and price.

## 7. E-mail and SMS

- **E-mail:** DSF's mail provider (Google Workspace, Zoho, GoDaddy mail) or a sending service (Brevo, Amazon SES,
  Postmark). Add **SPF, DKIM and DMARC** records for dsfindia.org, or mails go to spam.
- **SMS codes:** choose a provider (e.g. MSG91, Twilio), register a DLT sender ID and template (required in India,
  takes some days), and add it in `server/src/lib/sms.js`.

## 8. Backups

Copy the `aarohi-data` folder (database, uploaded photos and the private custom-order pictures) every day. For a consistent copy while running:
`sqlite3 aarohi.db ".backup aarohi-backup.db"`. Keep backups private: they contain customers' contact details.

## 9. Visitor statistics (Google Analytics 4) — optional

Nothing is sent to Google unless `GA_MEASUREMENT_ID` is set **and** the visitor presses “Accept” in the banner.

1. analytics.google.com → Admin → **Create property** “Aarohi” (time zone India, currency Indian Rupee) →
   **Data stream** → Web → `https://www.dsfindia.org/aarohi` (or `https://aarohi.dsfindia.org`).
   Copy the **Measurement ID** (`G-…`). If DSF already has a GA4 property for dsfindia.org, a separate property for
   Aarohi keeps the two apart; either works.
2. In the data stream's **Enhanced measurement**, switch **off** “Page changes based on browser history events” and
   “Form interactions” (the site sends its own page views and form events; leaving them on counts things twice).
3. Admin → **Data collection**: leave **Google signals** off. Admin → **Data retention**: choose 2 or 14 months and write
   the same in `client/src/content/site.js` (`ORG.analyticsRetention`), then rebuild the website.
4. Admin → **Events** (after the first visits): mark `enquiry_submit`, `custom_order_submit` and
   `corporate_form_submit` as **key events**. `whatsapp_click` has a `link_location` (floating_button, footer,
   product_page, enquiry, page, corporate_thank_you, custom_order_thank_you); add it as a custom dimension to see it in reports.
5. Put `GA_MEASUREMENT_ID=G-…` in `server/.env` and restart the app. The website build does not change.
6. Check: open the site in a private window → the banner appears → Accept → GA → Reports → **Realtime** shows you.
   The privacy policy now has the “Cookies and analytics” section; DSF should approve the wording.
