# Putting Aarohi online (small VPS: nginx + Node.js 20 + SQLite)

Aarohi is one small Node.js application with a database file. On a VPS it runs as a system service behind nginx,
which handles HTTPS. Everything the app keeps — the database, uploaded photos and customers' custom-order pictures —
lives in one folder that updates never touch. The ready-made files for this are in `deploy/`.

```
Internet ──https──► nginx (443) ──► 127.0.0.1:3000  Aarohi (systemd service "aarohi", user "aarohi")
                                          │
            /etc/aarohi/aarohi.env  ◄─────┤  settings (passwords; readable only by root and the app)
            /opt/aarohi/current     ◄─────┤  the live version (a link to /opt/aarohi/releases/<date>)
            /var/lib/aarohi         ◄─────┤  aarohi.db · uploads/ · private/   ← the data, kept across updates
            /var/backups/aarohi     ◄─────┘  daily database copies + mirrored photos
```

## 0. Choose the address

| | **A. www.dsfindia.org/aarohi** | **B. aarohi.dsfindia.org** |
|---|---|---|
| Possible when | nginx **on this same VPS** also serves dsfindia.org (WordPress moved to the VPS, or already there) | always: one DNS record pointing at the VPS |
| WordPress | stays on the VPS; you paste 2 blocks into its nginx config | stays wherever it is today, untouched |
| Settings | `APP_URL=https://www.dsfindia.org/aarohi`, `BASE_PATH=/aarohi` | `APP_URL=https://aarohi.dsfindia.org`, `BASE_PATH=` (empty) |

**Recommendation:** if WordPress stays on its current hosting (e.g. GoDaddy) and the VPS is only for Aarohi, use **B**.
A path on www.dsfindia.org can only be sent to the VPS by whatever serves www.dsfindia.org, and shared WordPress
hosting normally cannot do that (for those cases see the appendix). Switching later from B to A (or back) is a
settings change plus `deploy/update.sh`; the data stays the same.

## 1. What you need

- A VPS with **Ubuntu 24.04 or 22.04**, 1 CPU, **2 GB RAM** (1 GB works with the swap file below), 20 GB disk.
  Any provider (DigitalOcean, Hetzner, AWS Lightsail, a local Indian provider…). Choose a data centre in India
  (Mumbai / Bangalore) for speed.
- Access to DSF's DNS (where dsfindia.org is managed) to add one record.
- E-mail sending details (SMTP) — section 9. Until then e-mails only appear in the log.

## 2. Prepare the VPS (once)

Log in as a user with sudo rights, then:

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y nginx certbot python3-certbot-nginx unzip curl rsync
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
node -v
```
`node -v` must show v20.19 or newer (the website's build tool, Vite 7, needs it). Firewall (only SSH and web open; the app itself listens only inside the VPS):
```bash
sudo ufw allow OpenSSH && sudo ufw allow 'Nginx Full' && sudo ufw enable
```
With **1 GB RAM**, add a swap file so building the website does not run out of memory:
```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 3. Install Aarohi

Copy the zip you received to the VPS (from your computer: `scp aarohi-app-phase2E.zip you@VPS-ADDRESS:`), then on the VPS:

```bash
unzip aarohi-app-phase2E.zip && cd aarohi-app
sudo sh deploy/install.sh
```
`install.sh` creates the `aarohi` system user, the folders shown at the top, the settings file, the service and the
daily backup. It is safe to run again; it never overwrites your settings or data.

**Settings:** `sudo nano /etc/aarohi/aarohi.env`. Choose address A or B (comment out the other pair), and fill in the
SMTP details when you have them. Everything else can stay as it is. All settings are explained in `server/.env.example`.

**Put the site live** (the same command is used for every later update):
```bash
sudo sh deploy/update.sh ~/aarohi-app-phase2E.zip
```
It builds the website for the chosen address, installs the server's libraries, backs up the database (from the
second time on), switches to the new version and checks that it answers. The first time it also says:
```bash
sudo sh /opt/aarohi/current/deploy/run.sh seed
sudo sh /opt/aarohi/current/deploy/run.sh create-admin <real admin e-mail>
```
Run those two once: they fill the shop from the master spreadsheet and create the first admin. `create-admin` asks
for a temporary password (12+ characters; it is not shown and does not stay in the shell history); the admin chooses
their own at the first login. On the live server it refuses the test login `admin123@gmail.com` / `admin@123` and
test addresses. **Start from this fresh database: never copy `server/data` from a test computer** (it holds test
accounts and enquiries).

Then run `sudo sh /opt/aarohi/current/deploy/run.sh launch-check` and work through docs/LAUNCH-CHECKLIST.md until
it says "Nothing to fix".

Check: `curl http://127.0.0.1:3000/aarohi/api/health` (address A) or `curl http://127.0.0.1:3000/api/health` (B)
shows `{"ok":true}`.

## 4. nginx and HTTPS

The file `deploy/nginx/aarohi-proxy.conf` (installed as `/etc/nginx/snippets/aarohi-proxy.conf`) holds the shared
settings: pass requests to the app with the visitor's address and https, allow 16 MB uploads, compress text. If you
change `PORT` in the settings, change the port in that file too.

### Address B — aarohi.dsfindia.org
1. **DNS:** add an **A record** `aarohi` → the VPS's IPv4 address (and an **AAAA** record if the VPS has IPv6).
   Wait until `ping aarohi.dsfindia.org` shows the VPS address (minutes to a few hours).
2. nginx:
   ```bash
   sudo cp deploy/nginx/aarohi-subdomain.conf /etc/nginx/sites-available/aarohi.dsfindia.org
   sudo ln -s /etc/nginx/sites-available/aarohi.dsfindia.org /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   ```
3. HTTPS certificate (free, renews itself):
   ```bash
   sudo certbot --nginx -d aarohi.dsfindia.org --redirect
   ```
4. Open https://aarohi.dsfindia.org.

### Address A — www.dsfindia.org/aarohi (nginx on this VPS also serves dsfindia.org)
1. Open the existing nginx file for www.dsfindia.org (e.g. `/etc/nginx/sites-available/dsfindia.org`), find the
   `server { … }` block with `listen 443`, and paste the two blocks from `deploy/nginx/aarohi-path.conf` **above**
   WordPress's `location / { … }`. Their `^~` stops WordPress's own rules for `.js`, `.css`, images and `.php` from
   catching Aarohi's files.
2. `sudo nginx -t && sudo systemctl reload nginx`. HTTPS is the existing certificate for www.dsfindia.org.
3. Do the WordPress steps in section 6.
4. Note: the app sends a "use HTTPS only" header (HSTS) for www.dsfindia.org. That is right as long as the whole
   www.dsfindia.org site is on HTTPS, which it should already be.

**If WordPress uses Apache on this VPS** instead of nginx (needs mod_proxy, mod_proxy_http, mod_headers):
```apache
ProxyPreserveHost On
ProxyPass        /aarohi http://127.0.0.1:3000/aarohi
ProxyPassReverse /aarohi http://127.0.0.1:3000/aarohi
RequestHeader set X-Forwarded-Proto "https"
```
**If Cloudflare's proxy (orange cloud) is in front:** set `TRUST_PROXY=2` and restart.

## 5. Check after going live

- The site opens at the chosen address with the padlock; for A, `https://www.dsfindia.org/` is still the normal DSF site.
- Log in at `/admin` with the temporary password and choose a new one.
- Register as a customer, confirm the mobile code, add a piece, send an enquiry; the receipt e-mail arrives
  (or appears in `sudo journalctl -u aarohi` while e-mail is not set up).
- Send a custom order with a picture; Admin → Custom orders shows it.
- Share a product link on WhatsApp: it shows the photo and name.
- `https://<address>/sitemap.xml` lists the pages: submit it in Google Search Console.
- Ask an uptime service (e.g. UptimeRobot, free) to check `https://<address>/api/health` every 5 minutes.

## 6. WordPress steps (address A; the menu and privacy line also for B)

1. **Let /aarohi pass** (only when WordPress runs on the same server through Apache): if WordPress shows its
   "Page not found" at `/aarohi`, add to the `.htaccess` in the WordPress folder, **above** `# BEGIN WordPress`:
   ```apache
   RewriteEngine On
   RewriteRule ^aarohi(/.*)?$ - [L]
   ```
   Make sure no WordPress page or post uses the address (slug) `aarohi`.
2. **Menu:** WordPress admin → Appearance → Menus → add a **Custom Link** "Aarohi" → the Aarohi address.
3. **Optional:** a WordPress page or footer line "Handmade by our women artisans — visit Aarohi".
4. **Privacy:** add to DSF's WordPress privacy policy: "The Aarohi collection has its own privacy policy:
   <Aarohi address>/privacy".
5. **Caching plugins and CDN:** exclude `/aarohi` from page caching (WP Rocket, LiteSpeed Cache, W3 Total Cache,
   Cloudflare cache rules), or logins and enquiry lists will show the wrong person's data or old pages.
6. Security plugins (Wordfence etc.) protect only WordPress; they do not affect Aarohi.

## 7. Everyday running

| Task | Command |
|---|---|
| Is it running? | `sudo systemctl status aarohi` |
| Log (errors; e-mails and SMS codes while they are in console mode) | `sudo journalctl -u aarohi -f` |
| Restart after changing `/etc/aarohi/aarohi.env` | `sudo systemctl restart aarohi` |
| Install a new version | `sudo sh deploy/update.sh <new zip>` (from any folder with the new zip unpacked, or give the zip) |
| Go back to the previous version by hand | `ls /opt/aarohi/releases`, then `sudo ln -sfn /opt/aarohi/releases/<older> /opt/aarohi/current && sudo systemctl restart aarohi` |
| Another admin | `sudo sh /opt/aarohi/current/deploy/run.sh create-admin <e-mail>` (asks for a temporary password; or Admin → Team) |
| Is everything ready / still right? | `sudo sh /opt/aarohi/current/deploy/run.sh launch-check` |
| Backup now | `sudo sh /opt/aarohi/current/deploy/run.sh backup` |
| Server security updates | `sudo apt update && sudo apt upgrade -y` monthly (or enable `unattended-upgrades`) |

`update.sh` keeps the last 5 versions. If a new version does not answer within 30 seconds it **switches back to the
previous one by itself**, prints the log lines and leaves the failed version for inspection. Database changes in
new versions only ever add columns, so going back is safe.

## 8. Backups

- Every night at 02:17 `deploy/backup.sh` makes a checked copy of the database in `/var/backups/aarohi/db`
  (one file per run, kept 14 days; change with `BACKUP_KEEP_DAYS`) and mirrors the photos and private pictures to
  `/var/backups/aarohi/files`. Every update also backs up the database first. Result: `journalctl -t aarohi-backup`.
- **The team is told** (to `NOTIFY_EMAIL`, once e-mail works): every morning at 06:47 only if the newest copy is missing,
  more than 26 hours old or damaged ("Aarohi backups: PROBLEM"), and every Monday at 08:43 a short "Aarohi backups: OK"
  report, so silence never hides a broken mailer. Send one now: `sudo sh /opt/aarohi/current/deploy/run.sh backup-report`.
  (`update.sh` installs the timetable in /etc/cron.d/aarohi whenever it changes.)
- **Also copy `/var/backups/aarohi` off the VPS** (a backup on the same disk does not survive losing the VPS):
  e.g. the provider's weekly snapshot feature, or `rclone` to Google Drive / S3, or `scp` to another computer.
  Keep these copies private: they contain customers' names, e-mails, phone numbers and pictures.
- **Restore** (e.g. to undo a mistake or move to a new VPS):
  ```bash
  sudo systemctl stop aarohi
  sudo cp /var/backups/aarohi/db/aarohi-<date>.db /var/lib/aarohi/aarohi.db
  sudo rm -f /var/lib/aarohi/aarohi.db-wal /var/lib/aarohi/aarohi.db-shm
  sudo cp -a /var/backups/aarohi/files/uploads/. /var/lib/aarohi/uploads/      # photos, if lost too
  sudo cp -a /var/backups/aarohi/files/private/. /var/lib/aarohi/private/
  sudo chown -R aarohi:aarohi /var/lib/aarohi
  sudo systemctl start aarohi
  ```

## 9. E-mail and SMS

- **E-mail:** DSF's mail provider (Google Workspace, Zoho, GoDaddy mail) or a sending service (Brevo, Amazon SES,
  Postmark). Put its details in `/etc/aarohi/aarohi.env` (`MAIL_TRANSPORT=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
  `SMTP_PASS`) and restart. Add **SPF, DKIM and DMARC** records for dsfindia.org, or mails go to spam.
  Many VPS providers block outgoing port 25; use port 587.
- **SMS codes:** choose a provider (e.g. MSG91, Twilio), register a DLT sender ID and template (required in India,
  takes some days), and add it in `server/src/lib/sms.js`.

## 10. Visitor statistics (Google Analytics 4) — optional

Nothing is sent to Google unless `GA_MEASUREMENT_ID` is set **and** the visitor presses "Accept" in the banner.

1. analytics.google.com → Admin → **Create property** "Aarohi" (time zone India, currency Indian Rupee) →
   **Data stream** → Web → the Aarohi address. Copy the **Measurement ID** (`G-…`). If DSF already has a GA4
   property for dsfindia.org, a separate property for Aarohi keeps the two apart; either works.
2. In the data stream's **Enhanced measurement**, switch **off** "Page changes based on browser history events" and
   "Form interactions" (the site sends its own page views and form events; leaving them on counts things twice).
3. Admin → **Data collection**: leave **Google signals** off. Admin → **Data retention**: choose 2 or 14 months and write
   the same in `client/src/content/site.js` (`ORG.analyticsRetention`); it takes effect with the next update.
4. Admin → **Events** (after the first visits): mark `enquiry_submit`, `custom_order_submit` and
   `corporate_form_submit` as **key events**. `whatsapp_click` has a `link_location` (floating_button, footer,
   product_page, enquiry, page, corporate_thank_you, custom_order_thank_you); add it as a custom dimension to see it in reports.
5. Put `GA_MEASUREMENT_ID=G-…` in `/etc/aarohi/aarohi.env` and `sudo systemctl restart aarohi`. No rebuild needed.
6. Check: open the site in a private window → the banner appears → Accept → GA → Reports → **Realtime** shows you.
   The privacy policy then has the "Cookies and analytics" section; DSF should approve the wording.

## 11. Instagram feed on the home page — optional

| Settings in `/etc/aarohi/aarohi.env` | What the home page shows |
|---|---|
| both empty | nothing |
| `INSTAGRAM_HANDLE=aarohi.dsf` (the username, without @) | a "Follow us on Instagram" line + footer and Contact links |
| handle **and** `INSTAGRAM_ACCESS_TOKEN=…` | the latest 8 posts (square pictures linking to Instagram) + a Follow button |

How it works: the server fetches the posts in the background at start and every 6 hours (`INSTAGRAM_REFRESH_HOURS`),
copies each picture once at 480 px to `/var/lib/aarohi/uploads/instagram/` and serves it itself. Visitors never
connect to Instagram until they click, and the section loads only when they scroll near it, so it cannot slow the
page. If Instagram is down or the token stops working, the last posts stay; if there were none yet, the Follow line
shows. Problems appear in the log: `sudo journalctl -u aarohi | grep instagram`.

**Getting the token** (Meta changes these screens now and then; the names to look for are
"Instagram API with Instagram Login" and "Generate access token"):
1. The Aarohi Instagram account must be a **professional** account (Business or Creator): Instagram app → Settings →
   Account type and tools → Switch to professional account. A Facebook Page is not needed.
2. developers.facebook.com → log in → **My Apps → Create app** → choose the Instagram use case ("Manage messaging &
   content on Instagram"; app type Business if asked). Any name, e.g. "Aarohi website".
3. In the app: **Instagram → API setup with Instagram login → Generate access tokens → Add account** → log in as the
   Aarohi Instagram account and allow it. Copy the token shown (a long-lived token, valid 60 days). The app can stay
   in development mode: it only reads the account that added itself.
4. Put `INSTAGRAM_HANDLE` and `INSTAGRAM_ACCESS_TOKEN` in `/etc/aarohi/aarohi.env`, `sudo systemctl restart aarohi`.
   A few seconds later the log says `[instagram] feed updated: 8 posts`.

The app renews the token every week by itself (kept in `/var/lib/aarohi/instagram-token.json`), so it keeps working
as long as the site runs. If the site was off for more than 60 days, or the account's password changed, generate a
new token (step 3) and paste it in again.

## Appendix — hosting other than a VPS

**GoDaddy Web Hosting with "Node.js Apps" (DSF's plan, 26 Nov 2026): follow docs/GODADDY.md** (aarohi.dsfindia.org,
zip from `sh deploy/godaddy/make-package.sh`).

The VPS route above is the supported one. If DSF prefers not to run a VPS:

- **cPanel "Setup Node.js App"** (some GoDaddy plans): Application root `aarohi-app/server` (outside `public_html`),
  Application URL `dsfindia.org/aarohi`, startup file `src/index.js`, Node 20, the settings from
  `deploy/aarohi.env.example` (with data folders under your home folder, outside `public_html`). Build the website on
  your computer first (`cd client && npm ci && npm run build`) and upload `client/dist` too. Run NPM Install, then
  `npm run seed` and `npm run create-admin` in the cPanel terminal, then Restart. If `/aarohi/api/health` shows
  "Not found" from Aarohi, the host removes `/aarohi` before passing requests on: set `BASE_PATH=` (empty; keep the
  website built for /aarohi) and restart. Back up the data folder yourself.
- **Hosting without Node.js** (GoDaddy Managed WordPress, WordPress.com): run Aarohi on a VPS as above with address B,
  or put Cloudflare in front of dsfindia.org and forward `www.dsfindia.org/aarohi*` to the VPS with a Worker
  (then use address A's settings on the VPS and `TRUST_PROXY=2`).

## What was tested (5 Nov 2026)

On Ubuntu 24.04 with nginx 1.24 and Node 22: `install.sh`; first `update.sh` (build for /aarohi, health check, seed and
create-admin with `run.sh`); a stand-in WordPress server block with HTTPS and the usual WordPress rules plus the address
A blocks (`nginx -t`; WordPress keeps `/` and `/aarohi-other`; Aarohi pages, API, photos and gzip-compressed,
year-cached website files come from the app; browser login with secure cookies limited to /aarohi); a second
`update.sh` (database backed up first); a deliberately broken version (switched back automatically, exit code 1,
site kept answering); address B (rebuilt for `/`, nginx subdomain file, browser login); `backup.sh` as the aarohi user.
`systemd-analyze verify` passes for `aarohi.service`. Instagram feed: tested against a stand-in Instagram server, not
the real Instagram API (that needs DSF's account and token). Not tested here: certbot (needs the real domain), the systemd
sandbox settings at run time (the test machine has no systemd; run `sudo systemctl status aarohi` after the first
start), and real SMTP.
