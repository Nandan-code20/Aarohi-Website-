// Turns dist-demo into ONE HTML file for publishing (scripts and styles inlined).
// Default: fonts and images inlined too (one self-contained file, ~12 MB).
// SPLIT=1 (used since 17 Nov 2026): fonts and images are written as separate files next to the page and referenced
// by relative paths, so the page itself is under 1 MB and pictures load only when needed. The list of files to
// publish with the page is written to <out dir>/files.json.
import fs from 'node:fs'; import path from 'node:path';
const dist = 'dist-demo', out = process.env.OUT || 'dist-demo/aarohi-preview.html';
let html = fs.readFileSync(path.join(dist, 'demo.html'), 'utf8');
const mime = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.pdf': 'application/pdf' };
const SPLIT = process.env.SPLIT === '1', outDir = path.dirname(out), copies = new Map();   // published path → source file
const inline = (file) => `data:${mime[path.extname(file)]};base64,${fs.readFileSync(file).toString('base64')}`;
const uri = (file, publishedPath) => { if (!SPLIT) return inline(file); copies.set(publishedPath, file); return publishedPath; };
const assetDir = path.join(dist, 'assets');
const files = fs.readdirSync(assetDir);
const fixRefs = (text) => text
  .replace(/\/assets\/([\w.-]+\.woff2?)/g, (_, f) => uri(path.join(assetDir, f), 'assets/' + f))
  .replace(/\.\/([\w.-]+\.woff2?)/g, (m, f) => (files.includes(f) ? uri(path.join(assetDir, f), 'assets/' + f) : m))
  .replace(/\/catalogue\/(Aarohi-Catalogue-2026\.pdf)/g, (_, f) => (process.env.CATALOGUE_PDF_URL === 'inline' ? uri(path.join('public/catalogue', f)) : process.env.CATALOGUE_PDF_URL || '__ORIGINAL_PDF_URL__'))
  // the 9 MB catalogue PDF is too big to embed in the preview page; it is uploaded to the preview's file store instead
  .replace(/\/img\/((?:catalogue\/|original\/|site\/)?[\w.-]+\.(?:webp|png|jpg))/g, (_, f) => uri(path.join('public/img', f), 'img/' + f))
  .replace(/\/uploads\/(p\d\d\.webp)/g, (_, f) => uri(path.join('../server/seed/photos', f), 'uploads/' + f));
html = html.replace(/<link rel="stylesheet"[^>]*href="\/assets\/([^"]+)"[^>]*>/, (_, f) => `<style>${fixRefs(fs.readFileSync(path.join(assetDir, f), 'utf8'))}</style>`);
html = html.replace(/<script type="module" crossorigin src="\/assets\/([^"]+)"><\/script>/, (_, f) =>
  `<script type="module">${fixRefs(fs.readFileSync(path.join(assetDir, f), 'utf8')).replace(/<\/script/gi, '<\\/script')}</script>`);
html = html.replace('<link rel="icon"', '<link rel="icon"');
fs.writeFileSync(out, html);
if (SPLIT) {   // copy the referenced fonts and pictures next to the page, and list them for publishing
  for (const [pub, src] of copies) { fs.mkdirSync(path.join(outDir, path.dirname(pub)), { recursive: true }); fs.copyFileSync(src, path.join(outDir, pub)); }
  fs.writeFileSync(path.join(outDir, 'files.json'), JSON.stringify(Object.fromEntries([...copies.keys()].map((k) => [k, path.join(outDir, k)])), null, 1));
  const bytes = [...copies.values()].reduce((t, f) => t + fs.statSync(f).size, 0);
  console.log(`SPLIT: ${copies.size} files (${(bytes / 1048576).toFixed(2)} MB) next to the page in ${outDir}; list in files.json`);
}
console.log(out, (fs.statSync(out).size / 1048576).toFixed(2) + ' MB', 'left /assets refs:', (html.match(/\/assets\//g) || []).length, '/img refs:', (html.match(/["'(]\/img\//g) || []).length);
