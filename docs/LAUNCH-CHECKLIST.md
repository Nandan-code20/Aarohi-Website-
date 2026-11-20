# Launch checklist — Aarohi website

Work from top to bottom. Steps marked **DSF** need someone at Dream School Foundation; the rest is for whoever sets
up the server (docs/DEPLOYMENT.md has the commands in detail).

## 1. Start early (approvals take time)
- [ ] **DSF** — Choose an SMS provider (for example MSG91) and register the sender name and the code message under the
      DLT rules. Allow 1–2 weeks. Message text to register: `{#var#} is your Aarohi verification code. It expires in 10 minutes. Do not share it.` (the code goes where {#var#} is)
      Until this is done, people can still send enquiries without an account; only creating an account needs SMS.
- [ ] **DSF** — An e-mail account the website can send from (for example `aarohi@dsfindia.org` on Google Workspace or
      Zoho): SMTP server, user name and an app password.
- [ ] **DSF** — Decide the address: `www.dsfindia.org/aarohi` (recommended) or `aarohi.dsfindia.org`.

## 2. Wording and pictures (DSF)
- [ ] Go through **docs/CONFIRM-CONTENT.md** (claims to confirm, answers to write, prices, photos).
- [ ] Read the privacy policy and terms on the preview and approve them (or send changes).

## 3. Server
- [ ] Rent a small VPS (1 GB memory is enough), point the address at it, follow docs/DEPLOYMENT.md steps 1–6.
- [ ] Fill in `/etc/aarohi/aarohi.env`: `NODE_ENV=production`, `APP_URL`, `HOST=127.0.0.1`, `TRUST_PROXY=1`,
      `MAIL_TRANSPORT=smtp` + `SMTP_*`, `SMS_PROVIDER` + its keys, `NOTIFY_EMAIL`, `CONTACT_WHATSAPP`, `CONTACT_EMAIL`.
- [ ] **Fresh database.** Use the database the first install creates, then:
      `sudo sh /opt/aarohi/current/deploy/run.sh seed` and
      `sudo sh /opt/aarohi/current/deploy/run.sh create-admin <real DSF e-mail>` (it asks for a temporary password).
      Never copy `server/data` from a test computer: it holds test accounts, test enquiries and the test login
      `admin123@gmail.com`, which must never exist on the live site.
- [ ] Log in as that admin, choose your own password, add the other team members under Admin → Team.

## 4. Check
- [ ] `sudo sh /opt/aarohi/current/deploy/run.sh launch-check` — repeat until it says **Nothing to fix**.
      Items marked LOOK are worth a glance (for example products still without a photo).
- [ ] `sudo sh /opt/aarohi/current/deploy/run.sh backup` once by hand, then
      `sudo sh /opt/aarohi/current/deploy/run.sh backup-report`: the team should receive "Aarohi backups: OK".
- [ ] Arrange a copy of `/var/backups/aarohi` off the server (provider snapshots, or rclone to Google Drive).

## 5. Try it on a real phone (10 minutes)
Use an ordinary, not-new Android phone on mobile data (not Wi-Fi), in Chrome. Tick each one that is fine; note
anything that is not, with the phone's model.
- [ ] The home page shows the first picture within about 3 seconds.
- [ ] Scroll the home page quickly from top to bottom and back: no stutter, no blank or half-faded blocks, the top bar
      stays put.
- [ ] Search "laptop" and "diya": sensible results. Tap the filters (Category, Budget, Fabric, Colour).
- [ ] Open a product, change size/design, swipe or tap through the photos, pinch to zoom.
- [ ] Add 2 pieces to the enquiry list; open the list from the bag icon; change a quantity.
- [ ] Send the enquiry on WhatsApp **without an account** (your name and number): WhatsApp opens with the full message.
      Send it to Aarohi's number; check it arrives and that Admin → Enquiries shows it.
- [ ] Same with "Send enquiry by email" (with your e-mail address): a copy should arrive in your inbox.
- [ ] Custom orders page: send an idea with a photo from the phone's gallery.
- [ ] Turn the phone sideways on the enquiry list and a product page: nothing is cut off.
- [ ] The green WhatsApp button does not hide anything important.
- [ ] Admin on the phone: open Enquiries, use "Reply on WhatsApp", add a note, save.
- [ ] Afterwards: set your test enquiries to Cancelled (or note their references) so they are not counted as real.

## 6. Go live
- [ ] Add the Aarohi link to the DSF website menu and Instagram bio.
- [ ] First week: answer every enquiry from Admin → Enquiries → "Waiting for a reply"; check the Monday backup e-mail.
