const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const compression = require('compression');
const config = require('./config');
const db = require('./db');
const cat = require('./lib/catalogue');
const { loadUser, csrf, requireAdmin } = require('./middleware/auth');

// Rate limits per IP. `scale` lets tests loosen them.
function makeLimits(scale = 1) {
  const mk = (windowMin, max) => rateLimit({ windowMs: windowMin * 60000, limit: Math.max(1, Math.round(max * scale)),
    standardHeaders: 'draft-7', legacyHeaders: false,
    message: { error: 'RATE_LIMIT', message: 'Too many attempts. Please wait a few minutes and try again.' } });
  return { api: mk(15, 900), login: mk(15, 30), register: mk(60, 30), mailer: mk(60, 10), otp: mk(10, 5), enquiry: mk(60, 30) };
}

// Hosts Google Analytics 4 needs (https://developers.google.com/tag-platform/security/guides/csp).
const GA = config.analyticsId ? {
  script: ['https://www.googletagmanager.com'],
  connect: ['https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://*.googletagmanager.com'],
  img: ['https://*.google-analytics.com', 'https://*.googletagmanager.com'],
} : { script: [], connect: [], img: [] };

function createApp({ limitScale = 1 } = {}) {
  db.open();
  const app = express();
  app.set('trust proxy', /^\d+$/.test(config.trustProxy) ? Number(config.trustProxy) : config.trustProxy);
  app.disable('x-powered-by');
  // gzip every response (pages, scripts, styles, JSON): the website's script goes from ~500 KB to ~160 KB.
  // On a VPS nginx also compresses; it leaves already-compressed responses alone.
  app.use(compression());
  app.use(helmet({ contentSecurityPolicy: { useDefaults: true, directives: {
    'img-src': ["'self'", 'data:', 'blob:', ...GA.img],
    // Google Analytics only when GA_MEASUREMENT_ID is set (and the script is loaded only after the visitor accepts)
    'script-src': ["'self'", ...GA.script],
    'connect-src': ["'self'", ...GA.connect],
    // the contact map (home page) is a Google Maps frame that loads only after the visitor presses "Show map"
    'frame-src': ["'self'", 'https://www.google.com'],
    // only force https once the site is served over https (otherwise local http testing breaks)
    'upgrade-insecure-requests': config.cookieSecure ? [] : null,
  } } }));
  // photo uploads (admin) carry an image as base64, so they get a larger body limit than everything else
  const smallJson = express.json({ limit: '200kb' }), photoJson = express.json({ limit: '15mb' });
  const customJson = express.json({ limit: '8mb' });   // custom-order form with a reference image (max 5 MB, sent as base64)
  // Everything lives under BASE_PATH (/aarohi on dsfindia.org); the rest of the domain belongs to WordPress.
  const site = express.Router();
  // big bodies only where needed: product photos (cover, variant, single-piece) and the two Excel uploads
  site.use((req, res, next) => (/^\/api\/admin\/((variants|products)\/[\w-]+\/(photo|single-photo)|import\/products|sales\/import)$/.test(req.path) ? photoJson
    : req.path === '/api/custom-orders' ? customJson : smallJson)(req, res, next));
  site.use(cookieParser());
  const limits = makeLimits(limitScale);

  // Health check for nginx / uptime monitors / the update script: also proves the database answers.
  site.get('/api/health', (req, res) => {
    res.set('Cache-Control', 'no-store');
    try { db.get().prepare('SELECT 1').get(); res.json({ ok: true }); }
    catch (e) { console.error('health check: database error', e.message); res.status(503).json({ ok: false, error: 'DATABASE' }); }
  });
  site.use('/api', limits.api, loadUser, csrf);
  site.use('/api/auth', require('./routes/auth')(limits));

  // public catalogue (only published products with published variants; no stock numbers)
  site.get('/api/products', (req, res) => res.json({ products: cat.listPublic() }));
  site.get('/api/products/:slug', (req, res) => {
    const p = cat.getPublic(req.params.slug);
    if (!p) return res.status(404).json({ error: 'NOT_FOUND', message: 'Product not found.' });
    res.json({ product: p });
  });
  site.get('/api/config', (req, res) => res.json({ contact: config.contact, showPrices: config.showPrices, analyticsId: config.analyticsId, instagram: config.instagram.handle }));

  // Instagram feed: answered from the saved copy, never waits for Instagram (lib/instagram.js)
  site.get('/api/instagram', (req, res) => { res.set('Cache-Control', 'public, max-age=600'); res.json(require('./lib/instagram').publicFeed()); });
  site.use('/api', require('./routes/customer')(limits));
  site.use('/api', require('./routes/bulk')(limits));
  site.use('/api', require('./routes/custom')(limits));
  site.use('/api', require('./routes/feedback')(limits));
  site.use('/api/admin', requireAdmin, require('./routes/admin')(), require('./routes/customer').adminEnquiries(), require('./routes/bulk').admin(), require('./routes/custom').admin(), require('./routes/feedback').admin(), require('./routes/team')(), require('./routes/sales')());

  site.get('/sitemap.xml', (req, res) => {
    const urls = ['', '/collection', '/about', '/how-ordering-works', '/corporate-orders', '/custom-orders', '/feedback', '/contact', ...cat.listPublic().map((p) => `/product/${p.slug}`)];
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`
      + urls.map((u) => `  <url><loc>${config.appUrl}${u}</loc></url>`).join('\n') + '\n</urlset>\n');
  });
  site.use('/api', (req, res) => res.status(404).json({ error: 'NOT_FOUND', message: 'Unknown API route.' }));

  // uploaded photos and (from phase d) the built React front end
  fs.mkdirSync(config.uploadsDir, { recursive: true });
  site.use('/uploads', express.static(config.uploadsDir, { maxAge: '7d', fallthrough: false }));
  const client = path.join(__dirname, '..', '..', 'client', 'dist');
  if (fs.existsSync(client)) {
    // Vite puts a content hash in every file name under assets/, so those can be cached for a year; other files 1 hour.
    site.use(express.static(client, { maxAge: '1h', index: false, setHeaders: (res, file) => {
      if (/[\\/]assets[\\/][^\\/]+-[\w-]{8}\.\w+$/.test(file)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } }));
    // index.html is re-read when a new website build replaces it, so updating the site needs no server restart
    const shellFile = path.join(client, 'index.html');
    let shellCache = { mtime: 0, html: '' };
    const getShell = () => {
      const m = fs.statSync(shellFile).mtimeMs;
      if (m !== shellCache.mtime) shellCache = { mtime: m, html: fs.readFileSync(shellFile, 'utf8') };
      return shellCache.html;
    };
    const esc = (t) => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    // The products and site settings travel inside the page, so the website can show the collection and the
    // slideshow without waiting for a second request (and the first slideshow photo can be preloaded).
    const initialData = () => JSON.stringify({ products: cat.listPublic(),
      config: { contact: config.contact, showPrices: config.showPrices, analyticsId: config.analyticsId, instagram: config.instagram.handle } })
      .replace(/</g, '\\u003c');
    const firstSlidePreload = () => {
      const p = cat.listPublic().filter((x) => x.featured > 0 && x.photo).sort((a, b) => a.featured - b.featured)[0];
      if (!p) return '';
      return `<link rel="preload" as="image" fetchpriority="high" href="${esc(p.photo)}"`
        + (p.photo_srcset ? ` imagesrcset="${esc(p.photo_srcset)}" imagesizes="(max-width: 860px) 100vw, 62vw"` : '') + ' />';
    };
    const page = (title, description, image, url, jsonld, extraHead = '') => getShell()
      .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
      .replace(/<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${esc(description)}" />`)
      .replace('</head>', `<meta property="og:type" content="website" /><meta property="og:site_name" content="Aarohi" />`
        + `<meta property="og:title" content="${esc(title)}" /><meta property="og:description" content="${esc(description)}" />`
        + `<meta property="og:url" content="${esc(url)}" /><meta property="og:image" content="${esc(image)}" />`
        + `<meta name="twitter:card" content="summary_large_image" /><link rel="canonical" href="${esc(url)}" />`
        + (jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>` : '')
        + `<script id="aarohi-data" type="application/json">${initialData()}</script>` + extraHead + '</head>');
    const abs = (u) => new URL(u, config.appUrl).href;
    site.get('/product/:slug', (req, res) => {
      const p = cat.getPublic(req.params.slug);
      if (!p) return res.status(404).type('html').send(page('Not found — Aarohi', 'This piece is not available.', abs('/img/hero-slings.webp'), abs(req.originalUrl.split('?')[0])));
      const desc = `${p.short_description || p.variants[0].short_description || p.name} Handmade by women artisans of Dream School Foundation. Enquire on WhatsApp.`;
      const fb = db.get().prepare(`SELECT COUNT(*) n, AVG(rating) avg FROM feedback WHERE status='approved' AND product_slug=?`).get(p.slug);
      const ld = { '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: desc, image: abs(p.photo || '/img/hero-slings.webp'),
        brand: { '@type': 'Brand', name: 'Aarohi' }, category: p.category, url: abs(req.originalUrl.split('?')[0]),
        offers: { '@type': 'AggregateOffer', priceCurrency: 'INR', lowPrice: p.price_from, highPrice: p.price_to, offerCount: p.variants.length,
          availability: p.variants.some((v) => v.stock_status === 'Available') ? 'https://schema.org/InStock' : 'https://schema.org/PreOrder',
          seller: { '@type': 'Organization', name: 'Dream School Foundation' } },
        ...(fb.n ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: Math.round(fb.avg * 10) / 10, reviewCount: fb.n } } : {}) };
      res.type('html').send(page(`${p.name} — Aarohi`, desc, abs(p.photo || '/img/hero-slings.webp'), abs(req.originalUrl.split('?')[0]), ld));
    });
    // a missing file (old build's script, mistyped image) is a plain 404, never the web page
    site.get(/\.[a-z0-9]{2,5}$/i, (req, res) => res.status(404).type('text').send('Not found'));
    site.get('*', (req, res) => res.type('html').send(page('Aarohi — handmade by women in Bangalore',
      'Bags, laptop sleeves, pouches and festive décor handmade by women artisans of Dream School Foundation, Bangalore. Enquire on WhatsApp or e-mail.',
      abs('/img/hero-slings.webp'), abs(req.originalUrl.split('?')[0]),
      { '@context': 'https://schema.org', '@type': 'NGO', name: 'Dream School Foundation', url: 'https://www.dsfindia.org/', email: config.contact.email,
        address: { '@type': 'PostalAddress', streetAddress: 'A1/1, Dattaprasad Apts., 10th Main, Malleswaram', addressLocality: 'Bengaluru', postalCode: '560003', addressCountry: 'IN' } },
      req.path === '/' ? firstSlidePreload() : '')));   // home: start loading the first slideshow photo at once
  } else {
    site.get('/', (req, res) => res.type('text').send('Aarohi API is running. Build the website in client/ (npm run build).'));
  }

  app.use(config.basePath || '/', site);
  // running on its own (e.g. on your computer): the domain root points to the site
  if (config.basePath) app.get('/', (req, res) => res.redirect(302, config.basePath));

  // errors: log details on the server, show a plain message to the visitor
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err.status || err.statusCode;
    if (status && status >= 400 && status < 500 && !req.path.startsWith((config.basePath || '') + '/api/')) {
      return res.status(status === 403 ? 404 : status).type('text').send('Not found');   // e.g. /uploads/ or ../ tricks
    }
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'TOO_LARGE', message: req.path.endsWith('/custom-orders')
      ? 'The reference picture is too large. It can be up to 5 MB.' : 'That file is too large. Photos can be up to 10 MB.' });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'BAD_JSON', message: 'Invalid request body.' });
    console.error(err);
    res.status(500).json({ error: 'SERVER_ERROR', message: 'Something went wrong. Please try again.' });
  });
  return app;
}
module.exports = { createApp };
