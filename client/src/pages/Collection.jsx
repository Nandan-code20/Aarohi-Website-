import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { CATEGORIES as CAT_TEXT } from '../content/home.js';
import { useApp } from '../state.jsx';
import { Photo } from '../components/bits.jsx';
import { useReveal } from '../motion.js';
import { hasTags, matches } from '../lib/search.js';
import { asset } from '../base.js';

// Collection page (owner, 21 Nov 2026): "Shop by Category" and the full collection with its filters, search and
// sort moved here from the home page. The first 8 pieces, then "Show all" / "Show less"; a filter or search shows
// every match. The header search box brings visitors here.
const CATEGORIES = ['Bags & Pouches', 'Tech Accessories', 'Stationery', 'Home & Living', 'Gift Combos'];
const FIRST_PIECES = 8;   // pieces shown before "Show all" (no filter or search)
const BUDGETS = [['Any budget', () => true], ['Under ₹300', (p) => p.price_from < 300], ['₹300 to ₹700', (p) => p.price_from >= 300 && p.price_from <= 700], ['Above ₹700', (p) => p.price_from > 700]];

const SORTS = [['rel', 'Sort: Recommended'], ['az', 'Name: A–Z'], ['pa', 'Price: low to high'], ['pd', 'Price: high to low']];

// Fabric / Colour pills, same look and behaviour as the occasion filter; hidden while no product has a value.
function TagFilter({ label, any, values, value, onChange }) {
  if (!values.length) return null;
  return (
    <div className="fgroup" role="group" aria-label={label}>
      <span className="flabel" aria-hidden="true">{label}</span>
      <button type="button" className="pill" aria-pressed={!value} onClick={() => onChange('')}>{any}</button>
      {values.map((o) => <button key={o} type="button" className="pill" aria-pressed={value === o} onClick={() => onChange(o)}>{o}</button>)}
    </div>
  );
}

const hasPhoto = (p) => !!p.photo;

export default function Collection() {
  const { products, productsError, loadProducts, query, setQuery } = useApp();
  const reveal = useReveal();
  const [cat, setCat] = useState('All');
  const [budget, setBudget] = useState(0);
  const [occasion, setOccasion] = useState('');
  const [fabric, setFabric] = useState('');
  const [colour, setColour] = useState('');
  const [sort, setSort] = useState('rel');
  // Owner, 20 Nov 2026: the first 8 pieces, then "Show all 25 pieces" (the page was ~21,000 px tall on a phone).
  // Any filter or search shows every match. Once opened the full list stays open for this visit (sessionStorage),
  // so Back from the 20th product lands where the visitor was.
  const [showAll, setShowAll] = useState(() => { try { return sessionStorage.getItem('aarohi.showAll') === '1'; } catch { return false; } });
  useEffect(() => { document.title = 'Collection — Aarohi'; return () => { document.title = 'Aarohi — handmade by women in Bangalore'; }; }, []);
  const shown = useMemo(() => {
    if (!products) return [];
    const term = query.trim();
    const list = products.filter((p) => (cat === 'All' || p.category === cat) && BUDGETS[budget][1](p)
      && (!occasion || (p.occasions || []).includes(occasion)) && (!(fabric || colour) || p.variants.some((v) => hasTags(v, fabric, colour)))
      && (!term || matches(p, term)));
    const by = { az: (a, b) => a.name.localeCompare(b.name), pa: (a, b) => a.price_from - b.price_from, pd: (a, b) => b.price_from - a.price_from }[sort];
    // "Recommended": the team's order, but pieces still waiting for a photo come last, so the first 8 are all pictures.
    return by ? [...list].sort(by) : [...list.filter((p) => p.photo), ...list.filter((p) => !p.photo)];
  }, [products, cat, query, budget, occasion, fabric, colour, sort]);
  const cats = ['All', ...CATEGORIES.filter((c) => products && products.some((p) => p.category === c))];
  const tagsOf = (key) => (products ? [...new Set(products.flatMap((p) => p[key] || []))].sort((a, b) => a.localeCompare(b)) : []);
  const occasions = tagsOf('occasions');
  const fabrics = tagsOf('fabrics');   // filled in Admin → Products (Fabric / Colour); each group stays hidden until used
  const colours = tagsOf('colours');
  const filtered = cat !== 'All' || budget || occasion || fabric || colour || query.trim() || sort !== 'rel';
  const narrowed = cat !== 'All' || budget || occasion || fabric || colour || query.trim();
  const limited = !showAll && !narrowed && shown.length > FIRST_PIECES;
  const visible = limited ? shown.slice(0, FIRST_PIECES) : shown;
  // "Show less" (owner, 21 Nov 2026): back to the first 8 and to the top of the list, so nobody is left lost far down
  const canFold = showAll && !narrowed && shown.length > FIRST_PIECES;
  const closeAll = () => {
    setShowAll(false); try { sessionStorage.removeItem('aarohi.showAll'); } catch { /* fine */ }
    requestAnimationFrame(() => { const el = document.getElementById('collection'); el?.scrollIntoView({ block: 'start' }); document.getElementById('collection-title')?.focus({ preventScroll: true }); });
  };
  const openAll = () => {
    setShowAll(true); try { sessionStorage.setItem('aarohi.showAll', '1'); } catch { /* private window: fine for this page */ }
    requestAnimationFrame(() => document.querySelector(`#collection .floor > li:nth-child(${FIRST_PIECES + 1}) a`)?.focus({ preventScroll: true }));
  };
  const clearAll = () => { setQuery(''); setCat('All'); setBudget(0); setOccasion(''); setFabric(''); setColour(''); setSort('rel'); };
  useEffect(() => { if (query.trim()) document.getElementById('collection')?.scrollIntoView({ block: 'start' }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pickCategory = (c) => { setCat(c); requestAnimationFrame(() => document.getElementById('collection')?.scrollIntoView({ block: 'start' })); };

  return (
    <>
      <h1 className="visually-hidden">The Aarohi collection</h1>
      <CategoryCards products={products} reveal={reveal} onPick={pickCategory} />
      <div className="page home-shop">
        <section id="collection" aria-labelledby="collection-title">
          <div className="band-head">
            <span className="eyebrow">The full collection</span>
            <h2 id="collection-title" tabIndex={-1}>Every piece, ready to enquire</h2>
          </div>
          <div className="chips" role="group" aria-label="Category">
            {cats.map((c) => <button key={c} type="button" className="chip" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>)}
          </div>
          <div className="filters">
            <div className="fgroup" role="group" aria-label="Budget">
              <span className="flabel" aria-hidden="true">Budget</span>
              {BUDGETS.map(([label], k) => <button key={label} type="button" className="pill" aria-pressed={budget === k} onClick={() => setBudget(k)}>{label}</button>)}
            </div>
            {occasions.length > 0 && (
              <div className="fgroup" role="group" aria-label="Occasion">
                <span className="flabel" aria-hidden="true">Occasion</span>
                <button type="button" className="pill" aria-pressed={!occasion} onClick={() => setOccasion('')}>Any occasion</button>
                {occasions.map((o) => <button key={o} type="button" className="pill" aria-pressed={occasion === o} onClick={() => setOccasion(o)}>{o}</button>)}
              </div>
            )}
            <TagFilter label="Fabric" any="Any fabric" values={fabrics} value={fabric} onChange={setFabric} />
            <TagFilter label="Colour" any="Any colour" values={colours} value={colour} onChange={setColour} />
            <label className="visually-hidden" htmlFor="fSort">Sort</label>
            <select id="fSort" value={sort} onChange={(e) => setSort(e.target.value)}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            {filtered && <button type="button" className="btn ghost small" onClick={clearAll}>Clear all</button>}
          </div>
          <p className="resbar" role="status">{products ? `Showing ${visible.length} of ${limited ? shown.length : products.length} pieces${query.trim() ? ` for “${query.trim()}”` : ''}` : ''}</p>

          {productsError ? (
            <div className="empty"><p>{productsError}</p><button className="btn ghost" onClick={loadProducts}>Try again</button></div>
          ) : !products ? (
            <ul className="floor" aria-label="Loading the collection">{Array.from({ length: 8 }, (_, k) => <li key={k} className="card sk"><div className="skimg" /><i /><i /></li>)}</ul>
          ) : shown.length === 0 ? (
            <div className="empty"><p>Nothing matches{query ? ` “${query}”` : ' these choices'}{cat !== 'All' ? ` in ${cat}` : ''}{[fabric, colour].filter(Boolean).length ? ` (${[fabric, colour].filter(Boolean).join(', ')})` : ''}.</p><button className="btn ghost" onClick={clearAll}>Show everything</button></div>
          ) : (
            <>
            <ul className="floor">
              {visible.map((p, i) => (
                <li key={p.slug} className="card">
                  <Link to={`/product/${p.slug}`} state={fabric || colour ? { fabric, colour } : undefined} className="tile" aria-labelledby={`t-${p.slug}`} aria-describedby={`d-${p.slug}`}>
                    <div className="pic imw">
                      {p.photo ? <Photo src={p.photo} srcSet={p.photo_srcset || undefined} sizes="(max-width: 600px) 50vw, (max-width: 1080px) 33vw, 25vw" alt="" eager={i < 4} />
                        : <><img className="ph" src={asset('/img/aarohi-logo.png')} alt="" /><span className="soon">Photo coming soon</span></>}
                      <span className="qvb" aria-hidden="true">View options</span>
                    </div>
                    <div className="meta b">
                      <span className="cat">{p.category}</span>
                      <h3 id={`t-${p.slug}`}>{p.name}</h3>
                      {(p.short_description || p.variants[0].short_description) && <p className="tile-desc" id={`d-${p.slug}`}>{p.short_description || p.variants[0].short_description}</p>}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
            {limited && <div className="show-all"><button type="button" className="btn ghost" onClick={openAll}>Show all {shown.length} pieces</button></div>}
            {canFold && <div className="show-all"><button type="button" className="btn ghost" onClick={closeAll}>Show less</button></div>}
            </>
          )}
        </section>

      </div>
    </>
  );
}

function CategoryCards({ products, reveal, onPick }) {
  const list = products ? CATEGORIES.map((c) => {
    const inCat = products.filter((p) => p.category === c);
    const cover = inCat.filter(hasPhoto).sort((a, b) => (a.featured || 99) - (b.featured || 99))[0];
    return { c, n: inCat.length, cover };
  }).filter((x) => x.n > 0) : null;
  return (
    <section className="band" id="categories" aria-labelledby="categories-title">
      <div className="container">
        <div className="band-head">
          <motion.span className="eyebrow" {...reveal(0)}>{CAT_TEXT.eyebrow}</motion.span>
          <motion.h2 id="categories-title" {...reveal(0)}>{CAT_TEXT.title}</motion.h2>
        </div>
        <ul className="cat-grid">
          {list ? list.map(({ c, n, cover }, i) => (
            <motion.li key={c} {...reveal(i)}>
              <a className="cat-card" href="#collection" onClick={(e) => { e.preventDefault(); onPick(c); }}>
                {cover && <img src={asset(cover.photo)} srcSet={cover.photo_srcset || undefined} sizes="(max-width: 620px) 50vw, 20vw" alt="" loading="lazy" decoding="async" />}
                <span className="cat-info"><span>{n} {n === 1 ? 'piece' : 'pieces'}</span><h3>{c}</h3></span>
              </a>
            </motion.li>
          )) : Array.from({ length: 5 }, (_, k) => <li key={k} className="cat-card skel" aria-hidden="true" />)}
        </ul>
      </div>
    </section>
  );
}

