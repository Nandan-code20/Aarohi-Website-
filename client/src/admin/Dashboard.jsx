import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../state.jsx';
import { downloadFile } from './download.js';
import { RecordSale } from './Sales.jsx';

// Admin dashboard (owner, 25 Nov 2026): first what needs attention today, then how Aarohi is doing in the chosen
// period compared with the one before. Counts and pieces only: no money on screen (prices are in the Excel report).
const PERIODS = [['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['year', 'This year']];
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const hoursText = (h) => (h === null ? 'No replies yet' : h < 1 ? 'under an hour' : h < 48 ? plural(Math.round(h), 'hour') : plural(Math.round(h / 24), 'day'));

function Change({ now, before }) {
  if (before === undefined || before === null) return null;
  const d = now - before;
  if (!before && !now) return <span className="dash-change">same as before</span>;
  return <span className="dash-change">{d === 0 ? 'same as the period before' : `${d > 0 ? 'up' : 'down'} ${Math.abs(d)} from ${before} in the period before`}</span>;
}
function Tile({ label, value, sub, children }) {
  return <div className="dash-tile"><span className="dash-label">{label}</span><strong className="dash-value">{value}</strong>{sub}{children}</div>;
}

// Grouped bars per day / week / month: pieces asked for in enquiries and pieces sold offline (same unit, one axis).
function PiecesChart({ series }) {
  const max = Math.max(1, ...series.flatMap((s) => [s.enquiry_pieces, s.sold_pieces]));
  return (
    <figure className="dash-chart" aria-labelledby="dash-chart-cap">
      <figcaption id="dash-chart-cap" className="dash-legend">
        <span><i className="key asked" aria-hidden="true" />Pieces asked for in enquiries</span>
        <span><i className="key sold" aria-hidden="true" />Pieces sold offline</span>
      </figcaption>
      <div className="dash-bars" aria-hidden="true">
        {series.map((s) => (
          <div className="dash-col" key={s.label} title={`${s.label}: ${plural(s.enquiry_pieces, 'piece')} asked for (${plural(s.enquiries, 'enquiry', 'enquiries')}), ${plural(s.sold_pieces, 'piece')} sold offline`}>
            <div className="dash-pair">
              <span className="dbar asked" style={{ height: `${(s.enquiry_pieces / max) * 100}%` }} />
              <span className="dbar sold" style={{ height: `${(s.sold_pieces / max) * 100}%` }} />
            </div>
            <span className="dash-x">{s.label}</span>
          </div>
        ))}
      </div>
      <div className="visually-hidden"><table><caption>Pieces asked for and sold offline</caption>
        <thead><tr><th>Period</th><th>Enquiries</th><th>Pieces asked for</th><th>Pieces sold offline</th></tr></thead>
        <tbody>{series.map((s) => <tr key={s.label}><td>{s.label}</td><td>{s.enquiries}</td><td>{s.enquiry_pieces}</td><td>{s.sold_pieces}</td></tr>)}</tbody>
      </table></div>
    </figure>
  );
}

// Top products: one bar per product, asked-for and sold segments side by side, numbers written out.
function TopProducts({ top }) {
  const max = Math.max(1, ...top.map((p) => p.total));
  return (
    <ol className="dash-top">
      {top.map((p) => (
        <li key={p.slug}>
          <span className="dash-top-name">{p.name}<span className="small soft"> · {p.category}</span></span>
          <span className="dash-top-bar" aria-hidden="true">
            {p.asked > 0 && <span className="dbar asked" style={{ width: `${(p.asked / max) * 100}%` }} />}
            {p.sold > 0 && <span className="dbar sold" style={{ width: `${(p.sold / max) * 100}%` }} />}
          </span>
          <span className="dash-top-num small">{plural(p.total, 'piece')}: {p.asked} asked for, {p.sold} sold</span>
        </li>
      ))}
    </ol>
  );
}

export default function Dashboard({ data, reload, goTo }) {
  const { notify, refreshAttention, user } = useApp();
  const [period, setPeriod] = useState('30');
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [recording, setRecording] = useState(false);
  const load = useCallback(() => api(`/admin/dashboard?period=${period}`).then((x) => { setD(x); setError(''); }).catch((e) => setError(e.message)), [period]);
  useEffect(() => { load(); refreshAttention(); }, [load, refreshAttention]);
  const after = () => { load(); reload(); refreshAttention(); };
  async function checked(ref) {
    try { await api(`/admin/sales/${ref}/checked`, { method: 'POST', body: {} }); notify('Marked as checked'); after(); } catch (e) { notify(e.message, 'bad'); }
  }
  const report = async () => {
    try { await downloadFile(`/api/admin/dashboard/report?period=${period}`, `Aarohi-report-${d ? `${d.period.from}-to-${d.period.to}` : period}.xlsx`); notify('Report downloaded'); }
    catch (e) { notify(e.message, 'bad'); }
  };

  if (error && !d) return <p className="err">{error}</p>;
  if (!d) return <p className="soft">Loading…</p>;
  const A = d.attention, E = d.enquiries, O = d.offline, I = d.inventory;
  const todo = [
    A.enquiries_waiting > 0 && { key: 'wait', text: `${plural(A.enquiries_waiting, 'enquiry', 'enquiries')} waiting more than ${A.follow_up_days} days for a reply`, tab: 'Enquiries', urgent: true },
    A.enquiries_new - A.enquiries_waiting > 0 && { key: 'new', text: `${plural(A.enquiries_new - A.enquiries_waiting, 'new enquiry', 'new enquiries')}`, tab: 'Enquiries' },
    A.bulk_new > 0 && { key: 'bulk', text: `${plural(A.bulk_new, 'new bulk / corporate request')}`, tab: 'Bulk requests' },
    A.custom_new > 0 && { key: 'custom', text: `${plural(A.custom_new, 'new custom-order request')}`, tab: 'Custom orders' },
    A.feedback_pending > 0 && { key: 'fb', text: `${plural(A.feedback_pending, 'feedback message')} to approve`, tab: 'Feedback' },
    A.out_of_stock > 0 && { key: 'out', text: `${plural(A.out_of_stock, 'piece')} out of stock`, tab: 'Low stock', urgent: true },
    A.low_stock > 0 && { key: 'low', text: `${plural(A.low_stock, 'piece')} running low (${A.low_threshold} or fewer)`, tab: 'Low stock' },
    A.no_photo.length > 0 && { key: 'photo', text: `${plural(A.no_photo.length, 'product')} without a photo: ${A.no_photo.join(', ')}`, tab: 'Products' },
  ].filter(Boolean);
  const st = E.statuses;

  return (
    <div className="dash">
      <div className="dash-head">
        <div className="opt-row" role="group" aria-label="Period">
          {PERIODS.map(([k, l]) => <button key={k} type="button" className="chip chip-sm" aria-pressed={period === k} onClick={() => setPeriod(k)}>{l}</button>)}
        </div>
        <div className="dash-actions">
          <button type="button" className="btn small" onClick={() => setRecording(!recording)} aria-expanded={recording} aria-controls="dash-sale">{recording ? 'Close the sale form' : 'Record an offline sale'}</button>
          <button type="button" className="btn quiet small" onClick={report}>Download Excel report</button>
        </div>
      </div>
      {recording && <div id="dash-sale"><RecordSale data={data} onSaved={after} idPrefix="ds" /></div>}

      <section className="panel" aria-labelledby="dash-att">
        <h2 id="dash-att" className="dash-h">Needs attention</h2>
        {todo.length === 0 && A.stock_warnings.length === 0 ? <p>Nothing needs attention right now.</p> : (
          <ul className="dash-todo">
            {A.stock_warnings.map((w) => (
              <li key={w.reference} className="urgent">
                <span>Stock was wrong for <strong>{w.description}</strong>: {w.sold} sold offline, only {w.in_stock} in stock. Count it and correct it in Products.</span>
                <button type="button" className="btn ghost small" onClick={() => checked(w.reference)}>Checked</button>
              </li>
            ))}
            {todo.map((t) => (
              <li key={t.key} className={t.urgent ? 'urgent' : undefined}><span>{t.text}</span>
                <button type="button" className="btn ghost small" onClick={() => goTo(t.tab)}>Open {t.tab}</button></li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel" aria-labelledby="dash-how">
        <h2 id="dash-how" className="dash-h">How Aarohi is doing <span className="soft">· {d.period.label}</span></h2>
        <div className="dash-tiles">
          <Tile label="Enquiries" value={E.count} sub={<Change now={E.count} before={E.prev_count} />} />
          <Tile label="Pieces asked for" value={E.pieces} sub={<Change now={E.pieces} before={E.prev_pieces} />} />
          <Tile label="Pieces sold offline" value={O.pieces} sub={<Change now={O.pieces} before={O.prev_pieces} />}>
            <span className="dash-change">{O.places.length ? `at ${plural(O.places.length, 'place')}` : 'none recorded'}</span></Tile>
          <Tile label="Usual reply time" value={hoursText(E.median_reply_hours)} sub={<span className="dash-change">{E.replied ? `half of ${plural(E.replied, 'reply', 'replies')} were faster` : 'from enquiry to first status change'}</span>} />
        </div>
        <ul className="dash-facts small">
          <li>WhatsApp {E.whatsapp} · e-mail {E.email}</li>
          <li>Without an account {E.without_account} · with an account {E.with_account}</li>
          <li>Now: {['New', 'Contacted', 'Confirmed', 'Completed', 'Cancelled'].map((k) => `${k} ${st[k] || 0}`).join(' · ')}</li>
          {O.places.length > 0 && <li>Offline: {O.places.slice(0, 5).map((p) => `${p.place} ${p.pieces}`).join(' · ')}</li>}
        </ul>
        <PiecesChart series={d.series} />
      </section>

      <section className="panel" aria-labelledby="dash-pop">
        <h2 id="dash-pop" className="dash-h">Popular products <span className="soft">· {d.period.label}</span></h2>
        {d.popular.top.length === 0 ? <p>No enquiries or offline sales in this period.</p> : <TopProducts top={d.popular.top} />}
        {d.popular.categories.length > 0 && <p className="small">By category: {d.popular.categories.map((c) => `${c.category} ${c.total}`).join(' · ')}</p>}
        {d.popular.not_asked.length > 0 && <p className="small soft">Not asked about or sold in this period: {d.popular.not_asked.join(', ')}.</p>}
      </section>

      <section className="panel" aria-labelledby="dash-inv">
        <h2 id="dash-inv" className="dash-h">Inventory</h2>
        <div className="dash-tiles">
          <Tile label="Pieces in stock" value={I.pieces} sub={<span className="dash-change">in {plural(I.variants, 'variant')}</span>} />
          <Tile label="Out of stock" value={I.out_of_stock} sub={<span className="dash-change">variants</span>} />
          <Tile label={`Running low (${I.low_threshold} or fewer)`} value={I.low} sub={<span className="dash-change">variants</span>} />
        </div>
        <div className="table-wrap"><table className="plain stack">
          <caption className="dash-cap">Stock by category</caption>
          <thead><tr><th>Category</th><th className="r">Pieces in stock</th><th className="r">Variants</th><th className="r">Out of stock</th></tr></thead>
          <tbody>{I.categories.map((c) => <tr key={c.category}><td data-label="Category">{c.category}</td><td className="r" data-label="Pieces in stock">{c.pieces}</td><td className="r" data-label="Variants">{c.variants}</td><td className="r" data-label="Out of stock">{c.out}</td></tr>)}</tbody>
        </table></div>
        {I.restock.length > 0 && (
          <div className="table-wrap"><table className="plain stack">
            <caption className="dash-cap">Restock first <span className="small soft">(demand = pieces asked for + sold offline in {d.period.label.toLowerCase()})</span></caption>
            <thead><tr><th>Piece</th><th>Product ID</th><th className="r">In stock</th><th className="r">Demand</th></tr></thead>
            <tbody>{I.restock.map((r) => <tr key={r.product_code} className={r.stock === 0 ? 'is-out' : undefined}><td data-label="Piece" className="wide">{r.name} — {r.details}</td><td data-label="Product ID" className="num">{r.product_code}</td>
              <td className="r" data-label="In stock">{r.stock}</td><td className="r" data-label="Demand">{r.demand}</td></tr>)}</tbody>
          </table></div>
        )}
      </section>

      <section className="panel" aria-labelledby="dash-req">
        <h2 id="dash-req" className="dash-h">Bulk and custom orders</h2>
        <ul className="dash-facts small">
          <li>Bulk / corporate: {Object.keys(d.requests.bulk).length ? Object.entries(d.requests.bulk).map(([k, n]) => `${k} ${n}`).join(' · ') : 'none yet'}</li>
          <li>Custom orders: {Object.keys(d.requests.custom).length ? Object.entries(d.requests.custom).map(([k, n]) => `${k} ${n}`).join(' · ') : 'none yet'}</li>
        </ul>
      </section>
      {user && user.staff_role === 'editor' && <p className="small soft">Buyers’ names and phone numbers from offline sales are shown to owners only.</p>}
    </div>
  );
}
