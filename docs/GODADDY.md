# Putting Aarohi on GoDaddy (Node.js Apps) — step by step

For DSF's GoDaddy **Web Hosting** plan, which includes **Node.js Apps** (25 slots). Aarohi goes on its own address,
**https://aarohi.dsfindia.org**, and **dsfindia.org/aarohi** forwards there. The WordPress site at www.dsfindia.org
is not changed by any of these steps except the small redirect in step 8.

You need: the GoDaddy login, the WordPress admin login, the file **aarohi-godaddy.zip**, and 30–60 minutes.
Do steps in order. Where it says **stop**, do not continue: send a screenshot instead.

---

## 0. Before you start
- ✅ Backup of the WordPress site (done 26 Nov 2026 with UpdraftPlus).
- GoDaddy → **My Products → dsfindia.org → DNS**: take a **screenshot of all records** (or *Export zone file*).
  If an address setting is ever changed by mistake, this puts the main site back.

## 1. Add the app
1. GoDaddy → your **Web Hosting** plan → **Node.js Apps** → **Add App**.
2. Name: `aarohi`. If asked for a Node.js version, choose **22** (20 also works).
3. Upload **aarohi-godaddy.zip** (as a zip; do not unpack it first).
4. If the form has **Environment variables** (sometimes called *Secrets* or *Settings*), add two:
   | Name | Value |
   |---|---|
   | `INITIAL_ADMIN_EMAIL` | the DSF e-mail of the first admin (a real address, not a test one) |
   | `INITIAL_ADMIN_PASSWORD` | a **temporary** password of **12 or more characters**; you change it at the first login |
   If the form has **no** environment variables: **stop** and tell me; I will send a zip that contains them instead.
5. Do **not** attach a domain yet. Start the deployment and wait until it says it is running.

GoDaddy installs everything itself (about 1–3 minutes). The first start fills the shop with the 25 products and
their photos from the master spreadsheet, and creates the admin from step 4.

## 2. Look at it on the temporary address
GoDaddy shows a temporary address for the app (something like `https://….godaddysites.com` or similar).
Open it and check: the home page with photos, **Collection**, a product page, the enquiry list.
- If the page does not open or shows an error: open the app's **Logs** in GoDaddy, **stop** and send a screenshot.
- The address must start with **https://** (padlock). Logging in needs it.

## 3. First login
1. Open `<temporary address>/admin`, log in with the e-mail and temporary password from step 1.
2. Choose your own password (the form asks for it).
3. In GoDaddy, **delete** the two `INITIAL_ADMIN_…` environment variables (they are not used again, but they should
   not stay). Restart the app if GoDaddy asks.
4. Add the other team members in **Admin → Team**.

## 4. Safety test — important (10 minutes)
GoDaddy keeps only one folder (`public/assets`) when a new version is uploaded. Aarohi keeps its database, photos and
customers' pictures there. This test proves that (a) the data really survives an update and (b) nobody can download
the database from the internet.
1. **Make a change:** Admin → Products → pick any product → upload a photo (any picture). Then Admin → Dashboard →
   **Record an offline sale** of 1 piece, place "Test".
2. **The database must not be downloadable:** open `<temporary address>/assets/aarohi-data/aarohi.db` in the browser.
   - ✅ Good: "Not found", an error page, or an Aarohi page.
   - ❌ If a **file downloads**: **stop** and tell me immediately (and delete the app in GoDaddy until it is fixed).
   - Do the same for `<temporary address>/public/assets/aarohi-data/aarohi.db`.
3. **The data must survive an update:** in GoDaddy, upload **the same aarohi-godaddy.zip again** as a new version
   (*Redeploy* / *Upload new version*). When it is running again, log in: the photo from 1. and the test sale must
   still be there.
   - ❌ If they are gone: **stop** and tell me (GoDaddy is not keeping the folder; then Aarohi needs a small VPS).
4. Clean up: Admin → **Sales** → **Undo** the test sale; put the product's old photo back or remove the test one.

## 5. Attach the address aarohi.dsfindia.org
1. The app's **Settings → Domain** (or *Connect domain*).
2. Choose / type **`aarohi.dsfindia.org`** — a **sub**domain.
   - ❌ **Never** choose `dsfindia.org` or `www.dsfindia.org`: GoDaddy would immediately send DSF's main website
     visitors to Aarohi instead of WordPress.
3. GoDaddy adds the address record by itself (dsfindia.org is registered at GoDaddy). The padlock (HTTPS) can take
   from a few minutes up to a few hours.
4. Check: `https://aarohi.dsfindia.org` opens Aarohi, and `https://www.dsfindia.org` is still the normal DSF site.

## 6. Check after going live
- Log in at `https://aarohi.dsfindia.org/admin`.
- Send yourself a test enquiry **without an account** on WhatsApp; it appears in Admin → Enquiries. Set it to
  Cancelled afterwards.
- Share a product link on WhatsApp: it shows the photo and name.
- On a phone: follow the 10-minute phone test in docs/LAUNCH-CHECKLIST.md, step 5.

## 7. (Optional now, needed later) E-mail and SMS
Until these are set, e-mails (receipts, password resets, team alerts) are not sent; enquiries still work.
When DSF has the SMTP details (docs/LAUNCH-CHECKLIST.md, step 1), add them as environment variables in the app:
`MAIL_TRANSPORT=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`. Do **not** change the domain's
MX records (those are DSF's mailboxes).

## 8. dsfindia.org/aarohi → aarohi.dsfindia.org (in WordPress)
So that `dsfindia.org/aarohi` (and anything under it, e.g. old links) opens Aarohi. Use **one** of the two:
- **Plugin (no code):** WordPress → Plugins → Add New → **Redirection** → install, activate, set up.
  Tools → Redirection → **Add new**: Source URL `^/aarohi(/.*)?$` with **Regex** ticked, Target URL
  `https://aarohi.dsfindia.org$1`, then Save. (Type 301 is the default.)
- **.htaccess:** GoDaddy → File Manager → the WordPress folder → `.htaccess` → add **above** `# BEGIN WordPress`:
  ```apache
  RewriteEngine On
  RewriteRule ^aarohi(/.*)?$ https://aarohi.dsfindia.org$1 [R=301,L]
  ```
Then check `https://www.dsfindia.org/aarohi/collection` lands on `https://aarohi.dsfindia.org/collection`.
Make sure no WordPress page or post uses the slug `aarohi`.
Also add **Aarohi** to the WordPress menu: Appearance → Menus → Custom Link → `https://aarohi.dsfindia.org`.

## Updates through GitHub — one repository for everything (26 Nov 2026)
GoDaddy's Node.js Apps update an existing app only from **GitHub** (a zip can only create a new app). The whole
project lives in **one private GitHub repository**; it is also the folder on DSF's computer
(`E:\Website_builder\Aarohi-site`). The top-level `package.json` tells GoDaddy what to do:
`npm install` runs `deploy/godaddy/install.js` (installs the server's libraries, builds the website for its own
address, creates `server/.env` from `deploy/godaddy/aarohi.env` if missing) and `npm start` starts the server.
1. GoDaddy → the app → **Connect GitHub** → sign in to GitHub, allow access to **this repository only** → branch
   **`main`** → deploy. The first GitHub deploy is also the update test: the shop's data must still be there.
2. Every later update: the new version is pushed to `main`; press **update** (or it updates by itself, if GoDaddy
   offers automatic deploys). The data in `public/assets/aarohi-data/` is never in git, so an update cannot touch it.
3. On the computer, `git pull` in `E:\Website_builder\Aarohi-site` keeps the local copy the same as GitHub.
The zip (`deploy/godaddy/make-package.sh`) is only needed to create a new app from scratch.

## Later: backups
- **Backups:** GoDaddy's Node.js Apps have no scheduled jobs, so Aarohi's nightly backup does not run there. Until a
  "Download a full backup" button is added to Admin, download **Admin → Spreadsheet** (Products, Enquiries, Bulk,
  Custom, Customers) and **Dashboard → Download Excel report** every week and keep them in DSF's Google Drive.

## If something goes wrong
- The app will not start: GoDaddy → the app → **Logs**; send the last 30 lines.
- WordPress looks wrong: Aarohi does not change WordPress. Check step 8 only (remove the redirect rule); restore
  from the UpdraftPlus backup if needed.
- The main site went to Aarohi: a domain was attached wrongly in step 5. Remove `dsfindia.org` / `www.dsfindia.org`
  from the app's domains and restore the DNS records from your screenshot in step 0.
