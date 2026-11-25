import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, rupees } from '../api.js';
import { useApp } from '../state.jsx';
import { downloadFile } from './download.js';

// Offline sales (stalls, events, walk-ins), owner 25 Nov 2026: recording one lowers the piece's stock at once;
// a sale above the stock is saved (stock goes to 0) and shown on the dashboard until someone presses "Checked";
// Undo puts the stock back. Buyers' names and phones are shown to owners only.
const today = () => new Date().toISOString().slice(0, 10);
const emptyLine = () => ({ product_code: '', quantity: '1', price_each: '' });
const fmtDay = (d) => new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

// Pieces that can be sold: every variant that is not deleted, grouped by product.
export function usePieces(data) {
  return useMemo(() => (data ? data.products.filter((p) => p.status !== 'deleted').flatMap((p) => p.variants.filter((v) => v.status !== 'deleted')
    .map((v) => ({ code: v.product_code, label: `${p.name} — ${v.details || v.name} (${v.product_code})`, price: v.price, stock: v.quantity }))) : []), [data]);
}

export function RecordSale({ data, places = [], onSaved, idPrefix = 'rs' }) {
  const { notify } = useApp();
  const pieces = usePieces(data);
  const byCode = useMemo(() => new Map(pieces.map((p) => [p.code, p])), [pieces]);
  const blank = { sold_on: today(), place: '', buyer_name: '', buyer_phone: '', note: '' };
  const [f, setF] = useState(blank);
  const [lines, setLines] = useState([emptyLine()]);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const id = (k) => `${idPrefix}-${k}`;
  const setLine = (i, patch) => setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  const choose = (i, code) => { const p = byCode.get(code); setLine(i, { product_code: code, price_each: p ? String(p.price) : '' }); };

  async function save(e) {
    e.preventDefault(); setErrors({}); setResult(null);
    const used = lines.filter((l) => l.product_code);
    if (!used.length) { setErrors({ lines: 'Choose at least one piece.' }); document.getElementById(id('piece-0'))?.focus(); return; }
    setBusy(true);
    try {
      const r = await api('/admin/sales', { method: 'POST', body: { ...f, lines: used.map((l) => ({ product_code: l.product_code, quantity: Number(l.quantity), price_each: l.price_each === '' ? null : Number(l.price_each) })) } });
      const n = r.sales.reduce((s, x) => s + x.quantity, 0);
      notify(`Sale recorded: ${n} ${n === 1 ? 'piece' : 'pieces'}. Stock updated.`);
      setResult(r); setLines([emptyLine()]); setF({ ...blank, sold_on: f.sold_on, place: f.place });   // same day and place for the next sale
      onSaved && onSaved(r);
    } catch (err) {
      const fe = {}; for (const x of (err.body && err.body.fields) || []) if (!fe[x.field]) fe[x.field] = x.message;
      setErrors(Object.keys(fe).length ? fe : { form: err.message });
    } finally { setBusy(false); }
  }
  const err = (k) => errors[k] && <span className="err" id={id(`${k}-err`)}>{errors[k]}</span>;
  const lineErr = (i, k) => errors[`lines.${i}.${k}`];

  return (
    <form className="panel sale-form" onSubmit={save} noValidate aria-labelledby={id('title')}>
      <h2 id={id('title')} style={{ fontSize: '1.375rem' }}>Record an offline sale</h2>
      <p className="small soft">For stalls, events and walk-ins. Saving lowers the stock of each piece straight away; a mistake can be undone in the Sales tab.</p>
      {(errors.form || errors.lines) && <div className="form-error" role="alert">{errors.form || errors.lines}</div>}
      <div className="grid2">
        <div className="field"><label htmlFor={id('date')}>Date sold</label>
          <input id={id('date')} type="date" max={today()} value={f.sold_on} onChange={(e) => setF({ ...f, sold_on: e.target.value })} aria-invalid={errors.sold_on ? 'true' : undefined} aria-describedby={errors.sold_on ? id('sold_on-err') : undefined} />{err('sold_on')}</div>
        <div className="field"><label htmlFor={id('place')}>Where (optional)</label>
          <input id={id('place')} list={id('places')} placeholder="e.g. Diwali mela, Malleswaram" value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} />
          <datalist id={id('places')}>{places.map((p) => <option key={p} value={p} />)}</datalist></div>
      </div>
      <fieldset className="sale-lines">
        <legend>Pieces sold</legend>
        {lines.map((l, i) => {
          const p = byCode.get(l.product_code);
          const over = p && Number(l.quantity) > p.stock;
          return (
            <div className="sale-line" key={i}>
              <div className="field sale-piece"><label htmlFor={id(`piece-${i}`)}>Piece {lines.length > 1 ? i + 1 : ''}</label>
                <select id={id(`piece-${i}`)} value={l.product_code} onChange={(e) => choose(i, e.target.value)} aria-invalid={lineErr(i, 'product_code') ? 'true' : undefined}>
                  <option value="">Choose…</option>
                  {pieces.map((x) => <option key={x.code} value={x.code}>{x.label} · {x.stock} in stock</option>)}
                </select>
                {lineErr(i, 'product_code') && <span className="err">{lineErr(i, 'product_code')}</span>}</div>
              <div className="field sale-qty"><label htmlFor={id(`qty-${i}`)}>How many</label>
                <input id={id(`qty-${i}`)} type="number" inputMode="numeric" min="1" value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} aria-invalid={lineErr(i, 'quantity') ? 'true' : undefined} />
                {lineErr(i, 'quantity') && <span className="err">{lineErr(i, 'quantity')}</span>}</div>
              <div className="field sale-price"><label htmlFor={id(`price-${i}`)}>Price each (₹)</label>
                <input id={id(`price-${i}`)} type="number" inputMode="numeric" min="0" value={l.price_each} onChange={(e) => setLine(i, { price_each: e.target.value })} /></div>
              {lines.length > 1 && <button type="button" className="link-btn small" onClick={() => setLines((ls) => ls.filter((_, k) => k !== i))} aria-label={`Remove piece ${i + 1}`}>Remove</button>}
              {over && <p className="small warn-line" role="status">Only {p.stock} in stock. The sale will still be saved, stock goes to 0, and the dashboard asks someone to check the stock count.</p>}
            </div>
          );
        })}
        <div><button type="button" className="btn ghost small" onClick={() => { setLines((ls) => [...ls, emptyLine()]); requestAnimationFrame(() => document.getElementById(id(`piece-${lines.length}`))?.focus()); }}>Add another piece</button></div>
      </fieldset>
      <div className="grid2">
        <div className="field"><label htmlFor={id('buyer')}>Buyer name (optional)</label><input id={id('buyer')} autoComplete="off" value={f.buyer_name} onChange={(e) => setF({ ...f, buyer_name: e.target.value })} /></div>
        <div className="field"><label htmlFor={id('phone')}>Buyer phone (optional)</label>
          <input id={id('phone')} type="tel" inputMode="tel" autoComplete="off" value={f.buyer_phone} onChange={(e) => setF({ ...f, buyer_phone: e.target.value })} aria-invalid={errors.buyer_phone ? 'true' : undefined} aria-describedby={errors.buyer_phone ? id('buyer_phone-err') : undefined} />{err('buyer_phone')}</div>
      </div>
      <div className="field"><label htmlFor={id('note')}>Note (optional)</label><input id={id('note')} placeholder="e.g. gift wrap, discounted for a small mark" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
      <div><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save sale'}</button></div>
      {result && result.warnings.length > 0 && (
        <div className="form-error" role="alert">
          <strong>Saved, but the stock count was wrong:</strong>
          {result.warnings.map((w) => <div key={w.reference}>{w.description}: {w.sold} sold, only {w.in_stock} in stock. Stock is now 0. Please count it and correct it in Products.</div>)}
        </div>
      )}
    </form>
  );
}

export default function Sales({ data, reload }) {
  const { notify, refreshAttention } = useApp();
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [place, setPlace] = useState('');
  const [confirm, setConfirm] = useState(null);   // reference waiting for the second "Undo" click
  const load = useCallback(() => {
    const q = new URLSearchParams(); if (from) q.set('from', from); if (to) q.set('to', to);
    return api(`/admin/sales?${q}`).then(setList).catch((e) => setError(e.message));
  }, [from, to]);
  useEffect(() => { load(); }, [load]);
  const after = () => { load(); reload(); refreshAttention(); };

  async function undo(s) {
    if (confirm !== s.reference) { setConfirm(s.reference); return; }
    setConfirm(null);
    try { await api(`/admin/sales/${s.reference}/undo`, { method: 'POST', body: {} }); notify(`${s.reference} undone; stock put back`); after(); }
    catch (e) { notify(e.message, 'bad'); }
  }
  const rows = list ? list.sales.filter((s) => !place || (s.place || '') === place) : [];
  const shownPieces = rows.filter((s) => !s.undone).reduce((n, s) => n + s.quantity, 0);

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <RecordSale data={data} places={list ? list.places : []} onSaved={after} idPrefix="rs" />
      <SalesImport onSaved={after} />
      <section className="panel" aria-labelledby="sales-list-title">
        <h2 id="sales-list-title" style={{ fontSize: '1.375rem' }}>Offline sales</h2>
        <div className="sales-filters">
          <div className="field"><label htmlFor="sf-from">From</label><input id="sf-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
          <div className="field"><label htmlFor="sf-to">To</label><input id="sf-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
          <div className="field"><label htmlFor="sf-place">Place</label>
            <select id="sf-place" value={place} onChange={(e) => setPlace(e.target.value)}><option value="">All places</option>{(list ? list.places : []).map((p) => <option key={p}>{p}</option>)}</select></div>
        </div>
        {error && <p className="err">{error}</p>}
        {!list ? <p className="soft">Loading…</p> : rows.length === 0 ? <p>No offline sales{from || to || place ? ' for these choices' : ' recorded yet'}.</p> : (
          <>
            <p className="small soft" role="status">{rows.length} {rows.length === 1 ? 'line' : 'lines'}, {shownPieces} {shownPieces === 1 ? 'piece' : 'pieces'} sold (undone sales not counted).</p>
            <div className="table-wrap"><table className="plain stack">
              <thead><tr><th>Date</th><th>Piece</th><th className="r">Qty</th><th>Place</th><th className="r">Price each</th>{list.owner && <th>Buyer</th>}<th>Note</th><th>Stock</th><th></th></tr></thead>
              <tbody>{rows.map((s) => (
                <tr key={s.reference} className={s.undone ? 'is-undone' : undefined}>
                  <td data-label="Date" className="small">{fmtDay(s.sold_on)}<div className="soft num">{s.reference}</div></td>
                  <td data-label="Piece" className="wide">{s.description}<div className="small soft num">{s.product_code}</div></td>
                  <td data-label="Qty" className="r">{s.quantity}</td>
                  <td data-label="Place" className="small">{s.place || '—'}</td>
                  <td data-label="Price each" className="r">{s.price_each === null ? '—' : rupees(s.price_each)}</td>
                  {list.owner && <td data-label="Buyer" className="small">{[s.buyer_name, s.buyer_phone].filter(Boolean).join(', ') || '—'}</td>}
                  <td data-label="Note" className="small">{s.note || '—'}</td>
                  <td data-label="Stock" className="small">{s.stock_before} → {s.stock_before - s.stock_taken}{s.stock_short > 0 && <div className="err">{s.stock_short} more sold than the stock showed</div>}</td>
                  <td data-label="">{s.undone ? <span className="small soft">Undone</span>
                    : <button type="button" className="btn ghost small" onClick={() => undo(s)} aria-label={confirm === s.reference ? `Undo? Click again to undo ${s.reference} and put the stock back` : `Undo ${s.reference}`}>{confirm === s.reference ? 'Undo? Click again' : 'Undo'}</button>}</td>
                </tr>
              ))}</tbody>
            </table></div>
          </>
        )}
      </section>
    </div>
  );
}

// Many sales at once from Excel (after a stall or an event): download the template, fill it in, upload, check, save.
function SalesImport({ onSaved }) {
  const { notify } = useApp();
  const [file, setFile] = useState(null);
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  async function pick(e) {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; setPlan(null);
    if (!f) return;
    if (f.size > 8 * 1024 * 1024) { notify('That file is too large.', 'bad'); return; }
    const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
    setFile({ name: f.name, data });
  }
  async function send(apply) {
    setBusy(true);
    try {
      const r = await api('/admin/sales/import', { method: 'POST', body: { data: file.data, apply } });
      if (apply) { notify(`${r.count} ${r.count === 1 ? 'sale' : 'sales'} saved from ${file.name}. Stock updated.`); setPlan({ ...plan, applied: true, warnings: r.warnings }); setFile(null); onSaved(); }
      else setPlan(r);
    } catch (e) { notify(e.message, 'bad'); } finally { setBusy(false); }
  }
  const tmpl = async () => { try { await downloadFile('/api/admin/sales/template', 'Aarohi-offline-sales-template.xlsx'); notify('Template downloaded'); } catch (e) { notify(e.message, 'bad'); } };
  return (
    <section className="panel" aria-labelledby="sales-xls-title">
      <h2 id="sales-xls-title" style={{ fontSize: '1.375rem' }}>Upload sales from Excel</h2>
      <p className="small">For many sales at once, e.g. after a stall: download the template, one row per piece, save and upload it here. You see every row before anything is saved.</p>
      <div><button type="button" className="btn quiet small" onClick={tmpl}>Download the template</button></div>
      <div className="field" style={{ maxWidth: 420 }}>
        <label htmlFor="sales-xls">Sales spreadsheet (.xlsx)</label>
        <input id="sales-xls" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={pick} />
      </div>
      {file && !plan && <div><button className="btn" type="button" disabled={busy} onClick={() => send(false)}>{busy ? 'Reading…' : `Check ${file.name}`}</button></div>}
      {plan && !plan.applied && (
        <div style={{ display: 'grid', gap: 12 }}>
          {plan.problems.length > 0 && <div className="form-error" role="alert"><strong>Fix these rows in the file, then upload it again (nothing is saved until every row is right):</strong>{plan.problems.map((x) => <div key={x}>{x}</div>)}</div>}
          {plan.rows.length > 0 && (
            <div className="table-wrap"><table className="plain stack">
              <thead><tr><th>Row</th><th>Date</th><th>Piece</th><th className="r">Qty</th><th>Place</th><th>Stock</th></tr></thead>
              <tbody>{plan.rows.map((r) => (
                <tr key={r.row}><td data-label="Row" className="num">{r.row}</td><td data-label="Date" className="small">{fmtDay(r.sold_on)}</td><td data-label="Piece" className="wide">{r.description}</td>
                  <td data-label="Qty" className="r">{r.quantity}</td><td data-label="Place" className="small">{r.place || '—'}</td>
                  <td data-label="Stock" className="small">{r.in_stock} → {Math.max(0, r.in_stock - r.quantity)}{r.short > 0 && <div className="err">{r.short} more than in stock</div>}</td></tr>
              ))}</tbody>
            </table></div>
          )}
          {plan.problems.length === 0 && plan.rows.length > 0 && <div><button className="btn" type="button" disabled={busy} onClick={() => send(true)}>{busy ? 'Saving…' : `Save ${plan.rows.length} ${plan.rows.length === 1 ? 'sale' : 'sales'}`}</button></div>}
        </div>
      )}
      {plan && plan.applied && plan.warnings && plan.warnings.length > 0 && (
        <div className="form-error" role="alert"><strong>Saved, but the stock count was wrong for:</strong>{plan.warnings.map((w) => <div key={w.reference}>{w.description}: {w.sold} sold, {w.in_stock} in stock.</div>)}</div>
      )}
    </section>
  );
}
