// All settings come from environment variables (or a .env file next to package.json).
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const env = (k, d) => (process.env[k] === undefined || process.env[k] === '' ? d : process.env[k]);
const bool = (k, d) => String(env(k, d)).toLowerCase() === 'true';
const root = path.join(__dirname, '..');

const config = {
  nodeEnv: env('NODE_ENV', 'development'),
  port: Number(env('PORT', 3000)),
  // Address to listen on. On a VPS behind nginx use 127.0.0.1 so the app is reachable only through nginx.
  host: env('HOST', undefined),
  // Public address of the site, used in e-mail links. Set to https://your-domain in production.
  // Public address of the site INCLUDING its path, used in e-mail links and link previews.
  // Production: https://www.dsfindia.org/aarohi
  appUrl: env('APP_URL', 'http://localhost:3000/aarohi').replace(/\/$/, ''),
  // The path the site lives under on the domain (WordPress keeps everything else). '' = the whole domain.
  basePath: (() => {   // BASE_PATH= (empty) or / means the whole domain
    const raw = process.env.BASE_PATH === undefined ? '/aarohi' : process.env.BASE_PATH;
    const b = raw.trim().replace(/\/+$/, ''); return b && !b.startsWith('/') ? '/' + b : b;
  })(),
  dbFile: path.resolve(root, env('DB_FILE', './data/aarohi.db')),
  uploadsDir: path.resolve(root, env('UPLOADS_DIR', './data/uploads')),
  // Files customers send (custom-order reference images). NOT served publicly; only admins can open them.
  privateDir: path.resolve(root, env('PRIVATE_UPLOADS_DIR', './data/private')),
  // Behind a reverse proxy (nginx, Render, Railway) set TRUST_PROXY=1 so rate limits see real IPs.
  trustProxy: env('TRUST_PROXY', '0'),
  sessionDays: Number(env('SESSION_DAYS', 14)),
  cookieSecure: bool('COOKIE_SECURE', env('NODE_ENV', 'development') === 'production' ? 'true' : 'false'),
  // Multiplies every rate limit; only for automated test runs (e.g. RATE_LIMIT_SCALE=20).
  rateLimitScale: Number(env('RATE_LIMIT_SCALE', 1)),
  lowStockThreshold: Number(env('LOW_STOCK_THRESHOLD', 3)),
  // true = prices on the public website; false = "On enquiry". Prices always stay in the database, admin and spreadsheets.
  showPrices: bool('SHOW_PRICES', 'false'),
  // What a customer must confirm before sending an enquiry: 'mobile' (default: the SMS code only),
  // 'email+mobile', or 'none'.
  enquiryVerification: env('ENQUIRY_VERIFICATION', 'mobile'),
  // Admin → Enquiries: an enquiry still "New" after this many days is shown as waiting for a reply.
  enquiryFollowUpDays: Math.max(1, Number(env('ENQUIRY_FOLLOW_UP_DAYS', 2)) || 2),
  // Who is told about new enquiries and bulk/corporate requests (e-mail). Defaults to the contact e-mail.
  notifyEmail: env('NOTIFY_EMAIL', env('CONTACT_EMAIL', 'aarohi@dsfindia.org')),
  // E-mail: MAIL_TRANSPORT=console prints mails to the server log; =smtp sends via SMTP_*.
  mail: {
    transport: env('MAIL_TRANSPORT', 'console'),
    from: env('MAIL_FROM', 'Aarohi <aarohi@dsfindia.org>'),
    host: env('SMTP_HOST', ''),
    port: Number(env('SMTP_PORT', 587)),
    secure: bool('SMTP_SECURE', 'false'),
    user: env('SMTP_USER', ''),
    pass: env('SMTP_PASS', ''),
  },
  // SMS: SMS_PROVIDER=console prints OTPs to the server log. Add a real provider in src/lib/sms.js.
  sms: { provider: env('SMS_PROVIDER', 'console') },
  // Google Analytics 4 measurement ID (G-XXXXXXXXXX). Empty = no analytics at all. When set, the website asks
  // each visitor first and loads Google's script only after they accept (see client/src/lib/analytics.js).
  analyticsId: (() => { const v = String(env('GA_MEASUREMENT_ID', '')).trim().toUpperCase();
    if (v && !/^G-[A-Z0-9]{4,20}$/.test(v)) { console.warn(`[config] GA_MEASUREMENT_ID "${v}" is not a GA4 ID (G-XXXXXXXXXX); analytics stays off.`); return null; }
    return v || null; })(),
  // Instagram feed on the home page (server/src/lib/instagram.js). Handle alone = a "Follow us" link;
  // handle + token = the latest posts. Both empty = nothing shown.
  instagram: {
    handle: (() => { const h = String(env('INSTAGRAM_HANDLE', '')).trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, '');
      if (h && !/^[A-Za-z0-9._]{1,30}$/.test(h)) { console.warn(`[config] INSTAGRAM_HANDLE "${h}" is not an Instagram username; ignored.`); return null; }
      return h || null; })(),
    token: env('INSTAGRAM_ACCESS_TOKEN', '') || null,
    apiBase: env('INSTAGRAM_API_BASE', 'https://graph.instagram.com').replace(/\/$/, ''),   // changed only by tests
    refreshHours: Math.max(1, Number(env('INSTAGRAM_REFRESH_HOURS', 6))),
    timeoutMs: Number(env('INSTAGRAM_TIMEOUT_MS', 10000)),
  },
  // First start without a command line (src/lib/first-run.js): fill an empty shop, create the first admin.
  firstRun: {
    autoSeed: bool('AUTO_SEED', 'false'),
    admin: { email: env('INITIAL_ADMIN_EMAIL', ''), password: env('INITIAL_ADMIN_PASSWORD', '') },
  },
  contact: { whatsapp: env('CONTACT_WHATSAPP', '917204783332'), email: env('CONTACT_EMAIL', 'aarohi@dsfindia.org') },
};

if (config.nodeEnv === 'production') {
  if (config.mail.transport === 'console') console.warn('[config] WARNING: MAIL_TRANSPORT=console in production — e-mails are only logged.');
  if (config.sms.provider === 'console') console.warn('[config] WARNING: SMS_PROVIDER=console in production — OTPs are only logged.');
  if (!config.cookieSecure) console.warn('[config] WARNING: COOKIE_SECURE is false in production.');
}

module.exports = config;
