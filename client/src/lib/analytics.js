// Google Analytics 4, only with the visitor's consent (privacy policy, DPDP Act 2023).
// - The measurement ID comes from the server (GA_MEASUREMENT_ID → /api/config). No ID = nothing here runs.
// - Nothing is requested from Google until the visitor presses "Accept" in the banner (CookieBanner in Layout.jsx).
//   The choice is kept in this browser only (localStorage); "Analytics settings" in the footer changes it.
// - Sent: page paths (never the ?query part, which can hold reset tokens or searches), and the events below with
//   non-personal details. Never names, e-mails, phone numbers or messages. Admin pages are never counted.
// - Google signals and ad personalisation are switched off; cookies are limited to the Aarohi path.
import { useSyncExternalStore } from 'react';
import { BASE } from '../base.js';

const KEY = 'aarohi_analytics_consent';   // 'granted' | 'denied'
let measurementId = null;
let loaded = false;
let bannerOpen = false;                  // reopened from the footer
const subs = new Set();
const emit = () => subs.forEach((f) => f());

function readChoice() { try { return localStorage.getItem(KEY); } catch { return null; } }
function writeChoice(v) { try { localStorage.setItem(KEY, v); } catch { /* private mode: asked again next visit */ } }

const isAdminPath = (p = window.location.pathname) => p.startsWith(`${BASE}/admin`);
const cleanLocation = () => window.location.origin + window.location.pathname;   // no ?query, no #hash

function load() {
  if (loaded || !measurementId) return;
  loaded = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() { window.dataLayer.push(arguments); };   // eslint-disable-line prefer-rest-params
  window.gtag('js', new Date());
  window.gtag('config', measurementId, {
    send_page_view: false,                       // page views are sent by pageView() on every route change
    allow_google_signals: false, allow_ad_personalization_signals: false,
    cookie_path: BASE || '/',                    // keep GA cookies to /aarohi, apart from the WordPress site
    cookie_flags: window.location.protocol === 'https:' ? 'SameSite=Lax;Secure' : 'SameSite=Lax',
  });
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  document.head.appendChild(s);
  pageView();
}

// Remove GA cookies (_ga, _ga_XXXX) for every path/domain they may have been written with.
function clearCookies() {
  const names = document.cookie.split(';').map((c) => c.split('=')[0].trim()).filter((n) => /^_ga(_|$)/.test(n));
  const host = window.location.hostname, parts = host.split('.');
  const domains = ['', host, ...parts.map((_, i) => '.' + parts.slice(i).join('.')).filter((d) => d.split('.').length > 2)];
  for (const n of names) for (const path of [BASE || '/', '/']) for (const d of domains) {
    document.cookie = `${n}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=${path}${d ? `; domain=${d}` : ''}`;
  }
}

/** Called once with the ID from /api/config (null = analytics off). */
export function setupAnalytics(id) {
  measurementId = id || null;
  if (measurementId && readChoice() === 'granted') load();
  emit();
}

export function acceptAnalytics() { writeChoice('granted'); bannerOpen = false; load(); emit(); }
export function declineAnalytics() {
  const wasOn = loaded;
  writeChoice('denied'); bannerOpen = false;
  if (wasOn) {   // withdrawing consent: stop, delete cookies, reload so Google's script is gone from the page
    window['ga-disable-' + measurementId] = true;
    clearCookies();
    window.location.reload();
    return;
  }
  emit();
}
export function openAnalyticsSettings() { bannerOpen = true; emit(); }

/** Banner state for the UI. */
export function useAnalytics() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); },
    () => `${measurementId || ''}|${readChoice() || ''}|${bannerOpen}`, () => '||false').split('|')
    .reduce((o, v, i) => ({ ...o, [['id', 'choice', 'open'][i]]: i === 2 ? v === 'true' : v || null }), {});
}

export function pageView() {
  if (!loaded || isAdminPath()) return;
  window.gtag('event', 'page_view', { page_location: cleanLocation(), page_title: document.title });
}

/** Send one event (no-op without consent). Params must never contain personal details. */
export function track(name, params = {}) {
  if (!loaded || isAdminPath()) return;
  window.gtag('event', name, { ...params, page_location: cleanLocation() });
}

// Every WhatsApp link on the site (product "Ask on WhatsApp", floating button, footer, contact, thank-you screens)
// is counted from one listener, so new links are counted without extra code. data-track="…" names a link's place.
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const a = e.target instanceof Element && e.target.closest('a[href^="https://wa.me/"]');
    if (!a) return;
    const where = a.dataset.track || (a.classList.contains('wa-float') ? 'floating_button' : a.closest('footer') ? 'footer' : 'page');
    track('whatsapp_click', { link_location: where });
  }, true);
}
