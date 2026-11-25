import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { setupAnalytics } from './lib/analytics.js';

// The server puts the products and site settings into the page (<script id="aarohi-data">), so the collection and
// the slideshow can be drawn at once, without a second request. Missing in the preview build and in development
// with Vite: then everything is fetched as before.
const INITIAL = (() => { try { const el = document.getElementById('aarohi-data'); return el ? JSON.parse(el.textContent) : null; } catch { return null; } })();
import { api } from './api.js';

// ---- enquiry list for visitors without an account: kept in this browser, moved into the account at login ----
const GUEST_KEY = 'aarohi_enquiry_list';
const readGuest = () => { try { const v = JSON.parse(localStorage.getItem(GUEST_KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };
const writeGuest = (l) => { try { if (l.length) localStorage.setItem(GUEST_KEY, JSON.stringify(l)); else localStorage.removeItem(GUEST_KEY); } catch { /* private mode */ } };
const noteOf = (product, choices = {}) => (product.extra_choices || []).map((c) => (choices[c.name] ? `${c.name[0].toUpperCase()}${c.name.slice(1)} ${choices[c.name]}` : null)).filter(Boolean).join(', ');
function describe(product, v, note) {
  const opts = Object.values(v.options || {});
  const bits = opts.length ? opts : (v.details && v.details.toLowerCase() !== product.name.toLowerCase() ? [v.details] : []);
  if (note) bits.push(note);
  return bits.length ? `${product.name} – ${bits.join(' · ')}` : product.name;
}
// same shape as the server's enquiry-list items, so every page can show either
function guestItems(guest, products) {
  if (!products) return [];
  return guest.map((g, idx) => {
    for (const p of products) {
      const v = p.variants.find((x) => x.product_code === g.code);
      if (v) {
        const note = noteOf(p, g.choices);
        return { id: `g:${idx}`, quantity: g.quantity, note: note || null, available: true, guest: true,
          product: { slug: p.slug, name: p.name, photo: p.photo }, description: describe(p, v, note), variant: v, line_total: v.price * g.quantity, choices: g.choices };
      }
    }
    return { id: `g:${idx}`, quantity: g.quantity, available: false, guest: true, product: { slug: '', name: g.code, photo: null }, description: 'No longer available', variant: { product_code: g.code, price: 0 }, line_total: 0 };
  });
}

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = still loading, null = guest
  const [serverList, setWishlist] = useState([]);
  const [guest, setGuest] = useState(readGuest);
  const [products, setProducts] = useState((INITIAL && INITIAL.products) || null);
  const [productsError, setProductsError] = useState(null);
  const [toast, setToast] = useState(null);
  const [query, setQuery] = useState('');            // header search, shown on the collection
  const [drawer, setDrawer] = useState(false);       // enquiry-list drawer (like the prototype's cart)
  const toastTimer = useRef();

  const notify = useCallback((text, tone = 'ok') => {
    clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), text, tone });
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const refreshMe = useCallback(async () => {
    try { const r = await api('/auth/me'); setUser(r.user); return r.user; } catch { setUser(null); return null; }
  }, []);

  const loadWishlist = useCallback(async () => {
    try { setWishlist((await api('/wishlist')).items); } catch { setWishlist([]); }
  }, []);

  const loadProducts = useCallback(async () => {
    setProductsError(null);
    try { setProducts((await api('/products')).products); } catch (e) { setProductsError(e.message); }
  }, []);

  // SHOW_PRICES (server setting): false until the server says otherwise, so prices never flash on screen
  const [showPrices, setShowPrices] = useState(!!(INITIAL && INITIAL.config && INITIAL.config.showPrices === true));
  const [instagram, setInstagram] = useState((INITIAL && INITIAL.config && INITIAL.config.instagram) || null);   // INSTAGRAM_HANDLE, or null
  useEffect(() => {
    const apply = (c) => { setShowPrices(c && c.showPrices === true); setupAnalytics(c && c.analyticsId); setInstagram((c && c.instagram) || null); };
    if (INITIAL && INITIAL.config) { apply(INITIAL.config); return; }
    api('/config').then(apply).catch(() => { setShowPrices(false); setupAnalytics(null); });
  }, []);
  useEffect(() => { refreshMe(); if (!(INITIAL && INITIAL.products)) loadProducts(); }, [refreshMe, loadProducts]);
  useEffect(() => { if (user && user.role === 'customer') loadWishlist(); else setWishlist([]); }, [user, loadWishlist]);

  const updateGuest = useCallback((fn) => setGuest((g) => { const n = fn(g); writeGuest(n); return n; }), []);
  const addToWishlist = useCallback(async (product_code, quantity, choices) => {
    if (!user) {   // no account yet: keep it in this browser
      updateGuest((g) => {
        const key = JSON.stringify(choices || {});
        const i = g.findIndex((x) => x.code === product_code && JSON.stringify(x.choices || {}) === key);
        if (i >= 0) return g.map((x, k) => (k === i ? { ...x, quantity: Math.min(999, x.quantity + quantity) } : x));
        return [...g, { code: product_code, quantity, choices: choices || {} }].slice(0, 100);
      });
      return null;
    }
    const r = await api('/wishlist', { method: 'POST', body: { product_code, quantity, choices } });
    setWishlist(r.items); return r.items;
  }, [user, updateGuest]);
  const setQuantity = useCallback(async (id, quantity) => {
    if (String(id).startsWith('g:')) { const k = Number(String(id).slice(2)); updateGuest((g) => g.map((x, i) => (i === k ? { ...x, quantity } : x))); return; }
    const r = await api(`/wishlist/${id}`, { method: 'PATCH', body: { quantity } }); setWishlist(r.items);
  }, [updateGuest]);
  const removeItem = useCallback(async (id) => {
    if (String(id).startsWith('g:')) { const k = Number(String(id).slice(2)); updateGuest((g) => g.filter((x, i) => i !== k)); return; }
    const r = await api(`/wishlist/${id}`, { method: 'DELETE' }); setWishlist(r.items);
  }, [updateGuest]);

  // after login or sign-up, pieces chosen before are moved into the account
  const merging = useRef(false);
  useEffect(() => {
    if (!user || user.role !== 'customer' || !guest.length || merging.current) return;
    merging.current = true;                     // runs once even if the account details refresh meanwhile
    const items = guest; updateGuest(() => []); // take them out of the browser list first
    (async () => {
      let moved = 0;
      for (const g of items) { try { await api('/wishlist', { method: 'POST', body: { product_code: g.code, quantity: g.quantity, choices: g.choices } }); moved++; } catch { /* no longer available */ } }
      merging.current = false; await loadWishlist();
      if (moved) notify(`${moved} ${moved === 1 ? 'piece' : 'pieces'} from before you logged in ${moved === 1 ? 'was' : 'were'} added to your enquiry list.`);
    })();
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {}); setUser(null);
  }, []);

  // Admin "needs attention" count (Dashboard tab and the header's Admin button), owner 25 Nov 2026. Admins only.
  const [attention, setAttention] = useState(null);
  const isAdmin = !!(user && user.role === 'admin' && !user.must_change_password);
  const refreshAttention = useCallback(() => {
    if (!isAdmin) { setAttention(null); return Promise.resolve(); }
    return api('/admin/attention').then(setAttention).catch(() => {});
  }, [isAdmin]);
  useEffect(() => {
    refreshAttention();
    if (!isAdmin) return undefined;
    const t = setInterval(refreshAttention, 120000);   // every 2 minutes while an admin has the site open
    return () => clearInterval(t);
  }, [isAdmin, refreshAttention]);

  const wishlist = useMemo(() => (user ? serverList : guestItems(guest, products)), [user, serverList, guest, products]);
  const wishlistCount = wishlist.reduce((s, i) => s + i.quantity, 0);
  const value = useMemo(() => ({ user, setUser, refreshMe, wishlist, wishlistCount, addToWishlist, setQuantity, removeItem, loadWishlist,
    products, productsError, loadProducts, toast, notify, logout, query, setQuery, drawer, setDrawer, showPrices, instagram, attention, refreshAttention }),
  [attention, refreshAttention, user, refreshMe, wishlist, wishlistCount, addToWishlist, setQuantity, removeItem, loadWishlist, products, productsError, loadProducts, toast, notify, logout, query, drawer, showPrices, instagram]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// True when the customer can send enquiries.
// Before an enquiry the server asks for a confirmed mobile number (ENQUIRY_VERIFICATION, default 'mobile').
export const isVerified = (u) => !!(u && u.mobile_verified);
