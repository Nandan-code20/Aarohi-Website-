import { BASE } from '../base.js';

// "You are leaving the Aarohi website" (owner, 21 Nov 2026): every link to another website, WhatsApp or e-mail first
// shows a short notice and then opens in a new tab (e-mail: the e-mail app), never inside this website.
// Links are caught by one listener in components/LeaveDialog.jsx; code that opens an address itself calls leave(url).

// Outside = another website, or this domain outside the Aarohi path (e.g. DSF's WordPress pages), or e-mail.
export function isOutside(href) {
  if (!href) return false;
  if (/^mailto:/i.test(href)) return true;
  let u;
  try { u = new URL(href, window.location.href); } catch { return false; }
  if (!/^https?:$/.test(u.protocol)) return false;              // tel:, sms:, javascript: etc. are not caught
  if (u.origin !== window.location.origin) return true;
  return !!BASE && !(u.pathname === BASE || u.pathname.startsWith(BASE + '/'));
}

// Ask first, then open. Returns nothing; the dialog does the opening.
export function leave(url) { window.dispatchEvent(new CustomEvent('aarohi:leave', { detail: { url } })); }

// What the notice says about where the visitor is going.
export function destination(url) {
  if (/^mailto:/i.test(url)) return { kind: 'email', name: 'your e-mail app', button: 'Open e-mail' };
  let host = '';
  try { host = new URL(url, window.location.href).hostname.replace(/^www\./, ''); } catch { /* keep empty */ }
  if (/(^|\.)(wa\.me|whatsapp\.com)$/.test(host)) return { kind: 'whatsapp', name: 'WhatsApp', button: 'Continue to WhatsApp' };
  return { kind: 'web', name: host || 'another website', button: `Continue to ${host || 'the website'}` };
}

// Opens it: a website or WhatsApp in a new tab; e-mail in the e-mail app (this page stays).
export function openOutside(url) {
  if (/^mailto:/i.test(url)) { window.location.href = url; return true; }
  window.open(url, '_blank', 'noopener,noreferrer');   // with noopener the browser returns null even when the tab opened
  return true;
}

// "Don't ask again during this visit" (owner, 21 Nov 2026): remembered until the browser tab or window is closed
// (sessionStorage); after that, outside links still open in a new tab, just without the notice.
// Also kept in memory: where the browser blocks sessionStorage (e.g. the claude.ai preview frame, some private
// windows) the choice still holds until the page is reloaded.
const KEY = 'aarohi.leaveOk';
let skipped = false;
export function skipNotice() { if (skipped) return true; try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } }
export function setSkipNotice(on) { skipped = !!on; try { if (on) sessionStorage.setItem(KEY, '1'); else sessionStorage.removeItem(KEY); } catch { /* blocked: memory only */ } }
