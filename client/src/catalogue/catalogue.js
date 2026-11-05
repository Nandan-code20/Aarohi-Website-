// Builds a catalogue from the owner's three templates (img/catalogue/front|middle|back.jpg, rendered at 150 dpi
// from Front_Cover_Template_1.pdf, Middle_Template_1.pdf, Back-Cover_Template_1.pdf):
//   page 1 = front cover, then middle pages with at most 6 products each (more pages added automatically),
//   last page = back cover. Pages are drawn on canvas in the browser and saved as an A4 PDF with jsPDF.
import { rupees } from '../api.js';
import { asset } from '../base.js';
import '@fontsource/lexend-giga/400.css';
import '@fontsource/lexend-giga/500.css';

const W = 1241, H = 1755;                               // A4 at 150 dpi, same size as the templates
const AREA = { x: 110, y: 245, w: 1021, h: 1345 };     // free space between the logos and the web-address pill
const PER_PAGE = 6;
const COLORS = { card: '#f7f0e4', ink: '#3b2f26', soft: '#6f6155', brown: '#7f5f48', price: '#a84d31', noPhoto: '#ece2d2' };
const FONT = "'Anek Latin Variable', 'Segoe UI', system-ui, sans-serif";
// The printed catalogue's text font is Lexend Giga (read from the fonts embedded in Aarohi_catalogue_2026.pdf).
const CAT_FONT = "'Lexend Giga', 'Segoe UI', system-ui, sans-serif";
const ORIG = { frame: '#f7f0e3', shadow: '#5e3d2a', bubble: '#e4e6d4', ink: '#1f1f1f' };

const imgCache = new Map();
function loadImage(src) {
  if (!src) return Promise.resolve(null);
  if (!imgCache.has(src)) {
    imgCache.set(src, new Promise((resolve) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null); // a missing photo must not stop the catalogue
      im.src = asset(src);
    }));
  }
  return imgCache.get(src);
}

async function fontsReady() {
  try {
    await Promise.all([...['400', '600', '700'].map((w) => document.fonts.load(`${w} 30px ${FONT}`)),
      ...['400', '500'].map((w) => document.fonts.load(`${w} 30px ${CAT_FONT}`))]);
  } catch { /* system font fallback */ }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// Wrap text to a width; returns at most maxLines lines (last one ends with … if cut).
function wrap(ctx, text, width, maxLines) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = []; let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width <= width || !line) line = t;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (ctx.measureText(last + '…').width > width && last.length) last = last.slice(0, -1);
    kept[maxLines - 1] = last.trimEnd() + '…';
    return kept;
  }
  return lines;
}

function drawCover(ctx, img) { if (img) ctx.drawImage(img, 0, 0, W, H); else { ctx.fillStyle = '#e8d8c2'; ctx.fillRect(0, 0, W, H); } }

function drawPhoto(ctx, img, x, y, w, h) {
  ctx.save(); roundRect(ctx, x, y, w, h, 18); ctx.clip();
  if (img) {
    const s = Math.max(w / img.width, h / img.height);           // cover-fit, centred
    const dw = img.width * s, dh = img.height * s;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  } else {
    ctx.fillStyle = COLORS.noPhoto; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = COLORS.soft; ctx.font = `500 26px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillText('Photo coming soon', x + w / 2, y + h / 2); ctx.textAlign = 'left';
  }
  ctx.restore();
}

function drawCard(ctx, item, img, x, y, w, h) {
  ctx.save();
  ctx.shadowColor = 'rgba(80, 55, 30, 0.18)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  roundRect(ctx, x, y, w, h, 24); ctx.fillStyle = COLORS.card; ctx.fill();
  ctx.restore();
  const pad = 18, photoH = Math.round(h * (item.price2 && item.detail ? 0.5 : 0.56)); // room for options and price
  drawPhoto(ctx, img, x + pad, y + pad, w - pad * 2, photoH);
  let ty = y + pad + photoH + 40;
  const tw = w - pad * 2 - 4, tx = x + pad + 2;
  // bottom block first (price, SKU), so the description only uses the space that is left
  let by = y + h - pad - 4;
  const skuY = item.sku ? by : null;
  if (item.sku) by -= 34;
  const priceY = by;
  ctx.fillStyle = COLORS.ink; ctx.font = `700 31px ${FONT}`;
  const titleLines = priceY - 40 - ty >= 36 ? 2 : 1;   // a second title line only if it clears the price
  for (const l of wrap(ctx, item.title, tw, titleLines)) { ctx.fillText(l, tx, ty); ty += 36; }
  ctx.font = `400 23px ${FONT}`;
  const room = Math.floor((priceY - 36 - (ty - 22)) / 29);
  if (item.detail && room > 0) {
    ctx.fillStyle = COLORS.soft;
    for (const l of wrap(ctx, item.detail, tw, room)) { ctx.fillText(l, tx, ty); ty += 29; }
  }
  if (skuY) { ctx.fillStyle = COLORS.soft; ctx.font = `400 19px ${FONT}`; ctx.fillText(item.sku, tx, skuY); }
  ctx.fillStyle = COLORS.price; ctx.font = `700 30px ${FONT}`; ctx.fillText(item.price, tx, priceY);
  const pw = ctx.measureText(item.price).width;
  if (item.price2) { ctx.fillStyle = COLORS.ink; ctx.font = `500 23px ${FONT}`; ctx.fillText(item.price2, tx + pw + 14, priceY); }
}

function drawMiddle(ctx, tpl, items, imgs, head, footer) {
  drawCover(ctx, tpl);
  // page heading
  ctx.fillStyle = COLORS.brown; ctx.font = `700 46px ${FONT}`; ctx.fillText(head.title, AREA.x, AREA.y + 34);
  ctx.fillStyle = COLORS.soft; ctx.font = `400 24px ${FONT}`; ctx.fillText(head.subtitle, AREA.x, AREA.y + 72);
  const top = AREA.y + 104, gap = 34;
  const bottomSpace = footer ? 96 : 0;
  const rows = Math.ceil(items.length / 2);
  const cw = (AREA.w - gap) / 2;
  const ch = Math.min(380, (AREA.h - (top - AREA.y) - bottomSpace - gap * 2) / 3);
  items.forEach((it, i) => {
    const row = Math.floor(i / 2), col = i % 2;
    const lone = i === items.length - 1 && items.length % 2 === 1;   // odd last card is centred
    const x = lone ? AREA.x + (AREA.w - cw) / 2 : AREA.x + col * (cw + gap);
    drawCard(ctx, it, imgs[i], x, top + row * (ch + gap), cw, ch);
  });
  if (footer) {
    const fy = top + rows * (ch + gap) + 6;
    roundRect(ctx, AREA.x, fy, AREA.w, 78, 39); ctx.fillStyle = COLORS.brown; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `600 30px ${FONT}`; ctx.fillText(footer.left, AREA.x + 34, fy + 50);
    ctx.font = `700 34px ${FONT}`; ctx.textAlign = 'right'; ctx.fillText(footer.right, AREA.x + AREA.w - 34, fy + 51); ctx.textAlign = 'left';
  }
}


// ---------- pages in the style of the printed 2026 catalogue ----------
function spaced(ctx, px) { if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`; }

// Photo in a cream frame with the solid brown offset shadow used throughout the printed catalogue.
function drawFrame(ctx, img, x, y, w, h) {
  roundRect(ctx, x + 12, y + 12, w, h, 22); ctx.fillStyle = ORIG.shadow; ctx.fill();
  roundRect(ctx, x, y, w, h, 22); ctx.fillStyle = ORIG.frame; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = ORIG.shadow; ctx.stroke();
  const inset = 22;
  ctx.save(); ctx.beginPath(); ctx.rect(x + inset, y + inset, w - inset * 2, h - inset * 2); ctx.clip();
  if (img) {
    const bw = w - inset * 2, bh = h - inset * 2, sc = Math.max(bw / img.width, bh / img.height);
    ctx.drawImage(img, x + inset + (bw - img.width * sc) / 2, y + inset + (bh - img.height * sc) / 2, img.width * sc, img.height * sc);
  }
  ctx.restore();
}

// Light text panel with one big rounded end, as behind each product's text in the printed catalogue.
function drawBubble(ctx, x, y, w, h, roundSide) {
  const r = h / 2, s = 30;
  ctx.beginPath();
  if (roundSide === 'right') {
    ctx.moveTo(x + s, y); ctx.lineTo(x + w - r, y); ctx.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(x + s, y + h); ctx.arcTo(x, y + h, x, y, s); ctx.arcTo(x, y, x + w, y, s);
  } else {
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - s, y); ctx.arcTo(x + w, y, x + w, y + h, s); ctx.arcTo(x + w, y + h, x, y + h, s);
    ctx.lineTo(x + r, y + h); ctx.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5);
  }
  ctx.closePath(); ctx.fillStyle = ORIG.bubble; ctx.fill();
}

function textBlock(ctx, it, x, y, w, maxBottom) {
  ctx.fillStyle = ORIG.ink; ctx.font = `500 25px ${CAT_FONT}`; spaced(ctx, 0);
  let ty = y;
  for (const l of wrap(ctx, it.title, w, 2)) { ctx.fillText(l, x, ty); ty += 36; }
  ty += 14;
  ctx.font = `400 19px ${CAT_FONT}`; spaced(ctx, 0);
  const lines = Math.max(1, Math.floor((maxBottom - 52 - ty) / 29));
  for (const l of wrap(ctx, it.description, w, lines)) { ctx.fillText(l, x, ty); ty += 29; }
  ctx.font = `500 19px ${CAT_FONT}`; spaced(ctx, 0);
  ctx.fillText(it.price, x, Math.min(ty + 30, maxBottom - 10));
  spaced(ctx, 0);
}

// Up to three products, photo and text alternating sides (pages 2–7 of the printed catalogue).
function drawRegularPage(ctx, tpl, items, imgs) {
  drawCover(ctx, tpl);
  const slot = AREA.h / 3, fw = 470, fh = 360;
  items.forEach((it, i) => {
    const top = AREA.y + i * slot + (slot - fh) / 2 - 10;
    const left = i % 2 === 0;                                  // photo on the left, then on the right, …
    const fx = left ? AREA.x - 20 : AREA.x + AREA.w - fw + 20;
    const bx = left ? fx + fw - 40 : AREA.x - 10, bw = AREA.w - fw + 70;
    drawBubble(ctx, bx, top + 30, bw, fh - 50, left ? 'right' : 'left');
    drawFrame(ctx, imgs[i], fx, top, fw, fh);
    const tx = left ? fx + fw + 34 : bx + 44;
    textBlock(ctx, it, tx, top + 78, bw - (left ? 120 : 110), top + fh - 14);
  });
}

// One product on a whole page: combos, travel kit, table linen (pages 8–13 of the printed catalogue).
function drawFeaturePage(ctx, tpl, it, img) {
  drawCover(ctx, tpl);
  const fw = 900, fh = 640, fx = (W - fw) / 2 - 6, fy = AREA.y + 10;
  drawFrame(ctx, img, fx, fy, fw, fh);
  ctx.textAlign = 'center'; ctx.fillStyle = ORIG.ink;
  let ty = fy + fh + 120;
  ctx.font = `500 46px ${CAT_FONT}`; spaced(ctx, 2);
  ctx.fillText(it.title.toUpperCase().length > 22 ? it.title : it.title.toUpperCase(), W / 2, ty);
  ty += 80;
  if (it.table && it.table.length > 1) {
    // options table, like the table-furnishing page
    const tw = 760, rowH = 62, tx = (W - tw) / 2;
    ctx.lineWidth = 2; ctx.strokeStyle = ORIG.ink; spaced(ctx, 1);
    it.table.forEach(([label, price], r) => {
      const y = ty + r * rowH;
      ctx.strokeRect(tx, y, tw, rowH); ctx.beginPath(); ctx.moveTo(tx + tw * 0.62, y); ctx.lineTo(tx + tw * 0.62, y + rowH); ctx.stroke();
      ctx.font = `400 21px ${CAT_FONT}`; ctx.fillText(label.toUpperCase(), tx + tw * 0.31, y + 40);
      ctx.fillText(price, tx + tw * 0.81, y + 40);
    });
    ty += it.table.length * rowH + 56;
    spaced(ctx, 0); ctx.textAlign = 'left'; return;
  }
  ctx.font = `400 28px ${CAT_FONT}`; spaced(ctx, 0.5);
  for (const l of wrap(ctx, it.description, 900, 5)) { ctx.fillText(l, W / 2, ty); ty += 52; }
  ctx.font = `500 30px ${CAT_FONT}`; ctx.fillText(it.price, W / 2, ty + 40);
  spaced(ctx, 0); ctx.textAlign = 'left';
}

async function renderOriginalStyle(spec, onProgress) {
  const [front, middle, back] = await Promise.all(['/img/catalogue/front.jpg', '/img/catalogue/middle.jpg', '/img/catalogue/back.jpg'].map(loadImage));
  // group: runs of regular products 3 per page, each feature product on its own page, order kept
  const plan = []; let run = [];
  for (const it of spec.items) {
    if (it.feature) { if (run.length) { plan.push({ items: run }); run = []; } plan.push({ feature: it }); }
    else { run.push(it); if (run.length === 3) { plan.push({ items: run }); run = []; } }
  }
  if (run.length) plan.push({ items: run });
  const total = plan.length + 2;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const pages = [];
  const snap = () => { pages.push(canvas.toDataURL('image/jpeg', 0.86)); onProgress(pages.length, total); };
  drawCover(ctx, front); snap();
  for (const pg of plan) {
    if (pg.feature) drawFeaturePage(ctx, middle, pg.feature, await loadImage(pg.feature.photo));
    else drawRegularPage(ctx, middle, pg.items, await Promise.all(pg.items.map((it) => loadImage(it.photo))));
    snap();
    await new Promise((r) => setTimeout(r, 0));
  }
  drawCover(ctx, back); snap();
  return pages;
}

/**
 * spec = { kind: 'full' | 'personal', title, subtitle, items: [{title, detail, price, price2?, sku?, photo}], total?: {pieces, amount} }
 * onProgress(done, total). Returns array of JPEG data URLs, one per page.
 */
export async function renderPages(spec, onProgress = () => {}) {
  if (spec.kind === 'original') {           // the printed catalogue as it is: its own pages and its own PDF
    await Promise.all(spec.pageImages.map(loadImage)); onProgress(spec.pageImages.length, spec.pageImages.length);
    return spec.pageImages;
  }
  await fontsReady();
  if (spec.kind === 'full') return renderOriginalStyle(spec, onProgress);
  const [front, middle, back] = await Promise.all(['/img/catalogue/front.jpg', '/img/catalogue/middle.jpg', '/img/catalogue/back.jpg'].map(loadImage));
  const chunks = [];
  for (let i = 0; i < spec.items.length; i += PER_PAGE) chunks.push(spec.items.slice(i, i + PER_PAGE));
  const total = chunks.length + 2;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const pages = [];
  const snap = () => { pages.push(canvas.toDataURL('image/jpeg', 0.86)); onProgress(pages.length, total); };

  drawCover(ctx, front); snap();
  for (let p = 0; p < chunks.length; p++) {
    const imgs = await Promise.all(chunks[p].map((it) => loadImage(it.photo)));
    const last = p === chunks.length - 1;
    drawMiddle(ctx, middle, chunks[p], imgs,
      { title: spec.title, subtitle: `${spec.subtitle} · Page ${p + 1} of ${chunks.length}` },
      last && spec.total ? { left: `${spec.total.pieces} ${spec.total.pieces === 1 ? 'piece' : 'pieces'} · Estimated total`, right: rupees(spec.total.amount) } : null);
    snap();
    await new Promise((r) => setTimeout(r, 0)); // keep the page responsive between pages
  }
  drawCover(ctx, back); snap();
  return pages;
}

export async function toPdf(pages) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  pages.forEach((url, i) => { if (i) doc.addPage('a4', 'portrait'); doc.addImage(url, 'JPEG', 0, 0, 210, 297, undefined, 'FAST'); });
  return doc.output('blob');
}

// ---- what goes into each catalogue ----
const today = () => new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
const optionSummary = (p) => (p.option_axes || []).map((a) => {
  const vals = [...new Set(p.variants.map((v) => v.options[a]).filter(Boolean))];
  return vals.length > 1 ? `${a[0].toUpperCase()}${a.slice(1)}: ${vals.join(', ')}` : null;
}).filter(Boolean).join(' · ');

// Full catalogue, in the order and style of the printed 2026 catalogue. Every published product that has a photo
// (owner's rule: products without a photo are left out). New products appear after the known ones of their category.
const ORDER = ['sling-bag', 'laptop-sleeve', 'tab-sleeve', 'diaries', 'file-folder', 'eco-crafted-tote', 'tote-bag',
  'pencil-pouch', 'phone-sling', 'small-pouch', 'string-bag', 'prosperity-purse', 'vanity-pouch', 'lunch-bag', 'card-holder',
  'tray', 'key-holder', 'diya', 'thorana', 'travel-kit', 'combo-set-1', 'combo-set-2', 'combo-set-3', 'combo-set-4', 'table-linen'];
const FEATURE = (p) => p.category === 'Gift Combos' || ['travel-kit', 'table-linen'].includes(p.slug);
const rs = (n) => rupees(n);   // one price style everywhere: ₹350

export function fullCatalogueSpec(products) {
  const rank = (p) => { const k = ORDER.indexOf(p.slug); return k >= 0 ? k : ORDER.length; };
  const list = products.filter((p) => p.photo).sort((a, b) => rank(a) - rank(b));
  const items = list.map((p) => {
    const optionsLeft = [...new Set(p.variants.map((v) => Object.values(v.options).join(' · ')))];
    return {
      title: p.name,
      description: p.short_description || p.variants[0].short_description || optionSummary(p) || '',
      price: p.price_from === p.price_to ? rs(p.price_from) : `From ${rs(p.price_from)}`,
      photo: p.photo,
      feature: FEATURE(p),
      table: p.variants.length > 1 && p.slug === 'table-linen'
        ? p.variants.map((v, k) => [optionsLeft[k] || v.details, rupees(v.price)]) : null,
    };
  });
  return { kind: 'full', title: 'Aarohi collection', subtitle: `Prices as of ${today()}`, items };
}

// Personal catalogue: the customer's wishlist lines, with quantity × price and the estimated total.
export function personalCatalogueSpec(wishlist, user) {
  const live = wishlist.filter((i) => i.available);
  return {
    kind: 'personal',
    title: `Selected for ${user.full_name.split(' ')[0]}`,
    subtitle: `Prepared ${today()}`,
    items: live.map((i) => ({
      // product name on the first line, the chosen options (size, design, laptop size…) underneath
      title: i.product.name, detail: i.description.split(' – ').slice(1).join(' – '), sku: '',
      price: rupees(i.line_total), price2: `${i.quantity} × ${rupees(i.variant.price)}`,
      photo: i.variant.photo || i.product.photo,
    })),
    total: { pieces: live.reduce((s, i) => s + i.quantity, 0), amount: live.reduce((s, i) => s + i.line_total, 0) },
  };
}

export const UNLOCK_PIECES = 6; // "more than 5 items" — counted as total quantity in the wishlist

// The owner's printed catalogue, unchanged (web copy of Aarohi_catalogue_2026.pdf; replace the files to update it).
export const originalCatalogueSpec = () => ({
  kind: 'original', title: 'Aarohi catalogue 2026',
  pageImages: [ // written out in full so the preview build can embed each page
    '/img/original/page-01.jpg',
    '/img/original/page-02.jpg',
    '/img/original/page-03.jpg',
    '/img/original/page-04.jpg',
    '/img/original/page-05.jpg',
    '/img/original/page-06.jpg',
    '/img/original/page-07.jpg',
    '/img/original/page-08.jpg',
    '/img/original/page-09.jpg',
    '/img/original/page-10.jpg',
    '/img/original/page-11.jpg',
    '/img/original/page-12.jpg',
    '/img/original/page-13.jpg',
    '/img/original/page-14.jpg',
  ],
  pdfUrl: '/catalogue/Aarohi-Catalogue-2026.pdf',
});
