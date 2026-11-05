import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ORG } from '../content/site.js';
import { HERO, TRUST, STORY, FEATURED, CATEGORIES as CAT_TEXT, CRAFT, COMMUNITY, GALLERY, CONTACT, INSTAGRAM } from '../content/home.js';
import Modal from '../components/Modal.jsx';
import { useApp } from '../state.jsx';
import { Photo } from '../components/bits.jsx';
import { SkeletonCards } from '../components/Skeleton.jsx';

import { useReveal, useRise } from '../motion.js';
import { api, rupees } from '../api.js';
import CatalogueViewer from '../catalogue/CatalogueViewer.jsx';
import { hasTags, matches } from '../lib/search.js';
import HeroSlideshow from '../components/HeroSlideshow.jsx';
import { FeedbackSection } from './Feedback.jsx';
import { fullCatalogueSpec, originalCatalogueSpec } from '../catalogue/catalogue.js';
import { asset } from '../base.js';

const CATEGORIES = ['Bags & Pouches', 'Tech Accessories', 'Stationery', 'Home & Living', 'Gift Combos'];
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

export default function Home() {
  const { products, productsError, loadProducts, query, setQuery } = useApp();
  const reveal = useReveal(); // sections below the first screen: heading, text, picture in turn
  const [cat, setCat] = useState('All');
  const [budget, setBudget] = useState(0);
  const [occasion, setOccasion] = useState('');
  const [fabric, setFabric] = useState('');
  const [colour, setColour] = useState('');
  const [sort, setSort] = useState('rel');
  const [cat_, setCatalogue] = useState(null); // {spec, downloadOnly}
  const openCatalogue = (downloadOnly) => products && setCatalogue({ spec: fullCatalogueSpec(products), downloadOnly, file: 'Aarohi-Catalogue-Today.pdf' });
  const openOriginal = (downloadOnly) => setCatalogue({ spec: originalCatalogueSpec(), downloadOnly, file: 'Aarohi-Catalogue-2026.pdf' });
  const withPhoto = products ? products.filter((p) => p.photo).length : 0;

  const shown = useMemo(() => {
    if (!products) return [];
    const term = query.trim();
    const list = products.filter((p) => (cat === 'All' || p.category === cat) && BUDGETS[budget][1](p)
      && (!occasion || (p.occasions || []).includes(occasion)) && (!(fabric || colour) || p.variants.some((v) => hasTags(v, fabric, colour)))
      && (!term || matches(p, term)));
    const by = { az: (a, b) => a.name.localeCompare(b.name), pa: (a, b) => a.price_from - b.price_from, pd: (a, b) => b.price_from - a.price_from }[sort];
    return by ? [...list].sort(by) : list;
  }, [products, cat, query, budget, occasion, fabric, colour, sort]);
  const cats = ['All', ...CATEGORIES.filter((c) => products && products.some((p) => p.category === c))];
  const tagsOf = (key) => (products ? [...new Set(products.flatMap((p) => p[key] || []))].sort((a, b) => a.localeCompare(b)) : []);
  const occasions = tagsOf('occasions');
  const fabrics = tagsOf('fabrics');   // filled in Admin → Products (Fabric / Colour); each group stays hidden until used
  const colours = tagsOf('colours');
  const filtered = cat !== 'All' || budget || occasion || fabric || colour || query.trim() || sort !== 'rel';
  const clearAll = () => { setQuery(''); setCat('All'); setBudget(0); setOccasion(''); setFabric(''); setColour(''); setSort('rel'); };
  useEffect(() => { if (query.trim()) document.getElementById('collection')?.scrollIntoView({ block: 'start' }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pickCategory = (c) => { setCat(c); requestAnimationFrame(() => document.getElementById('collection')?.scrollIntoView({ block: 'start' })); };

  return (
    <>
      <Hero products={products} />
      <TrustStrip />
      <Story products={products} reveal={reveal} />
      <Featured products={products} reveal={reveal} />
      <CategoryCards products={products} reveal={reveal} onPick={pickCategory} />

      <div className="page home-shop">
        <section id="collection" aria-labelledby="collection-title">
          <div className="band-head">
            <span className="eyebrow">The full collection</span>
            <h2 id="collection-title">Every piece, ready to enquire</h2>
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
          <p className="resbar" role="status">{products ? `Showing ${shown.length} of ${products.length} pieces${query.trim() ? ` for “${query.trim()}”` : ''}` : ''}</p>

          {productsError ? (
            <div className="empty"><p>{productsError}</p><button className="btn ghost" onClick={loadProducts}>Try again</button></div>
          ) : !products ? (
            <ul className="floor" aria-label="Loading the collection">{Array.from({ length: 8 }, (_, k) => <li key={k} className="card sk"><div className="skimg" /><i /><i /></li>)}</ul>
          ) : shown.length === 0 ? (
            <div className="empty"><p>Nothing matches{query ? ` “${query}”` : ' these choices'}{cat !== 'All' ? ` in ${cat}` : ''}{[fabric, colour].filter(Boolean).length ? ` (${[fabric, colour].filter(Boolean).join(', ')})` : ''}.</p><button className="btn ghost" onClick={clearAll}>Show everything</button></div>
          ) : (
            <ul className="floor">
              {shown.map((p, i) => (
                <motion.li key={p.slug} className="card" {...reveal(i % 4, 18)}>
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
                </motion.li>
              ))}
            </ul>
          )}
        </section>

        <section className="catbox" id="catalogue" aria-labelledby="catalogue-title">
          <img src={asset('/img/original/page-01.jpg')} alt="Front cover of the Aarohi catalogue" loading="lazy" />
          <div>
            <h2 id="catalogue-title">Aarohi Catalogue</h2>
            <p>Every piece with today’s prices, on the pages of our printed catalogue. Made fresh from the website, so it always matches what you see here.{products ? ` ${withPhoto} pieces.` : ''}</p>
            <div className="catbtns">
              <button className="btn" type="button" disabled={!products} onClick={() => openCatalogue(false)}>View it here</button>
              <button className="btn alt" type="button" disabled={!products} onClick={() => openCatalogue(true)}>Download catalogue (PDF)</button>
            </div>
            <p className="small catprint">Printed 2026 edition: <button type="button" className="linkb" onClick={() => openOriginal(false)}>View</button> or <button type="button" className="linkb" onClick={() => openOriginal(true)}>download it</button></p>
          </div>
        </section>
        <CatalogueViewer spec={cat_ && cat_.spec} downloadOnly={cat_ && cat_.downloadOnly} filename={cat_ ? cat_.file : ''} onClose={() => setCatalogue(null)} />

        <section className="panel-sec how" aria-labelledby="how-title">
          <div className="how-text">
            <motion.h2 id="how-title" {...reveal(0)}>How an enquiry works</motion.h2>
            <ol className="how-steps">
              <motion.li {...reveal(1)}><strong>Add pieces to your enquiry list</strong><p>Choose the size, design and quantity of each piece. No account needed until you send it.</p></motion.li>
              <motion.li {...reveal(2)}><strong>Send it with the prices</strong><p>WhatsApp or your e-mail opens with every piece, its price and an estimated total, written for you. Nothing is paid online.</p></motion.li>
              <motion.li {...reveal(3)}><strong>We confirm with you</strong><p>The Aarohi team confirms availability, the final amount and delivery. You pay only after that. <Link to="/how-ordering-works">How ordering works</Link></p></motion.li>
            </ol>
          </div>
          <motion.figure className="how-message" {...reveal(2)}>
            <EnquiryMessage products={products} />
            <figcaption className="small">The message the website writes for you, with today’s prices.</figcaption>
          </motion.figure>
        </section>
      </div>

      <Craft reveal={reveal} />
      <Community reveal={reveal} />
      <Gallery products={products} reveal={reveal} />
      <FeedbackSection />
      <InstagramSection reveal={reveal} />
      <ContactSection reveal={reveal} />
    </>
  );
}

// A real example of the enquiry message, built from live prices (same format the server sends).
const SAMPLE = [['AAR-020', 2], ['AAR-032', 1, 'Size 15"'], ['AAR-005', 3]];
function EnquiryMessage({ products }) {
  const lines = [];
  if (products) {
    for (const [code, qty, note] of SAMPLE) {
      for (const p of products) {
        const v = p.variants.find((x) => x.product_code === code);
        if (v) {
          const bits = [...Object.values(v.options), ...(note ? [note] : [])];
          lines.push({ text: `${p.name}${bits.length ? ' – ' + bits.join(' · ') : ''} (${v.sku})`, sum: `${qty} × ${rupees(v.price)} = ${rupees(v.price * qty)}`, total: v.price * qty });
        }
      }
    }
  }
  if (!lines.length) return null;
  return (
    <div className="wa" data-ui>
      <div className="wa-bubble">
        <p>Hello Aarohi, I would like to enquire about:</p>
        <ol>{lines.map((l) => <li key={l.text}>{l.text}<br /><span className="num">{l.sum}</span></li>)}</ol>
        <p><strong>Estimated total: {rupees(lines.reduce((s, l) => s + l.total, 0))}</strong></p>
        <p className="wa-meta">Name, e-mail, mobile and a reference number follow.</p>
      </div>
    </div>
  );
}

// ============================ website.zip home sections (Phase 2) ============================
const ICONS = {
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  heart: <path d="M12 21s-7-4.35-9.5-8.5A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6.5C19 16.65 12 21 12 21z" />,
  person: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></>,
  cap: <><path d="M22 10v6M2 10l10-5 10 5-10 5-10-5z" /><path d="M6 12v5c3 2 9 2 12 0v-5" /></>,
  paint: <><path d="M19 3l2 2-9.5 9.5-3-3L19 3z" /><path d="M8.5 11.5c-2 0-3.5 1.5-3.5 3.5 0 1.5-1 2.5-2 3 1 .7 2.5 1 4 1 2.5 0 4.5-2 4.5-4.5" /></>,
  zari: <><path d="M3 7h18M3 17h18" /><path d="M3 12l3-3 3 3 3-3 3 3 3-3 3 3" /></>,
  size: <><path d="M3 9V3h6M21 15v6h-6M3 3l7 7M21 21l-7-7" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  pin: <><path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z" /><circle cx="12" cy="10" r="2.5" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>,
  chat: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
};
function Icon({ name }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{ICONS[name]}</svg>;
}
function SiteImg({ src, alt, w, h, className, eager }) {
  return <img className={className} src={asset(src)} alt={alt} width={w} height={h} loading={eager ? 'eager' : 'lazy'} decoding="async" />;
}
const hasPhoto = (p) => !!p.photo;
const readyNow = (p) => p.variants.some((v) => v.stock_status === 'Available');

// 1. Hero: text left; the existing slideshow (admin-picked pieces) as the big picture, a floating photo and a live count.
function Hero({ products }) {
  const rise = useRise();
  const [sa, rest] = HERO.eyebrow.split(' · ');
  return (
    <section className="hero2" aria-labelledby="hero-title">
      <div className="container hero-grid">
        <div className="hero-copy">
          <motion.span className="eyebrow" {...rise(0)}><span lang="sa">{sa}</span>&nbsp;·&nbsp;{rest}</motion.span>
          <motion.h1 id="hero-title" {...rise(1)}>{HERO.title[0]} <em>{HERO.title[1]}</em></motion.h1>
          <motion.p className="lede" {...rise(2)}>{HERO.lede}</motion.p>
          <motion.div className="hero-actions" {...rise(3)}>
            <a className="btn" href="#collection">Shop the collection <Icon name="arrow" /></a>
            <a className="btn btn-ghost" href="#story">Read our story</a>
          </motion.div>
          <motion.ul className="hero-badges" {...rise(4)}>
            {HERO.badges.map((b, i) => <li key={b} className="hero-badge"><Icon name={['heart', 'person', 'cap'][i] || 'check'} />{b}</li>)}
          </motion.ul>
        </div>
        <div className="hero-visual">
          <div className="show-card"><HeroSlideshow products={products} fallback="/img/hero-slings.webp" /></div>
          <SiteImg className="hero-img-float" src="/img/site/p1007.webp" alt="Purple and gold silk zari purse with woven sari border" w={1600} h={1065} />
          <p className="hero-stat">
            {products ? <span className="num">{products.length}</span> : <span className="num skel-num" aria-hidden="true" />}
            <span className="cap">{HERO.statCaption}</span>
          </p>
        </div>
      </div>
    </section>
  );
}

// 2. Trust strip
function TrustStrip() {
  return (
    <section className="trust-strip" aria-label="Why Aarohi">
      <ul className="container trust-inner">
        {TRUST.map(([t, d]) => <li key={t} className="trust-item"><span>{t}</span>{d}</li>)}
      </ul>
    </section>
  );
}

// 3. Story, with live counts instead of website.zip's fixed numbers
function Story({ products, reveal }) {
  const cats = products ? new Set(products.map((p) => p.category)).size : null;
  return (
    <section className="band band--pattern" id="story" aria-labelledby="story-title">
      <div className="container story-grid">
        <motion.figure className="story-media" {...reveal(1)}>
          <SiteImg src={STORY.photo.src} alt={STORY.photo.alt} w={STORY.photo.w} h={STORY.photo.h} />
          <figcaption className="media-chip">{STORY.photo.chip}</figcaption>
        </motion.figure>
        <div className="story-body">
          <motion.span className="eyebrow" {...reveal(0)}>{STORY.eyebrow}</motion.span>
          <motion.h2 id="story-title" {...reveal(0)}>{STORY.title}</motion.h2>
          <motion.div className="story-text" {...reveal(1)}>{STORY.paragraphs.map((t) => <p key={t.slice(0, 24)}>{t}</p>)}</motion.div>
          <motion.blockquote className="quote-card" {...reveal(2)}>
            <p>“{STORY.quote.text}”</p>
            <footer>— {STORY.quote.by}</footer>
          </motion.blockquote>
          <motion.dl className="stat-row" {...reveal(3)}>
            <div className="stat"><dt className="visually-hidden">Pieces</dt><dd><b>{products ? products.length : '–'}</b><span>handmade pieces</span></dd></div>
            <div className="stat"><dt className="visually-hidden">Categories</dt><dd><b>{cats ?? '–'}</b><span>product categories</span></dd></div>
            <div className="stat"><dt className="visually-hidden">Made</dt><dd><b>100%</b><span>handmade</span></dd></div>
          </motion.dl>
        </div>
      </div>
    </section>
  );
}

// Product card (website.zip): tag, name, short text, status and "Enquire".
function ProductCard({ p }) {
  const desc = p.short_description || (p.variants[0] && p.variants[0].short_description);
  const to = `/product/${p.slug}`;
  return (
    <article className="product-card">
      <Link to={to} className="product-media" tabIndex={-1} aria-hidden="true">
        <Photo src={p.photo} srcSet={p.photo_srcset || undefined} sizes="(max-width: 620px) 100vw, (max-width: 1024px) 50vw, 25vw" alt="" />
        <span className="product-tag">{p.category}</span>
      </Link>
      <div className="product-body">
        <h3><Link to={to}>{p.name}</Link></h3>
        {desc && <p>{desc}</p>}
        <div className="product-foot">
          <span className="product-status">{readyNow(p) ? 'Available now' : 'Made to order'}</span>
          <Link className="icon-btn" to={to} aria-label={`Enquire about ${p.name}`}>Enquire <Icon name="arrow" /></Link>
        </div>
      </div>
    </article>
  );
}

// 4. Featured products: the pieces the team picked for the slideshow (Admin → Products), in that order.
function Featured({ products, reveal }) {
  let picks = null;
  if (products) {
    picks = products.filter((p) => p.featured > 0 && hasPhoto(p)).sort((a, b) => a.featured - b.featured).slice(0, 4);
    if (picks.length < 4) picks = [...picks, ...products.filter((p) => hasPhoto(p) && !picks.includes(p))].slice(0, 4);
  }
  return (
    <section className="band band--tint" id="featured" aria-labelledby="featured-title">
      <div className="container">
        <div className="band-head">
          <motion.span className="eyebrow" {...reveal(0)}>{FEATURED.eyebrow}</motion.span>
          <motion.h2 id="featured-title" {...reveal(0)}>{FEATURED.title}</motion.h2>
          <motion.p className="lede" {...reveal(1)}>{FEATURED.lede}</motion.p>
        </div>
        <ul className="grid-4 card-list" aria-busy={!picks || undefined}>
          {picks ? picks.map((p, i) => <motion.li key={p.slug} {...reveal(i)}><ProductCard p={p} /></motion.li>)
            : <SkeletonCards n={4} />}
        </ul>
        <div className="section-cta"><a className="btn btn-ghost" href="#collection">See the whole collection</a></div>
      </div>
    </section>
  );
}

// 5. Shop by category: live categories with their number of pieces; a click filters the collection below.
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

// 6. Craftsmanship
function Craft({ reveal }) {
  return (
    <section className="band band--tint" id="craft" aria-labelledby="craft-title">
      <div className="container craft-grid">
        <motion.div className="craft-media" {...reveal(1)}>
          {CRAFT.photos.map((ph) => <SiteImg key={ph.src} className={ph.cls} src={ph.src} alt={ph.alt} w={ph.w} h={ph.h} />)}
        </motion.div>
        <div>
          <motion.span className="eyebrow" {...reveal(0)}>{CRAFT.eyebrow}</motion.span>
          <motion.h2 id="craft-title" {...reveal(0)}>{CRAFT.title}</motion.h2>
          <motion.p className="lede" {...reveal(1)}>{CRAFT.lede}</motion.p>
          <ul className="feature-list">
            {CRAFT.features.map(([icon, t, d], i) => (
              <motion.li key={t} className="feature-item" {...reveal(i + 2)}>
                <span className="feature-icon"><Icon name={icon} /></span>
                <div><h3>{t}</h3><p>{d}</p></div>
              </motion.li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

// 7. Community (dark): the makers, the four pillars and how to help.
function Community({ reveal }) {
  return (
    <section className="band band--dark band--pattern" id="community" aria-labelledby="community-title">
      <div className="container">
        <div className="band-head">
          <motion.span className="eyebrow" {...reveal(0)}>{COMMUNITY.eyebrow}</motion.span>
          <motion.h2 id="community-title" {...reveal(0)}>{COMMUNITY.title}</motion.h2>
          <motion.p className="lede" {...reveal(1)}>{COMMUNITY.lede}</motion.p>
        </div>
        <ol className="pillars">
          {COMMUNITY.pillars.map(([t, d], i) => (
            <motion.li key={t} className="pillar" {...reveal(i)}>
              <span className="num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span><h3>{t}</h3><p>{d}</p>
            </motion.li>
          ))}
        </ol>
        <div className="community-split">
          <motion.div className="community-media" {...reveal(1)}>
            <img className="big" src={asset(COMMUNITY.photo.src)} alt={COMMUNITY.photo.alt} loading="lazy" decoding="async" />
            <div className="community-pair">{COMMUNITY.pair.map((ph) => <img key={ph.src} src={asset(ph.src)} alt={ph.alt} loading="lazy" decoding="async" />)}</div>
          </motion.div>
          <div>
            <motion.span className="eyebrow" {...reveal(0)}>{COMMUNITY.helpEyebrow}</motion.span>
            <motion.h3 className="band-sub" {...reveal(0)}>{COMMUNITY.helpTitle}</motion.h3>
            <ul className="support-list">
              {COMMUNITY.help.map((t, i) => <motion.li key={t} className="support-item" {...reveal(i + 1)}><Icon name="check" /><span>{t}</span></motion.li>)}
            </ul>
            <motion.div className="hero-actions" {...reveal(5)}>
              <a className="btn btn-light" href="#contact">Get involved</a>
              <Link className="btn btn-ghost on-dark" to="/about">More about Aarohi</Link>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}

// 8. Gallery: product photos from the database; a click opens the lightbox (Modal).
function Gallery({ products, reveal }) {
  const [open, setOpen] = useState(null);
  let items = null;
  if (products) {
    const withPhoto = products.filter(hasPhoto);
    const top = withPhoto.filter((p) => p.featured > 0).sort((a, b) => a.featured - b.featured).slice(0, 4);
    items = [...withPhoto.filter((p) => !top.includes(p)), ...top].slice(0, 9);   // pieces not already featured above come first
  }
  const cur = items && open !== null ? items[open] : null;
  return (
    <section className="band" id="gallery" aria-labelledby="gallery-title">
      <div className="container">
        <div className="band-head center">
          <motion.span className="eyebrow" {...reveal(0)}>{GALLERY.eyebrow}</motion.span>
          <motion.h2 id="gallery-title" {...reveal(0)}>{GALLERY.title}</motion.h2>
          <motion.p className="lede" {...reveal(1)}>{GALLERY.lede}</motion.p>
        </div>
        <ul className="gallery">
          {items ? items.map((p, i) => (
            <motion.li key={p.slug} className={i === 0 ? 'big' : undefined} {...reveal(i % 4)}>
              <button type="button" className="gallery-item" onClick={() => setOpen(i)} aria-label={`See ${p.name} up close`}>
                <img src={asset(p.photo)} srcSet={p.photo_srcset || undefined} sizes={i === 0 ? '(max-width: 900px) 100vw, 50vw' : '(max-width: 900px) 50vw, 25vw'} alt="" loading="lazy" decoding="async" />
              </button>
            </motion.li>
          )) : Array.from({ length: 9 }, (_, k) => <li key={k} className={`skel ${k === 0 ? 'big' : ''}`} aria-hidden="true" />)}
        </ul>
      </div>
      <Modal open={!!cur} onClose={() => setOpen(null)} lightbox label={cur ? `${cur.name}, larger photo` : 'Photo'}>
        {cur && (
          <figure className="lightbox-figure">
            <img src={asset(cur.photo)} alt={cur.name} />
            <figcaption><strong>{cur.name}</strong> <Link to={`/product/${cur.slug}`} data-autofocus>See sizes and designs →</Link></figcaption>
          </figure>
        )}
      </Modal>
    </section>
  );
}

// Instagram: latest posts, copied to our own server (visitors never load anything from Instagram).
// Loads only when the visitor scrolls near it, so it never slows the first screen. Without posts (not set up, or
// Instagram unavailable and nothing saved yet) it falls back to a single "Follow us" line; without a handle, nothing.
function InstagramSection({ reveal }) {
  const { instagram } = useApp();
  const ref = useRef(null);
  const [feed, setFeed] = useState(null);
  useEffect(() => {
    if (!instagram || feed || !ref.current) return undefined;
    const load = () => api('/instagram').then(setFeed).catch(() => setFeed({ handle: instagram, profile_url: `https://www.instagram.com/${instagram}/`, posts: [] }));
    if (!('IntersectionObserver' in window)) { load(); return undefined; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: '600px 0px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [instagram, feed]);
  if (!instagram) return null;
  const profile = `https://www.instagram.com/${instagram}/`;
  const posts = feed ? feed.posts : null;
  if (posts && !posts.length) return (
    <section className="ig-follow container" aria-label="Instagram">
      <p>See new pieces first on Instagram: <a href={profile} target="_blank" rel="noopener">@{instagram}</a></p>
    </section>
  );
  return (
    <section className="band" id="instagram" aria-labelledby="ig-title" ref={ref}>
      <div className="container">
        <div className="band-head center">
          <motion.span className="eyebrow" {...reveal(0)}>{INSTAGRAM.eyebrow}</motion.span>
          <motion.h2 id="ig-title" {...reveal(0)}>{INSTAGRAM.title}</motion.h2>
          <motion.p className="lede" {...reveal(1)}>{INSTAGRAM.lede}</motion.p>
        </div>
        <ul className="ig-grid">
          {posts ? posts.map((p, i) => (
            <motion.li key={p.id} {...reveal(i % 4, 16)}>
              <a href={p.permalink} target="_blank" rel="noopener" className="ig-post" aria-label={`${p.alt} (opens Instagram)`}>
                <img src={p.image} alt="" width="480" height="480" loading="lazy" decoding="async" />
                {p.video && <span className="ig-video" aria-hidden="true">▶</span>}
              </a>
            </motion.li>
          )) : Array.from({ length: 8 }, (_, k) => <li key={k} className="ig-skel" aria-hidden="true" />)}
        </ul>
        <p className="ig-more"><a className="btn ghost" href={profile} target="_blank" rel="noopener">Follow @{instagram} on Instagram</a></p>
      </div>
    </section>
  );
}

// 10. Contact: website.zip's form opens the visitor's e-mail app (mailto); details come only from content/site.js.
function ContactSection({ reveal }) {
  const [f, setF] = useState({ name: '', email: '', subject: '', message: '' });
  const [status, setStatus] = useState('');
  const [map, setMap] = useState(false);
  const place = ORG.address ? ORG.address.replace(/\n/g, ' ') : '';
  const mapQ = encodeURIComponent(place);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  function submit(e) {
    e.preventDefault();
    const subject = f.subject.trim() || 'Enquiry from AAROHI website';
    const body = `Name: ${f.name.trim()}\nEmail: ${f.email.trim()}\n\n${f.message.trim()}`;
    window.location.href = `mailto:${ORG.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setStatus(`Opening your email app to send this to ${ORG.email} — thank you!`);
  }
  return (
    <section className="band" id="contact" aria-labelledby="contact-title">
      <div className="container">
        <div className="band-head">
          <motion.span className="eyebrow" {...reveal(0)}>{CONTACT.eyebrow}</motion.span>
          <motion.h2 id="contact-title" {...reveal(0)}>{CONTACT.title}</motion.h2>
          <motion.p className="lede" {...reveal(1)}>{CONTACT.lede}</motion.p>
        </div>
        <div className="contact-grid">
          <motion.form className="contact-card" onSubmit={submit} aria-label="Write to Aarohi" {...reveal(1)}>
            <div className="field"><label htmlFor="c-name">Full name</label><input id="c-name" required autoComplete="name" value={f.name} onChange={set('name')} /></div>
            <div className="field"><label htmlFor="c-email">Email address</label><input id="c-email" type="email" required autoComplete="email" value={f.email} onChange={set('email')} /></div>
            <div className="field"><label htmlFor="c-subject">Subject</label><input id="c-subject" autoComplete="off" placeholder="e.g. Enquiry about Tote Bags" value={f.subject} onChange={set('subject')} /></div>
            <div className="field"><label htmlFor="c-message">Your message</label><textarea id="c-message" required value={f.message} onChange={set('message')} /></div>
            <button type="submit" className="btn btn-block">Send message <Icon name="arrow" /></button>
            <p className="field-note">{CONTACT.formNote.replace('{email}', ORG.email)}</p>
            <p className="form-status" role="status">{status}</p>
          </motion.form>
          <div className="contact-info">
            {place && <motion.div className="info-card" {...reveal(1)}><span className="feature-icon"><Icon name="pin" /></span><div><h3>Visit</h3><p>{ORG.name}<br />{ORG.address.split('\n').map((l, i) => <span key={i}>{l}<br /></span>)}</p></div></motion.div>}
            <motion.div className="info-card" {...reveal(2)}><span className="feature-icon"><Icon name="mail" /></span><div><h3>Email</h3><a href={`mailto:${ORG.email}`}>{ORG.email}</a></div></motion.div>
            <motion.div className="info-card" {...reveal(3)}><span className="feature-icon"><Icon name="chat" /></span><div><h3>WhatsApp</h3><a href={`https://wa.me/${ORG.whatsapp}`}>{ORG.whatsappDisplay}</a></div></motion.div>
            {ORG.replyTime && <motion.div className="info-card" {...reveal(4)}><span className="feature-icon"><Icon name="clock" /></span><div><h3>Reply time</h3><p>Send us an enquiry any time. We reply {ORG.replyTime}.</p></div></motion.div>}
            {place && (
              <motion.div className="map-wrap" {...reveal(5)}>
                {map ? <iframe title={`Map: ${ORG.name}, ${place}`} src={`https://www.google.com/maps?q=${mapQ}&z=15&output=embed`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
                  : (
                    <div className="map-off">
                      <p><strong>Map:</strong> {place}</p>
                      <button type="button" className="btn btn-sm" onClick={() => setMap(true)}>Show map</button>
                      <p className="small">Loads Google Maps, which may set its own cookies. <a href={`https://www.google.com/maps/search/?api=1&query=${mapQ}`} target="_blank" rel="noopener">Open in Google Maps</a></p>
                    </div>
                  )}
              </motion.div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
