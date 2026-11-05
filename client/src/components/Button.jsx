import { forwardRef, useEffect, useRef, useState } from 'react';

// Button in the website.zip style.
//   <Button>Primary</Button>                      terracotta (default)
//   <Button variant="ghost" size="sm">…</Button>  outline / light / secondary / wa / em / danger
//   <Button onClick={async () => …}>Save</Button>
// If onClick returns a promise, the button shows a spinner and ignores further
// clicks until it finishes, then shows a tick for a moment (successTick, default on).
// `loading` forces the spinner from outside (for example while a form submits).
const VARIANT = { primary: 'btn-primary', ghost: 'btn-ghost', light: 'btn-light', secondary: 'secondary', wa: 'wa', em: 'em', danger: 'danger' };

const Button = forwardRef(function Button(
  { variant = 'primary', size, block, loading = false, successTick = true, busyLabel, className = '', onClick, disabled, children, type = 'button', ...rest },
  ref,
) {
  const [state, setState] = useState('idle'); // idle | busy | done
  const alive = useRef(true);
  const timer = useRef(null);
  useEffect(() => () => { alive.current = false; clearTimeout(timer.current); }, []);

  const busy = loading || state === 'busy';
  async function handle(e) {
    if (busy) { e.preventDefault(); return; }          // blocks double clicks
    const r = onClick && onClick(e);
    if (!r || typeof r.then !== 'function') return;
    setState('busy');
    try {
      await r;
      if (!alive.current) return;
      if (successTick) { setState('done'); timer.current = setTimeout(() => alive.current && setState('idle'), 1200); }
      else setState('idle');
    } catch {
      if (alive.current) setState('idle');   // the caller shows its own error message (notify)
    }
  }

  const cls = ['btn', VARIANT[variant] || '', size === 'sm' ? 'btn-sm' : '', block ? 'btn-block' : '', state === 'done' ? 'is-done' : '', className]
    .filter(Boolean).join(' ');
  return (
    <button ref={ref} type={type} className={cls} onClick={handle} disabled={disabled} aria-busy={busy || undefined} {...rest}>
      <span className="btn-label">{children}</span>
      <span className="btn-spin" aria-hidden="true" />
      <svg className="btn-tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      {busy && <span className="visually-hidden" role="status">{busyLabel || 'Working…'}</span>}
    </button>
  );
});

export default Button;
