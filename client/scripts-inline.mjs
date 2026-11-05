// Turns dist-demo into ONE self-contained HTML file (scripts, styles, fonts, images inlined) for publishing.
import fs from 'node:fs'; import path from 'node:path';
const dist = 'dist-demo', out = process.env.OUT || 'dist-demo/aarohi-preview.html';
let html = fs.readFileSync(path.join(dist, 'demo.html'), 'utf8');
const mime = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.pdf': 'application/pdf' };
const uri = (file) => `data:${mime[path.extname(file)]};base64,${fs.readFileSync(file).toString('base64')}`;
const assetDir = path.join(dist, 'assets');
const files = fs.readdirSync(assetDir);
const fixRefs = (text) => text
  .replace(/\/assets\/([\w.-]+\.woff2?)/g, (_, f) => uri(path.join(assetDir, f)))
  .replace(/\.\/([\w.-]+\.woff2?)/g, (m, f) => (files.includes(f) ? uri(path.join(assetDir, f)) : m))
  .replace(/\/catalogue\/(Aarohi-Catalogue-2026\.pdf)/g, (_, f) => (process.env.CATALOGUE_PDF_URL === 'inline' ? uri(path.join('public/catalogue', f)) : process.env.CATALOGUE_PDF_URL || '__ORIGINAL_PDF_URL__'))
  // the 9 MB catalogue PDF is too big to embed in the preview page; it is uploaded to the preview's file store instead
  .replace(/\/img\/((?:catalogue\/|original\/|site\/)?[\w.-]+\.(?:webp|png|jpg))/g, (_, f) => uri(path.join('public/img', f)))
  .replace(/\/uploads\/(p\d\d\.webp)/g, (_, f) => uri(path.join('../server/seed/photos', f)));
html = html.replace(/<link rel="stylesheet"[^>]*href="\/assets\/([^"]+)"[^>]*>/, (_, f) => `<style>${fixRefs(fs.readFileSync(path.join(assetDir, f), 'utf8'))}</style>`);
html = html.replace(/<script type="module" crossorigin src="\/assets\/([^"]+)"><\/script>/, (_, f) =>
  `<script type="module">${fixRefs(fs.readFileSync(path.join(assetDir, f), 'utf8')).replace(/<\/script/gi, '<\\/script')}</script>`);
html = html.replace('<link rel="icon"', '<link rel="icon"');
fs.writeFileSync(out, html);
console.log(out, (fs.statSync(out).size / 1048576).toFixed(2) + ' MB', 'left /assets refs:', (html.match(/\/assets\//g) || []).length, '/img refs:', (html.match(/["'(]\/img\//g) || []).length);
