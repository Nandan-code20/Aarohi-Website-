import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Suspense, useEffect, useRef, useState } from 'react';
import { ORG } from '../content/site.js';
import { AnimatePresence, motion, useAnimate, useReducedMotion } from 'motion/react';
import { EASE } from '../motion.js';
import { isVerified, useApp } from '../state.jsx';
import { asset } from '../base.js';
import { rupees } from '../api.js';
import { matches } from '../lib/search.js';
import { sendEnquiry } from '../pages/enquire.js';
import LeaveDialog from './LeaveDialog.jsx';
import { pieceQuestion, useCurrentPiece } from '../lib/whatsapp.js';
import { acceptAnalytics, declineAnalytics, openAnalyticsSettings, pageView, useAnalytics } from '../lib/analytics.js';

function WishlistCount({ n }) {
  // Feedback when the count changes: a single spring pulse (not on first render).
  const [scope, animate] = useAnimate();
  const reduce = useReducedMotion();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (scope.current && !reduce) animate(scope.current, { transform: ['scale(1)', 'scale(1.18)', 'scale(1)'] }, { duration: 0.4, ease: [0.23, 1, 0.32, 1] });
  }, [n, animate, scope, reduce]);
  if (!n) return null;
  return <span ref={scope} className="count" aria-label={`${n} items`}>{n}</span>;
}

const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/collection', label: 'Collection' },
  { to: '/about', label: 'About' },
  { to: '/corporate-orders', label: 'Corporate orders' },
  { to: '/custom-orders', label: 'Custom orders' },
  { to: '/how-ordering-works', label: 'How ordering works' },
  { to: '/feedback', label: 'Feedback' },
  { to: '/contact', label: 'Contact' },
];

// Search box in the header, as in the prototype: suggestions with photos while typing; Enter shows all results.
function HeaderSearch() {
  const { products, query, setQuery } = useApp();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const box = useRef(null);
  const sugg = query.trim().length >= 2 && products ? products.filter((p) => matches(p, query.trim())).slice(0, 5) : [];
  const showAll = () => { setOpen(false); if (pathname !== '/collection') nav('/collection'); else document.getElementById('collection')?.scrollIntoView(); };
  const pick = (p) => { setOpen(false); setQuery(''); nav(`/product/${p.slug}`); };
  useEffect(() => {
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', close); return () => document.removeEventListener('pointerdown', close);
  }, []);
  return (
    <div className="search" ref={box} role="search">
      <label htmlFor="q" className="visually-hidden">Search the collection</label>
      <input id="q" type="search" placeholder="Search bags, notebooks, diyas…" autoComplete="off" value={query}
        role="combobox" aria-expanded={open && query.trim().length >= 2} aria-controls="sug" aria-autocomplete="list"
        aria-activedescendant={hi >= 0 && sugg[hi] ? `sg-${sugg[hi].slug}` : undefined}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); setHi(-1); }} onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, sugg.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, -1)); }
          else if (e.key === 'Enter') { e.preventDefault(); if (hi >= 0 && sugg[hi]) pick(sugg[hi]); else showAll(); }
          else if (e.key === 'Escape') setOpen(false);
        }} />
      {query && <button type="button" className="qc" aria-label="Clear search" onClick={() => { setQuery(''); setOpen(false); }}>✕</button>}
      <button type="button" className="qgo" aria-label="Show search results" onClick={showAll}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M10 3a7 7 0 0 1 5.6 11.2l4.6 4.6-1.4 1.4-4.6-4.6A7 7 0 1 1 10 3Zm0 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z"/></svg>
      </button>
      {open && query.trim().length >= 2 && (
        <ul id="sug" className="sug" role="listbox" aria-label="Suggestions">
          {sugg.length ? sugg.map((p, k) => (
            <li key={p.slug} id={`sg-${p.slug}`} role="option" aria-selected={k === hi} className={k === hi ? 'sg on' : 'sg'}
              onPointerDown={(e) => { e.preventDefault(); pick(p); }}>
              {p.photo ? <img src={asset(p.photo)} alt="" /> : <span className="sg-ph" aria-hidden="true" />}
              <span><strong>{p.name}</strong><small>{p.category}</small></span>
            </li>
          )) : <li className="sg0" role="option" aria-selected="false">No pieces match “{query}”.</li>}
        </ul>
      )}
    </div>
  );
}

export function Header() {
  const { user, wishlistCount, setDrawer, attention } = useApp();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const btn = useRef(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12); on();
    window.addEventListener('scroll', on, { passive: true }); return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); btn.current && btn.current.focus(); } };
    document.addEventListener('keydown', onKey); return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  const admin = user && user.role === 'admin';
  const attn = admin && attention ? attention.total : 0;   // admin "needs attention" count (state.jsx)
  const reduce = useReducedMotion();
  const menuMotion = reduce
    ? { initial: { opacity: 0 }, animate: { opacity: 1, transition: { duration: 0.2 } }, exit: { opacity: 0, transition: { duration: 0.15 } } }
    : { initial: { opacity: 0, transform: 'translateY(-12px) scale(0.98)' },
        animate: { opacity: 1, transform: 'translateY(0px) scale(1)', transition: { duration: 0.32, ease: EASE } },
        exit: { opacity: 0, transform: 'translateY(-8px) scale(0.98)', transition: { duration: 0.18, ease: EASE } } };
  return (
    <header className={`site-header ${scrolled ? 'sc' : ''}`}>
      <a className="skip" href="#main">Skip to content</a>
      <div className="bar">
        <Link to="/" className="logo" aria-label="Aarohi home"><img src={asset('/img/aarohi-logo.png')} alt="Aarohi by Dream School Foundation" width="139" height="46" /></Link>
        <HeaderSearch />
        <div className="nav-actions">
          {user ? <Link className="btn small quiet nav-account" to={admin ? '/admin' : '/account'} aria-label={admin && attn ? `Admin, ${attn} ${attn === 1 ? 'thing needs' : 'things need'} attention` : undefined}>{admin ? 'Admin' : 'Account'}{admin && attn > 0 && <span className="count-badge" aria-hidden="true">{attn}</span>}</Link>
            : <Link className="btn small quiet nav-account" to="/login">Login</Link>}
          {!admin && (
            <button type="button" className="cartbtn" onClick={() => setDrawer(true)} aria-label={`Enquiry list, ${wishlistCount} ${wishlistCount === 1 ? 'piece' : 'pieces'}`}>
              <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M7 4h10l1 4h3v2h-1.2l-1.6 9.1A2 2 0 0 1 16.2 21H7.8a2 2 0 0 1-2-1.9L4.2 10H3V8h3l1-4Zm1.6 2-.5 2h7.8l-.5-2H8.6ZM6.2 10l1.6 9h8.4l1.6-9H6.2ZM9 12h2v5H9v-5Zm4 0h2v5h-2v-5Z"/></svg>
              <span className="cart-label">Enquiry list</span>
              <WishlistCount n={wishlistCount} />
            </button>
          )}
          <button ref={btn} type="button" className="menu-btn" aria-expanded={open} aria-controls="site-menu" aria-label={open ? 'Close menu' : 'Menu'} onClick={() => setOpen(!open)}>
            <span className="bars" aria-hidden="true" /><span className="bars" aria-hidden="true" /><span className="bars" aria-hidden="true" />
          </button>
        </div>
      </div>
      <nav aria-label="Main" className="subnav">
        <div className="subnav-in">
          {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end}>{n.label}</NavLink>)}
        </div>
      </nav>
      <AnimatePresence>
      {open && (
        <motion.nav key="menu" id="site-menu" aria-label="Menu" className="menu-panel" {...menuMotion}>
          {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end}>{n.label}</NavLink>)}
          {user ? <NavLink to={admin ? '/admin' : '/account'}>{admin ? 'Admin' : 'Account'}{admin && attn > 0 && <span className="count-badge">{attn}<span className="visually-hidden"> {attn === 1 ? 'thing needs' : 'things need'} attention</span></span>}</NavLink> : <NavLink to="/login">Log in or create an account</NavLink>}
        </motion.nav>
      )}
      </AnimatePresence>
    </header>
  );
}

// The enquiry list as a drawer from the right (the prototype's cart). The full page keeps the message, catalogue and bulk options.
export function EnquiryDrawer() {
  const { drawer, setDrawer, wishlist, setQuantity, removeItem, user, notify } = useApp();
  const nav = useNavigate();
  const panel = useRef(null);
  const [busy, setBusy] = useState(null);
  const { pathname } = useLocation();
  useEffect(() => { setDrawer(false); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!drawer) return undefined;
    const last = document.activeElement;
    // Esc closes; Tab and Shift+Tab stay inside the panel (it is a modal dialog), as in components/Modal.jsx
    const onKey = (e) => {
      if (e.key === 'Escape') { setDrawer(false); return; }
      if (e.key !== 'Tab' || !panel.current) return;
      const items = [...panel.current.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')]
        .filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (!panel.current.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey); document.body.style.overflow = 'hidden';
    setTimeout(() => panel.current && panel.current.focus(), 30);
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; if (last && last.focus) last.focus(); };
  }, [drawer, setDrawer]);
  const live = wishlist.filter((i) => i.available);
  const total = live.reduce((t, i) => t + i.line_total, 0);
  const pieces = live.reduce((t, i) => t + i.quantity, 0);
  const update = (p) => p.catch((e) => notify(e.message, 'bad'));
  async function send(channel) {
    // without an account (or with an unconfirmed mobile): the enquiry list asks for a name and phone number first
    if (!user || !isVerified(user)) { setDrawer(false); nav('/enquiry-list', { state: { details: channel } }); return; }
    setBusy(channel);
    try { const r = await sendEnquiry(channel, { source: 'wishlist' }); notify(`Enquiry ${r.reference} saved.`); setDrawer(false); nav('/enquiry-list', { state: { sent: r } }); }   // the list page shows the "Open WhatsApp" button
    catch (e) { notify(e.message, 'bad'); } finally { setBusy(null); }
  }
  return (
    <>
    <AnimatePresence>
      {drawer && <motion.div key="shade" className="shade" onClick={() => setDrawer(false)} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.2 } }} exit={{ opacity: 0, transition: { duration: 0.18 } }} />}
    </AnimatePresence>
    <AnimatePresence>
      {drawer && (
          <motion.aside key="cart" id="cart" ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="cart-h"
            initial={{ transform: 'translateX(100%)' }} animate={{ transform: 'translateX(0%)', transition: { duration: 0.28, ease: EASE } }} exit={{ transform: 'translateX(100%)', transition: { duration: 0.22, ease: EASE } }}>
            <div className="ch"><h2 id="cart-h">Your enquiry list</h2><button type="button" onClick={() => setDrawer(false)} aria-label="Close the enquiry list">✕</button></div>
            <div className="items">
              {wishlist.length === 0 ? <p className="cart-empty">Nothing here yet. Open a piece and press “Add to enquiry”.</p> : wishlist.map((i) => (
                <div className="it" key={i.id}>
                  {i.variant.photo || i.product.photo ? <img src={asset(i.variant.photo || i.product.photo)} alt="" /> : <span className="it-ph" />}
                  <div className="i">
                    <Link to={`/product/${i.product.slug}`}>{i.description}</Link>
                    {i.available ? <small>{i.quantity} × {rupees(i.variant.price)} = <b>{rupees(i.line_total)}</b></small> : <small className="it-off">No longer available</small>}
                    <div className="q">
                      {i.available && <>
                        <button type="button" aria-label={`Fewer ${i.description}`} disabled={i.quantity <= 1} onClick={() => update(setQuantity(i.id, i.quantity - 1))}>−</button>
                        <span aria-live="polite">{i.quantity}</span>
                        <button type="button" aria-label={`More ${i.description}`} onClick={() => update(setQuantity(i.id, i.quantity + 1))}>+</button>
                      </>}
                      <button type="button" className="rm" onClick={() => update(removeItem(i.id))}>Remove</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="cf">
              <div className="sub"><span>Estimated total</span><span>{rupees(total)}</span></div>
              <p className="hint">{pieces} {pieces === 1 ? 'piece' : 'pieces'} · no online payment; we confirm price and delivery with you.</p>
              <button type="button" className="btn wa" disabled={!live.length || !!busy} onClick={() => send('whatsapp')}>{busy === 'whatsapp' ? 'Opening WhatsApp…' : 'Send enquiry on WhatsApp'}</button>
              <button type="button" className="btn em" disabled={!live.length || !!busy} onClick={() => send('email')}>{busy === 'email' ? 'Opening e-mail…' : 'Send enquiry by email'}</button>
              <Link className="linkb" to="/enquiry-list">Open the full list: add a message, your own catalogue PDF or a bulk quote</Link>
            </div>
          </motion.aside>
      )}
    </AnimatePresence>
    </>
  );
}

// Footer in the website.zip style: dark, four columns, DSF badge. Contact details come only from content/site.js.
export function Footer() {
  const { user, instagram } = useApp();
  return (
    <footer className="site-footer">
      <div className="container footer-top">
        <div className="footer-brand">
          <Link to="/" className="logo-mark" aria-label="Aarohi home">aar<span>o</span>hi</Link>
          <p>Handmade bags, laptop sleeves, pouches and festive décor by women artisans of {ORG.name}, Bangalore.</p>
          <a className="dsf-badge" href="https://www.dsfindia.org/">
            <img src={asset('/img/dsf-logo.png')} alt="" width="92" height="32" loading="lazy" />
            <span>An initiative of<br />{ORG.name}</span>
          </a>
        </div>
        <nav className="footer-col" aria-label="Footer">
          <h2>Explore</h2>
          <ul>
            <li><Link to="/">Home</Link></li>
            <li><Link to="/collection">Collection</Link></li>
            <li><Link to="/about">About Aarohi</Link></li>
            <li><Link to="/how-ordering-works">How ordering works</Link></li>
            <li><Link to="/feedback">Customer feedback</Link></li>
            <li><Link to="/contact">Contact</Link></li>
          </ul>
        </nav>
        <div className="footer-col">
          <h2>Orders</h2>
          <ul>
            <li><Link to="/corporate-orders">Corporate and bulk orders</Link></li>
            <li><Link to="/custom-orders">Custom orders</Link></li>
            <li><Link to="/enquiry-list">Your enquiry list</Link></li>
            <li>{user ? <Link to={user.role === 'admin' ? '/admin' : '/account'}>{user.role === 'admin' ? 'Admin' : 'Your account'}</Link> : <Link to="/login">Log in or create an account</Link>}</li>
            <li><a href="https://www.dsfindia.org/">Dream School Foundation</a></li>
          </ul>
        </div>
        <div className="footer-col">
          <h2>Get in touch</h2>
          <ul>
            <li><a href={`https://wa.me/${ORG.whatsapp}`}>WhatsApp {ORG.whatsappDisplay}</a></li>
            {instagram && <li><a href={`https://www.instagram.com/${instagram}/`} target="_blank" rel="noopener">Instagram @{instagram}</a></li>}
            <li><a href={`mailto:${ORG.email}`}>{ORG.email}</a></li>
          </ul>
          {ORG.address && <address>{ORG.name}{'\n'}{ORG.address}</address>}
          <p className="footer-note">No online payment: send an enquiry and we confirm price, availability and delivery with you.</p>
        </div>
      </div>
      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} {ORG.legalName || ORG.name}</span>
        <span className="footer-legal"><Link to="/privacy">Privacy policy</Link> · <Link to="/terms">Terms of use</Link><AnalyticsLink /></span>
        <span><a href={ORG.website}>www.dsfindia.org/aarohi</a></span>
      </div>
    </footer>
  );
}

// Footer link to change the analytics choice (only when analytics is set up on the server).
function AnalyticsLink() {
  const { id } = useAnalytics();
  if (!id) return null;
  return <> · <button type="button" className="linkb" onClick={openAnalyticsSettings}>Analytics settings</button></>;
}

// Asks before Google Analytics is used. Not a modal: the page stays usable; nothing loads from Google until "Accept".
function AnalyticsBanner() {
  const { id, choice, open } = useAnalytics();
  const { pathname } = useLocation();
  const reduce = useReducedMotion();
  const show = !!id && (open || !choice) && !pathname.startsWith('/admin');
  const off = reduce ? {} : { transform: 'translateY(100%)' };
  const on = reduce ? {} : { transform: 'translateY(0%)' };
  return (
    <AnimatePresence>
      {show && (
        <motion.section key="ga" className="consent-bar" aria-labelledby="consent-title"
          initial={{ opacity: 0, ...off }} animate={{ opacity: 1, ...on, transition: { duration: 0.24, ease: EASE } }}
          exit={{ opacity: 0, ...off, transition: { duration: 0.18, ease: EASE } }}>
          <div>
            <h2 id="consent-title">May we count your visit?</h2>
            <p>With your permission we use Google Analytics to see which pages and pieces people look at, so we can improve the site. We never send your name, e-mail or phone number. {choice === 'granted' ? 'You have said yes; you can change that here.' : ''} <Link to="/privacy#cookies">Privacy policy</Link></p>
          </div>
          <div className="consent-actions">
            <button type="button" className="btn" onClick={acceptAnalytics}>Accept</button>
            <button type="button" className="btn ghost" onClick={declineAnalytics}>No, thanks</button>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}

export function Toast() {
  const { toast } = useApp();
  const reduce = useReducedMotion();
  const off = reduce ? {} : { transform: 'translateY(100%)' };
  const on = reduce ? {} : { transform: 'translateY(0%)' };
  return (
    <div className="toast-zone" role="status" aria-live="polite">
      <AnimatePresence>
        {toast && (
          <motion.div key={toast.id} className={`toast ${toast.tone === 'bad' ? 'bad' : ''}`}
            initial={{ opacity: 0, ...off }}
            animate={{ opacity: 1, ...on, transition: { duration: 0.24, ease: EASE } }}
            exit={{ opacity: 0, ...off, transition: { duration: 0.18, ease: EASE } }}>
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function Layout() {
  const { pathname, hash } = useLocation();
  const piece = useCurrentPiece();   // the piece on the product page, if one is open (lib/whatsapp.js)
  useEffect(() => {
    if (hash) { const el = document.getElementById(hash.slice(1)); if (el) { el.scrollIntoView(); return; } }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  useEffect(() => { pageView(); }, [pathname]);   // counted only with consent (lib/analytics.js); page titles are set by then
  return (
    <>
      <Header />
      <main id="main" tabIndex={-1}><div className="page-in" key={pathname}><Suspense fallback={<div className="wrap page-head" aria-live="polite"><p className="soft">Loading…</p></div>}><Outlet /></Suspense></div></main>
      <Footer />
      <EnquiryDrawer />
      <LeaveDialog admin={pathname.startsWith('/admin')} />
      {!pathname.startsWith('/admin') && (
        <a className="wa-float" href={`https://wa.me/${ORG.whatsapp}?text=${encodeURIComponent(piece ? pieceQuestion(piece) : 'Hello Aarohi, I have a question.')}`} target="_blank" rel="noopener" aria-label={`Chat with Aarohi on WhatsApp, ${ORG.whatsappDisplay}`}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 3C7 3 3 6.6 3 11c0 2.4 1.2 4.6 3.1 6.1L5.4 21l4-2.1c.8.2 1.7.3 2.6.3 5 0 9-3.6 9-8.1S17 3 12 3Zm-3.5 9.3a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4Zm3.5 0a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4Zm3.5 0a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4Z"/></svg>
          <span>WhatsApp</span>
        </a>
      )}
      <AnalyticsBanner />
      <Toast />
    </>
  );
}
