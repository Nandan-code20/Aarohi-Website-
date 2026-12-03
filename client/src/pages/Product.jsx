import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { api, rupees } from '../api.js';
import { useApp } from '../state.jsx';
import { Photo, Qty, StockLabel } from '../components/bits.jsx';
import { ORG } from '../content/site.js';
import { asset, BASE } from '../base.js';
import { FeedbackList, Stars, useFeedback } from './Feedback.jsx';

import { EASE } from '../motion.js';
import { hasTags } from '../lib/search.js';
const LABELS = { size: 'Size', design: 'Design', style: 'Style', compartments: 'Compartments', item: 'Item' };
const label = (a) => LABELS[a] || a[0].toUpperCase() + a.slice(1);

// ---- option logic: a selection is always exactly one real variant's options ----
const valuesOf = (variants, axis) => [...new Set(variants.map((v) => v.options[axis]).filter(Boolean))];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function fits(v, axis, val, sel, axes) {
  return v.options[axis] === val && axes.every((a) => a === axis || sel[a] === undefined || v.options[a] === undefined || v.options[a] === sel[a]);
}
function bestFor(variants, axis, val, sel, axes) {
  let best = null, score = -1;
  for (const v of variants) {
    if (v.options[axis] !== val) continue;
    const s = axes.reduce((n, a) => n + (a !== axis && v.options[a] === sel[a] ? 1 : 0), 0) + (v.stock_status === 'Out of stock' ? -0.5 : 0);
    if (s > score) { best = v; score = s; }
  }
  return best;
}

export default function Product() {
  const { slug } = useParams();
  const nav = useNavigate();
  const from = useLocation().state || {};   // { fabric, colour } chosen in the home-page filters
  const { user, addToWishlist, notify, products } = useApp();
  const [product, setProduct] = useState(null);
  const [error, setError] = useState(null);
  const [sel, setSel] = useState({});
  const [extra, setExtra] = useState({});
  const [qty, setQty] = useState(1);
  const [hint, setHint] = useState('');
  const [busy, setBusy] = useState(null);
  const [needChoice, setNeedChoice] = useState(false);
  const reduce = useReducedMotion();
  const [zoomed, setZoomed] = useState(false);
  const [viewPhoto, setViewPhoto] = useState(null);   // a thumbnail chosen by the visitor
  const fb = useFeedback(slug);

  useEffect(() => {
    let live = true;
    setProduct(null); setError(null); setViewPhoto(null); setZoomed(false); setHint(''); setQty(1); setExtra({});
    api(`/products/${slug}`).then((r) => {
      if (!live) return;
      const p = r.product;
      setProduct(p);
      // open on a variant that matches the visitor's Fabric / Colour filter, if one does
      const wanted = (v) => hasTags(v, from.fabric, from.colour);
      const first = p.variants.find((v) => wanted(v) && v.stock_status !== 'Out of stock') || p.variants.find((v) => v.stock_status !== 'Out of stock') || p.variants[0];
      setSel({ ...first.options });
      document.title = `${p.name} — Aarohi`;
      try {   // recently viewed, newest first, in this browser only
        const prev = JSON.parse(localStorage.getItem('aarohi_recent') || '[]').filter((x) => x !== p.slug);
        localStorage.setItem('aarohi_recent', JSON.stringify([p.slug, ...prev].slice(0, 9)));
      } catch { /* private mode */ }
    }).catch((e) => live && setError(e));
    return () => { live = false; document.title = 'Aarohi — handmade by women in Bangalore'; };
  }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps -- the filter only matters when the page opens

  const axes = product ? product.option_axes.filter((a) => valuesOf(product.variants, a).length > 0) : [];
  const variant = useMemo(() => product && (product.variants.find((v) => same(v.options, sel)) || product.variants[0]), [product, sel]);

  if (error) return (
    <div className="wrap page-head">
      <h1 style={{ fontSize: 'var(--size-section)' }}>{error.status === 404 ? 'This piece is not available' : 'Could not load this piece'}</h1>
      <p>{error.status === 404 ? 'It may have been removed from the collection.' : error.message}</p>
      <div><Link className="btn quiet" to="/collection">Back to the collection</Link></div>
    </div>
  );
  if (!product || !variant) return <div className="wrap page-head"><p className="soft" aria-live="polite">Loading…</p></div>;

  function choose(axis, val) {
    if (sel[axis] === val) return;
    const compatible = product.variants.find((v) => fits(v, axis, val, sel, axes));
    const target = compatible ? bestFor(product.variants.filter((v) => fits(v, axis, val, sel, axes)), axis, val, sel, axes)
      : bestFor(product.variants, axis, val, sel, axes);
    if (!target) return;
    const changed = axes.filter((a) => a !== axis && target.options[a] !== sel[a] && target.options[a]);
    setHint(!compatible && changed.length ? `${val} is made only with ${changed.map((a) => `${label(a).toLowerCase()} ${target.options[a]}`).join(' and ')}, so that changed too.` : '');
    setSel({ ...target.options }); setViewPhoto(null); setZoomed(false);
  }

  const extraChoices = product.extra_choices || [];
  const missingExtra = extraChoices.filter((c) => !extra[c.name]);
  const photo = variant.photo || product.photo;
  const photos = [...new Set([product.photo, ...product.variants.map((v) => v.photo)].filter(Boolean))];
  const shownPhoto = viewPhoto || photo;
  const representative = !variant.photo && product.photo && product.variants.length > 1;
  const optionValues = axes.map((a) => variant.options[a]).filter(Boolean);
  const summary = [...optionValues, ...extraChoices.map((c) => extra[c.name]).filter(Boolean)];
  const out = variant.stock_status === 'Made to order';
  // a quick question needs no account: it opens WhatsApp with the piece and price filled in
  // Quick question on WhatsApp (no account, nothing saved): names the piece, its Product ID and SKU (the same codes as in
  // an enquiry, owner 3 Dec 2026) and links the page, so the team knows exactly which piece is meant.
  const pageUrl = typeof window !== 'undefined' ? `${window.location.origin}${BASE}/product/${product.slug}` : '';
  const askText = [`Hello Aarohi, I have a question about ${product.name}${summary.length ? ' – ' + summary.join(' · ') : ''} (${rupees(variant.price)}).`,
    `Product ID: ${variant.product_code} · SKU: ${variant.sku}`, pageUrl].filter(Boolean).join('\n');
  const askLink = `https://wa.me/${ORG.whatsapp}?text=${encodeURIComponent(askText)}`;

  function guard() {
    if (missingExtra.length) { setNeedChoice(true); return false; }
    if (user && user.role !== 'customer') { notify('Admin accounts cannot keep an enquiry list. Use a customer account.', 'bad'); return false; }
    return true;
  }

  async function save() {
    if (!guard()) return;
    setBusy('save');
    try { await addToWishlist(variant.product_code, qty, extra); notify(`Added to your enquiry list: ${product.name}${summary.length ? ' · ' + summary.join(' · ') : ''}${user ? '' : '. No account needed to send it.'}`); }
    catch (e) { notify(e.message, 'bad'); } finally { setBusy(null); }
  }


  return (
    <div className="page" id="pdp">
      <Link className="back" to="/collection">← Back to catalogue</Link>
      <nav className="crumbs" aria-label="Breadcrumb">{product.category}{product.subcategory ? ` › ${product.subcategory}` : ''} › {product.name}</nav>
      <div className="pdp">
        <div className="pdp-photo">
          <div className={`frame zoom ${zoomed ? 'zoomed' : ''}`} onClick={() => photo && setZoomed(!zoomed)}
            onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty('--zx', `${((e.clientX - r.left) / r.width) * 100}%`); e.currentTarget.style.setProperty('--zy', `${((e.clientY - r.top) / r.height) * 100}%`); }}>
            <AnimatePresence initial={false}>
              <motion.div key={shownPhoto || 'none'} style={{ position: 'absolute', inset: 0 }}
                initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.22, ease: EASE } }} exit={{ opacity: 0, transition: { duration: 0.22, ease: EASE } }}>
                <Photo src={shownPhoto} srcSet={(!viewPhoto && (variant.photo ? variant.photo_srcset : product.photo_srcset)) || undefined} sizes="(max-width: 860px) 100vw, 58vw" alt={`${product.name}${optionValues.length ? ', ' + optionValues.join(', ') : ''}`} eager />
              </motion.div>
            </AnimatePresence>
          </div>
          {photo && <p className="zhint">{zoomed ? 'Tap the photo again to zoom out.' : 'Hover or tap the photo to zoom.'}</p>}
          {photos.length > 1 && (
            <div className="thumbs" role="group" aria-label="More photos">
              {photos.map((ph, k) => (
                <button key={ph} type="button" className={ph === shownPhoto ? 'on' : ''} aria-label={`Photo ${k + 1} of ${photos.length}`} aria-pressed={ph === shownPhoto} onClick={() => setViewPhoto(ph)}>
                  <img src={asset(ph)} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          )}
          {representative && <p className="note">This photo shows the range; the design you pick may look different.</p>}
        </div>

        <div className="pdp-info" data-sku={variant.sku}>
          <div style={{ display: 'grid', gap: 18 }}>
            <span className="cat">{product.category}</span>
            <h1>{product.name}</h1>
            <div className="price-line" aria-live="polite">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={variant.price} className="price-big"
                  initial={{ opacity: 0, ...(reduce ? {} : { transform: 'translateY(6px)' }) }}
                  animate={{ opacity: 1, ...(reduce ? {} : { transform: 'translateY(0px)' }), transition: { duration: 0.18, ease: EASE } }}
                  exit={{ opacity: 0, ...(reduce ? {} : { transform: 'translateY(-6px)' }), transition: { duration: 0.12, ease: EASE } }}>{rupees(variant.price)}</motion.span>
              </AnimatePresence>
              <StockLabel status={variant.stock_status} />
            </div>
            {summary.length > 0 && <p className="summary">{[...summary, rupees(variant.price)].join(' · ')}</p>}
          </div>

          {axes.map((axis) => {
            const vals = valuesOf(product.variants, axis);
            if (vals.length < 2 && axes.length > 0 && variant.options[axis]) return null; // one value: nothing to choose
            return (
              <fieldset className="opt-group" key={axis}>
                <legend>{label(axis)}</legend>
                <div className="opt-row" role="radiogroup" aria-label={label(axis)}>
                  {vals.map((val) => {
                    const ok = product.variants.some((v) => fits(v, axis, val, sel, axes));
                    return (
                      // Still selectable (it switches the other options), so not aria-disabled; the state is announced in text.
                      <button key={val} type="button" role="radio" className="chip sw" aria-checked={variant.options[axis] === val}
                        data-unavailable={!ok || undefined} title={ok ? undefined : 'Not made with your other choices. Pick it to switch them.'} onClick={() => choose(axis, val)}>
                        {val}{!ok && <span className="visually-hidden"> (changes your other choices)</span>}</button>
                    );
                  })}
                </div>
                {!variant.options[axis] && <p className="small soft">One {label(axis).toLowerCase()} for this choice.</p>}
              </fieldset>
            );
          })}
          <p className="hint" aria-live="polite">{hint}</p>

          {extraChoices.map((c) => (
            <fieldset className="opt-group" key={c.name}>
              <legend>{label(c.name)} <span className="small soft">(same price)</span></legend>
              <div className="opt-row" role="radiogroup" aria-label={label(c.name)} aria-describedby={needChoice && !extra[c.name] ? `need-${c.name}` : undefined}>
                {c.values.map((val) => (
                  <button key={val} type="button" role="radio" className="chip sw" aria-checked={extra[c.name] === val}
                    onClick={() => { setExtra({ ...extra, [c.name]: val }); setNeedChoice(false); }}>{val}</button>
                ))}
              </div>
              {needChoice && !extra[c.name] && <p className="field err" id={`need-${c.name}`} style={{ margin: 0 }}>Choose a {c.name} first.</p>}
            </fieldset>
          ))}

          <fieldset className="opt-group">
            <legend>Quantity</legend>
            <Qty value={qty} onChange={setQty} />
          </fieldset>

          <div className="actions">
            <button className="btn addp" type="button" onClick={save} disabled={!!busy}>{busy === 'save' ? 'Adding…' : 'Add to enquiry'}</button>
            <a className="btn ghost" href={askLink} target="_blank" rel="noopener" data-track="product_page">Ask about this on WhatsApp</a>
          </div>
          {out && <p className="small soft">This piece is made to order. Add it to your enquiry and we will tell you how long it takes.</p>}


          <table className="spec">
            <tbody>
              <tr><th scope="row">Category</th><td>{product.category}</td></tr>
              {product.subcategory && <tr><th scope="row">Type</th><td>{product.subcategory}</td></tr>}
              {summary.length > 0 && <tr><th scope="row">Your choice</th><td>{summary.join(' · ')}</td></tr>}
              {(variant.fabrics || []).length > 0 && <tr><th scope="row">Fabric</th><td>{variant.fabrics.join(', ')}</td></tr>}
              {(variant.colours || []).length > 0 && <tr><th scope="row">Colour</th><td>{variant.colours.join(', ')}</td></tr>}
              {(product.occasions || []).length > 0 && <tr><th scope="row">Good for</th><td>{product.occasions.join(', ')}</td></tr>}
              <tr><th scope="row">Made by</th><td>Women artisans of Dream School Foundation, Bengaluru</td></tr>
            </tbody>
          </table>
          <div className="desc">
            {product.short_description ? <p>{product.short_description}</p> : variant.short_description && <p>{variant.short_description}</p>}
            {variant.long_description && <details><summary style={{ cursor: 'pointer', fontWeight: 600 }}>More about this piece</summary><p style={{ marginTop: 10 }}>{variant.long_description}</p></details>}
            {fb && fb.count > 0 && (
              <section className="pdp-fb" aria-labelledby="pfb">
                <h2 id="pfb" style={{ fontSize: '1.375rem' }}>What customers say <span className="small soft"><Stars n={Math.round(fb.average)} /> {fb.average} · {fb.count}</span></h2>
                <FeedbackList items={fb.feedback.slice(0, 4)} showProduct={false} />
                {fb.count > 4 && <Link to="/feedback">All feedback</Link>}
              </section>
            )}
            {!user && <p className="small soft">Add pieces to your enquiry list, then send it with your name and phone number. No account needed.</p>}
          </div>
        </div>
      </div>
      <MorePieces product={product} products={products} />
    </div>
  );
}

// "You may also like" (same category first) and "Recently viewed" (this browser).
function MorePieces({ product, products }) {
  if (!products) return null;
  const others = products.filter((p) => p.slug !== product.slug && p.photo);
  const score = (p) => (p.subcategory && p.subcategory === product.subcategory ? 2 : 0) + (p.category === product.category ? 1 : 0)
    + ((p.occasions || []).some((o) => (product.occasions || []).includes(o)) ? 1 : 0);
  const related = [...others].sort((a, b) => score(b) - score(a) || a.featured - b.featured).slice(0, 4);
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem('aarohi_recent') || '[]').filter((s) => s !== product.slug).map((s) => products.find((p) => p.slug === s)).filter(Boolean).slice(0, 4); } catch { /* none */ }
  const Row = ({ title, items }) => (
    <section className="more" aria-label={title}>
      <h2>{title}</h2>
      <ul className="floor mini">{items.map((p) => (
        <li key={p.slug}><Link to={`/product/${p.slug}`} className="tile">
          <div className="pic"><Photo src={p.photo} srcSet={p.photo_srcset || undefined} sizes="(max-width: 700px) 50vw, 25vw" alt={p.name} /></div>
          <div className="meta"><h3>{p.name}</h3></div>
        </Link></li>
      ))}</ul>
    </section>
  );
  return (
    <>
      {related.length > 0 && <Row title="You may also like" items={related} />}
      {recent.length > 0 && <Row title="Recently viewed" items={recent} />}
    </>
  );
}
