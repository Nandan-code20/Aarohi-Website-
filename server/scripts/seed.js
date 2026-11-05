// Fills an EMPTY database from the master spreadsheet + kept products.  Usage: npm run seed
// Refuses to run when products already exist (the database is the source of truth after the first seed).
const path = require('path');
const fs = require('fs');
const ExcelJS = require('exceljs');
const db = require('../src/db');
const audit = require('../src/lib/audit');
const cat = require('../src/lib/catalogue');
const { slugify } = require('../src/lib/text');
const M = require('../seed/catalogue_map');

const SHEET = path.join(__dirname, '..', 'seed', 'Aarohi_Rearranged_Master_Product_Data-v2.xlsx');
const COLS = ['Product ID (System)', 'SKU', 'Product Name (Website)', 'Product Details / Variant (Website)', 'Category (Website)',
  'Subcategory (Website)', 'Selling Price (Website)', 'Stock Status (Website)', 'Available Quantity (Internal)',
  'Short Description (Website)', 'URL Slug (Website)', 'Search Tags (Website)', 'Website Long Description'];

const fix = (s) => { if (s == null) return s; let t = String(s).trim(); for (const [re, to] of M.TEXT_FIXES) t = t.replace(re, to); return t; };

async function readSheet() {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(SHEET);
  const ws = wb.worksheets[0];
  const header = ws.getRow(1).values.slice(1).map((v) => String(v).trim());
  for (const c of COLS) if (!header.includes(c)) throw new Error(`Master sheet is missing column "${c}"`);
  const rows = [];
  ws.eachRow((row, i) => {
    if (i === 1) return;
    const o = {}; header.forEach((h, j) => { const v = row.getCell(j + 1).value; o[h] = v && v.result !== undefined ? v.result : v; });
    if (o['Product ID (System)']) rows.push(o);
  });
  return rows;
}

async function seed({ quiet = false } = {}) {
  const d = db.open();
  if (d.prepare(`SELECT COUNT(*) n FROM variants`).get().n > 0) throw new Error('Database already has products — seed only runs on an empty database.');
  const rows = await readSheet();
  const report = [];
  const now = db.now();

  d.transaction(() => {
    const ins = d.prepare(`INSERT OR IGNORE INTO sku_codes (kind,code,label) VALUES (?,?,?)`);
    for (const c of M.SKU_CODES) ins.run(...c);

    const insP = d.prepare(`INSERT INTO products (slug,name,category,subcategory,sku_prefix,short_description,option_axes,extra_choices,sort_order,status,updated_by)
      VALUES (?,?,?,?,?,?,?,?,?,'published','seed')`);
    M.PRODUCTS.forEach(([slug, name, catg, sub, prefix, axes, extra], i) => insP.run(slug, name, catg, sub, prefix, null, JSON.stringify(axes), JSON.stringify(extra), i * 10));
    const pid = (slug) => d.prepare(`SELECT id FROM products WHERE slug=?`).get(slug).id;

    const insV = d.prepare(`INSERT INTO variants (product_code,sku,product_id,name,details,options,price,quantity,short_description,url_slug,search_tags,long_description,sort_order,status,updated_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'published','seed')`);
    let max = 0;
    for (const r of rows) {
      const code = String(r['Product ID (System)']).trim();
      const map = M.ROWS[code];
      if (!map) throw new Error(`No grouping for ${code} — add it to seed/catalogue_map.js`);
      const [slug, name, details, options] = map;
      let price = Number(r['Selling Price (Website)']);
      if (M.PRICE_CORRECTIONS[code] !== undefined) { report.push(`${code}: price ₹${price} → ₹${M.PRICE_CORRECTIONS[code]} (owner: Zari totes ₹400)`); price = M.PRICE_CORRECTIONS[code]; }
      const origName = String(r['Product Name (Website)']).trim(), origDetails = String(r['Product Details / Variant (Website)']).trim();
      if (origName !== name) report.push(`${code}: name "${origName}" → "${name}"`);
      if (origDetails !== details) report.push(`${code}: details "${origDetails}" → "${details}"`);
      const text = {};
      for (const k of ['Short Description (Website)', 'URL Slug (Website)', 'Search Tags (Website)', 'Website Long Description']) {
        text[k] = fix(r[k]);
        if (text[k] !== (r[k] == null ? r[k] : String(r[k]).trim()) && k !== 'Website Long Description') report.push(`${code}: ${k} "${String(r[k]).trim()}" → "${text[k]}"`);
        else if (text[k] !== String(r[k]).trim()) report.push(`${code}: ${k} spelling corrected`);
      }
      insV.run(code, String(r.SKU).trim(), pid(slug), name, details, JSON.stringify(options), price, Number(r['Available Quantity (Internal)']) || 0,
        text['Short Description (Website)'], text['URL Slug (Website)'] || slugify(name + ' ' + details), text['Search Tags (Website)'], text['Website Long Description'],
        Number(code.slice(4)));
      max = Math.max(max, Number(code.slice(4)));
    }
    cat.bumpCounterTo(max);

    for (const k of M.KEPT) {
      const prod = d.prepare(`SELECT * FROM products WHERE slug=?`).get(k.slug);
      const n = cat.takeNextNumber();
      const sku = cat.buildSku({ prefix: prod.sku_prefix, design: k.design, number: n });
      insV.run(cat.formatCode(n), sku, prod.id, k.name, k.details, '{}', k.price, k.qty, k.short, cat.uniqueSlug('variants', 'url_slug', k.name), null, null, n);
      d.prepare(`UPDATE products SET short_description=? WHERE id=?`).run(k.short, prod.id);
      report.push(`${cat.formatCode(n)} / ${sku}: added kept product "${k.name}" ₹${k.price}, stock ${k.qty}`);
    }
    for (const [slug, text] of Object.entries(M.PRODUCT_COPY)) d.prepare(`UPDATE products SET short_description=? WHERE slug=?`).run(text, slug);

    M.FEATURED.forEach((slug, i) => d.prepare(`UPDATE products SET featured=? WHERE slug=?`).run(i + 1, slug));

    // photos: copy into the uploads folder and link them
    const config = require('../src/config');
    fs.mkdirSync(config.uploadsDir, { recursive: true });
    const put = (name) => { const f = `${name}.webp`; fs.copyFileSync(path.join(__dirname, '..', 'seed', 'photos', f), path.join(config.uploadsDir, f)); return f; };
    for (const [slug, n] of Object.entries(M.PHOTOS.products)) d.prepare(`UPDATE products SET photo=? WHERE slug=?`).run(put(n), slug);
    for (const [code, n] of Object.entries(M.PHOTOS.variants)) d.prepare(`UPDATE variants SET photo=? WHERE product_code=?`).run(put(n), code);

    audit.log(null, 'system', 'seed', 'seed', { rows: [null, rows.length], kept: [null, M.KEPT.length], corrections: [null, report.length] });
  })();

  require('./add-site-testimonials').addSiteTestimonials({ quiet: true });   // website.zip quotes, pending (hidden)

  const out = path.join(path.dirname(require('../src/config').dbFile), 'seed-report.md');
  fs.writeFileSync(out, `# Seed report (${now})\n\nSource: ${path.basename(SHEET)} (${rows.length} rows) + ${M.KEPT.length} kept products.\n\n` + report.map((l) => `- ${l}`).join('\n') + '\n');
  if (!quiet) console.log(`Seeded ${rows.length} sheet rows + ${M.KEPT.length} kept products into ${M.PRODUCTS.length} products. Next Product ID: ${cat.peekNextCode()}. Report: ${out}`);
  return { rows: rows.length, report };
}

if (require.main === module) seed().catch((e) => { console.error('Seed failed:', e.message); process.exit(1); }).finally(() => db.close());
module.exports = { seed };
