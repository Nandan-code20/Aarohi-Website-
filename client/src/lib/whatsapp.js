import { useEffect, useSyncExternalStore } from 'react';
import { BASE } from '../base.js';
import { rupees } from '../api.js';

// The WhatsApp question about one piece — the product page's "Ask about this on WhatsApp" and the green floating button
// while a product page is open (owner, 3 Dec 2026: every WhatsApp message about a piece carries its Product ID).
// piece = { name, summary: ['Big', 'Hand painted'], price, product_code, sku, slug }
export function pieceQuestion(piece) {
  const page = typeof window !== 'undefined' ? `${window.location.origin}${BASE}/product/${piece.slug}` : '';
  return [`Hello Aarohi, I have a question about ${piece.name}${piece.summary && piece.summary.length ? ' – ' + piece.summary.join(' · ') : ''} (${rupees(piece.price)}).`,
    `Product ID: ${piece.product_code} · SKU: ${piece.sku}`, page].filter(Boolean).join('\n');
}

// The piece open on the product page right now (null elsewhere), for the green floating WhatsApp button.
let current = null;
const listeners = new Set();
const setCurrent = (p) => { current = p; listeners.forEach((f) => f()); };
export function useCurrentPiece() {
  return useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f); }, () => current, () => null);
}
// Rendered by the product page: reports the chosen piece while the page is open.
export function ReportPiece({ piece }) {
  const key = JSON.stringify(piece);
  useEffect(() => { setCurrent(piece); return () => setCurrent(null); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
