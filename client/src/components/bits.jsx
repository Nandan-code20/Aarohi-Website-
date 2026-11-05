import { asset } from '../base.js';
import { rupees } from '../api.js';

export function Photo({ src, alt, eager, srcSet, sizes }) {
  if (!src) return <div className="no-photo">Photo coming soon</div>;
  return <img src={asset(src)} srcSet={srcSet} sizes={srcSet ? sizes : undefined} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" />;
}

export function Qty({ value, onChange, label = 'Quantity', min = 1, max = 999 }) {
  const set = (v) => onChange(Math.max(min, Math.min(max, Number.isFinite(v) ? v : min)));
  return (
    <div className="qty" role="group" aria-label={label}>
      <button type="button" onClick={() => set(value - 1)} disabled={value <= min} aria-label="Decrease quantity">−</button>
      <input type="number" inputMode="numeric" min={min} max={max} value={value} aria-label={label}
        onChange={(e) => set(parseInt(e.target.value, 10))} />
      <button type="button" onClick={() => set(value + 1)} disabled={value >= max} aria-label="Increase quantity">+</button>
    </div>
  );
}

export function priceRange(p) {
  return p.price_from === p.price_to ? rupees(p.price_from) : `From ${rupees(p.price_from)}`;
}

export function StockLabel({ status }) {
  const cls = status === 'Available' ? 'in' : 'made';
  return <span className={`stock ${cls}`}>{status}</span>;
}
