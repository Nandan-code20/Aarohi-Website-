import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ORG } from '../content/site.js';
import { HERO, TRUST, STORY, CRAFT, COMMUNITY, CONTACT, INSTAGRAM } from '../content/home.js';
import { useApp } from '../state.jsx';
import { Photo } from '../components/bits.jsx';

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
    return by ? [...list].sort(by) : [...list].sort((a, b) => hasPhoto(b) - hasPhoto(a));   // stable: pieces without a photo last
  }, [products, cat, query, budget, occasion, fabric, colour, sort]);
  const cats = ['All', ...CATEGORIES.filter((c) => products && products.some((p) => p.category === c))];
  const tagsOf = (key) => (products ? [...new Set(products.flatMap((p) => p[key] || []))].sort((a, b) => a.localeCompare(b)) : []);
  const occasions = tagsOf('occasions');
  const fabrics = tagsOf('fabrics');   // filled in Admin → Products (Fabric / Colour); each group stays hidden until used
  const colours = tagsOf('colours');
  const filtered = cat !== 'All' || budget || occasion || fabric || colour || query.trim() || sort !== 'rel';
  const clearAll = () => { setQuery(''); setCat('All'); setBudget(0); setOccasion(''); setFabric(''); setColour(''); setSort('rel'); };
  useEffect(() => { if (query.trim()) document.getElementById('collection')?.scrollIntoView({ block: 'start' }); }, []); // eslint-disable-line react-hooks/exhaustive-deps


  return (
    <>
      <Hero products={products} />
      <TrustStrip />

      <div className="page home-shop">
        <section id="collection" aria-labelledby="collection-title">
          <div className="band-head">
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
      <Story reveal={reveal} />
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

function SiteImg({ src, alt, w, h, className, eager }) {
  return <img className={className} src={asset(src)} alt={alt} width={w} height={h} loading={eager ? 'eager' : 'lazy'} decoding="async" />;
}
const hasPhoto = (p) => !!p.photo;

// 1. Hero: the headline, one sentence and the action on the left; the team's slideshow picks as the big picture.
function Hero({ products }) {
  const rise = useRise();
  return (
    <section className="hero2" aria-labelledby="hero-title">
      <div className="container hero-grid">
        <motion.h1 id="hero-title" className="hero-title" {...rise(0)}>{HERO.title}</motion.h1>
        <div className="hero-copy">
          <motion.p className="lede" {...rise(1)}>{HERO.lede}</motion.p>
          <motion.div className="hero-actions" {...rise(2)}>
            <a className="btn" href="#collection">Shop the collection</a>
            <a className="btn btn-ghost" href="#story">Our story</a>
          </motion.div>
        </div>
        <div className="hero-visual">
          <div className="show-card"><HeroSlideshow products={products} fallback="/img/hero-slings.webp" /></div>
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

// 3. Story (one section, on a full field of maroon): who makes Aarohi and why, what the programme gives its
//    artisans, and how visitors can help. Before 6 Nov 2026 this was two sections ("Our story" and "Community").
function Story({ reveal }) {
  return (
    <section className="band band--dark" id="story" aria-labelledby="story-title">
      <div className="container story-stack">
        <div className="story-grid">
          <motion.figure className="story-media" {...reveal(1)}>
            <SiteImg src={STORY.photo.src} alt={STORY.photo.alt} w={STORY.photo.w} h={STORY.photo.h} />
            <figcaption>{STORY.photo.chip}</figcaption>
          </motion.figure>
          <div className="story-body">
            <motion.h2 id="story-title" {...reveal(0)}>{STORY.title}</motion.h2>
            <motion.div className="story-text" {...reveal(1)}>{STORY.paragraphs.map((t) => <p key={t.slice(0, 24)}>{t}</p>)}</motion.div>
            <motion.blockquote className="story-quote" {...reveal(2)}>
              <p>“{STORY.quote.text}”</p>
              <footer>{STORY.quote.by}</footer>
            </motion.blockquote>
          </div>
        </div>
        <div className="story-programme">
          <motion.h3 {...reveal(0)}>{COMMUNITY.title}</motion.h3>
          <motion.p {...reveal(1)}>{COMMUNITY.lede}</motion.p>
          <dl className="pillars-plain">
            {COMMUNITY.pillars.map(([t, d], i) => <motion.div key={t} {...reveal(i)}><dt>{t}</dt><dd>{d}</dd></motion.div>)}
          </dl>
        </div>
        <div className="community-split">
          <motion.div className="community-media" {...reveal(1)}>
            <img className="big" src={asset(COMMUNITY.photo.src)} alt={COMMUNITY.photo.alt} loading="lazy" decoding="async" />
            <div className="community-pair">{COMMUNITY.pair.map((ph) => <img key={ph.src} src={asset(ph.src)} alt={ph.alt} loading="lazy" decoding="async" />)}</div>
          </motion.div>
          <div>
            <motion.h3 {...reveal(0)}>{COMMUNITY.helpTitle}</motion.h3>
            <ul className="help-list">
              {COMMUNITY.help.map((t, i) => <motion.li key={t} {...reveal(i + 1)}>{t}</motion.li>)}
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




// 6. Craftsmanship
function Craft({ reveal }) {
  return (
    <section className="band band--tint" id="craft" aria-labelledby="craft-title">
      <div className="container craft-grid">
        <motion.div className="craft-media" {...reveal(1)}>
          {CRAFT.photos.map((ph) => <SiteImg key={ph.src} className={ph.cls} src={ph.src} alt={ph.alt} w={ph.w} h={ph.h} />)}
        </motion.div>
        <div>
          <motion.h2 id="craft-title" {...reveal(0)}>{CRAFT.title}</motion.h2>
          <motion.p className="lede" {...reveal(1)}>{CRAFT.lede}</motion.p>
          <ul className="feature-list">
            {CRAFT.features.map(([, t, d], i) => (
              <motion.li key={t} className="feature-item" {...reveal(i + 2)}>
                <div><h3>{t}</h3><p>{d}</p></div>
              </motion.li>
            ))}
          </ul>
        </div>
      </div>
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
          <motion.h2 id="contact-title" {...reveal(0)}>{CONTACT.title}</motion.h2>
          <motion.p className="lede" {...reveal(1)}>{CONTACT.lede}</motion.p>
        </div>
        <div className="contact-grid">
          <motion.form className="contact-card" onSubmit={submit} aria-label="Write to Aarohi" {...reveal(1)}>
            <div className="field"><label htmlFor="c-name">Full name</label><input id="c-name" required autoComplete="name" value={f.name} onChange={set('name')} /></div>
            <div className="field"><label htmlFor="c-email">Email address</label><input id="c-email" type="email" required autoComplete="email" value={f.email} onChange={set('email')} /></div>
            <div className="field"><label htmlFor="c-subject">Subject</label><input id="c-subject" autoComplete="off" placeholder="e.g. Enquiry about Tote Bags" value={f.subject} onChange={set('subject')} /></div>
            <div className="field"><label htmlFor="c-message">Your message</label><textarea id="c-message" required value={f.message} onChange={set('message')} /></div>
            <button type="submit" className="btn btn-block">Send message</button>
            <p className="field-note">{CONTACT.formNote.replace('{email}', ORG.email)}</p>
            <p className="form-status" role="status">{status}</p>
          </motion.form>
          <div className="contact-info">
            <motion.dl className="contact-dl" {...reveal(1)}>
              <div><dt>WhatsApp</dt><dd><a href={`https://wa.me/${ORG.whatsapp}`}>{ORG.whatsappDisplay}</a></dd></div>
              <div><dt>Email</dt><dd><a href={`mailto:${ORG.email}`}>{ORG.email}</a></dd></div>
              {ORG.replyTime && <div><dt>Reply time</dt><dd>Send us an enquiry any time. We reply {ORG.replyTime}.</dd></div>}
              {place && <div><dt>Visit</dt><dd>{ORG.name}<br />{ORG.address.split('\n').map((l, i) => <span key={i}>{l}<br /></span>)}</dd></div>}
            </motion.dl>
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
