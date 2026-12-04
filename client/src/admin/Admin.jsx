import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api, rupees } from '../api.js';
import { BASE } from '../base.js';
import { saveFile } from '../catalogue/save.js';
import { useApp } from '../state.jsx';
import { ChangePassword } from '../pages/Auth.jsx';
import { downloadFile } from './download.js';
import PhotoCrop, { PHOTO_GUIDE } from './PhotoCrop.jsx';
import Dashboard from './Dashboard.jsx';
import Sales from './Sales.jsx';
import { ENQUIRY_REPLY } from '../content/site.js';

const TABS = ['Dashboard', 'Products', 'Add', 'Enquiries', 'Sales', 'Bulk requests', 'Custom orders', 'Feedback', 'Spreadsheet', 'Low stock', 'Customers', 'Team', 'Change log'];
const OWNER_TABS = ['Customers', 'Team'];   // editors do not see these
const fmt = (s) => (s ? new Date(s).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '');

export default function Admin() {
  const { user, notify, loadProducts, logout, attention, refreshAttention } = useApp();
  const nav = useNavigate();
  const leaving = useRef(false);   // logged out here: go home, not to the login page (router 7 navigates a moment later)
  const [tab, setTab] = useState('Dashboard');   // owner, 25 Nov 2026: the dashboard opens first
  const [data, setData] = useState(null);
  const [codes, setCodes] = useState([]);

  const reload = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([api('/admin/products?include_deleted=1'), api('/admin/sku-codes')]);
      setData(p); setCodes(c.codes); loadProducts();
    } catch (e) { notify(e.message, 'bad'); }
  }, [notify, loadProducts]);
  useEffect(() => { if (user && user.role === 'admin' && !user.must_change_password) reload(); }, [user, reload]);

  if (user === undefined) return <div className="wrap page-head"><p className="soft">Loading…</p></div>;
  if (!user) return <Navigate to={leaving.current ? '/' : '/login?next=/admin'} replace />;
  if (user.role !== 'admin') return <div className="wrap page-head"><h1 style={{ fontSize: 'var(--size-section)' }}>Admins only</h1><p>This page is for the Aarohi team.</p></div>;
  if (user.must_change_password) return <div className="wrap page-head"><ChangePassword forced /></div>;

  return (
    <div className="wrap admin">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'end', gap: 16 }}>
        <h1 style={{ fontSize: 'var(--size-section)' }}>Admin</h1>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16 }}>
          {data && <p className="small soft">Next Product ID: <strong className="num">{data.next_product_code}</strong></p>}
          <button type="button" className="btn ghost small" onClick={async () => { leaving.current = true; await logout(); nav('/', { replace: true }); }}>Log out</button>
        </div>
      </div>
      <div className="admin-tabs" role="tablist" aria-label="Admin sections">
        {TABS.filter((t) => user.staff_role !== 'editor' || !OWNER_TABS.includes(t)).map((t) => {
          const n = t === 'Dashboard' && attention ? attention.total : 0;
          return <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); refreshAttention(); }}
            aria-label={n ? `${t}, ${n} ${n === 1 ? 'thing needs' : 'things need'} attention` : undefined}>{t}{n > 0 && <span className="count-badge" aria-hidden="true">{n}</span>}</button>;
        })}
      </div>
      <div role="tabpanel">
        {tab === 'Dashboard' && <Dashboard data={data} reload={reload} goTo={setTab} />}
        {tab === 'Sales' && <Sales data={data} reload={reload} />}
        {tab === 'Products' && <Products data={data} reload={reload} />}
        {tab === 'Add' && <Add data={data} codes={codes} reload={reload} />}
        {tab === 'Enquiries' && <Enquiries />}
        {tab === 'Bulk requests' && <BulkRequests />}
        {tab === 'Custom orders' && <CustomOrders />}
        {tab === 'Feedback' && <FeedbackAdmin products={data ? data.products : []} />}
        {tab === 'Spreadsheet' && <Spreadsheet reload={reload} owner={user.staff_role !== 'editor'} />}
        {tab === 'Team' && <Team me={user} />}
        {tab === 'Low stock' && <LowStock />}
        {tab === 'Customers' && <Customers />}
        {tab === 'Change log' && <ChangeLog />}
      </div>
    </div>
  );
}

function StatusActions({ status, base, reload, label }) {
  const { notify } = useApp();
  const [confirm, setConfirm] = useState(false);
  const act = async (a) => {
    const done = { publish: 'published', unpublish: 'unpublished', archive: 'archived', restore: 'restored as draft', delete: 'deleted' }[a];
    try { await api(`${base}/${a}`, { method: 'POST' }); notify(`${label} ${done}`); reload(); }
    catch (e) { notify(e.message, 'bad'); } finally { setConfirm(false); }
  };
  if (status === 'deleted') return <span className="small soft">Deleted (record kept)</span>;
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 8 }}>
      {status === 'draft' && <button className="link-btn small" onClick={() => act('publish')}>Publish</button>}
      {status === 'published' && <button className="link-btn small" onClick={() => act('unpublish')}>Unpublish</button>}
      {status !== 'archived' && <button className="link-btn small" onClick={() => act('archive')}>Archive</button>}
      {status === 'archived' && <button className="link-btn small" onClick={() => act('restore')}>Restore</button>}
      {confirm ? <><button className="link-btn small" style={{ color: 'var(--error)' }} onClick={() => act('delete')}>Confirm delete</button>
        <button className="link-btn small" onClick={() => setConfirm(false)}>Keep</button></>
        : <button className="link-btn small" onClick={() => setConfirm(true)}>Delete</button>}
    </span>
  );
}

// Upload / replace / remove a photo. The server converts it to WebP (max 1600 px).
// Every product photo goes through the square crop window (owner, 4 Dec 2026): pick → zoom / position → saved at
// 1600 × 1600 px (the server makes every photo that size too).
function PhotoControl({ photo, endpoint, label, reload }) {
  const { notify } = useApp();
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null);
  const id = `ph-${endpoint.replace(/\W/g, '')}`;
  function pick(e) {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { notify('Choose a JPEG, PNG or WebP photo.', 'bad'); return; }
    if (f.size > 10 * 1024 * 1024) { notify('Photos can be up to 10 MB. Choose a smaller file.', 'bad'); return; }
    setFile(f);
  }
  async function upload(data) {
    setBusy(true);
    try { await api(endpoint, { method: 'POST', body: { data } }); notify(`Photo saved for ${label}`); setFile(null); reload(); }
    catch (err) { notify(err.message, 'bad'); } finally { setBusy(false); }
  }
  async function remove() {
    try { await api(endpoint, { method: 'POST', body: { remove: true } }); notify(`Photo removed from ${label}`); reload(); } catch (err) { notify(err.message, 'bad'); }
  }
  return (
    <div className="photo-ctl">
      {photo ? <img src={photo} alt="" width="56" height="56" /> : <span className="photo-none">No photo</span>}
      <span style={{ display: 'grid', gap: 2 }}>
        <label htmlFor={id} className="link-btn small" style={{ cursor: 'pointer' }}>{busy ? 'Uploading…' : photo ? 'Replace' : 'Upload'}</label>
        <input id={id} type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} className="visually-hidden" disabled={busy} title={PHOTO_GUIDE} />
        {photo && <button type="button" className="link-btn small" onClick={remove}>Remove</button>}
      </span>
      {file && <PhotoCrop file={file} title={label} onCancel={() => setFile(null)} onDone={upload} />}
    </div>
  );
}

// Product description: shown on the product page and in the generated catalogue.
function DescriptionEdit({ p, reload }) {
  const { notify } = useApp();
  const [text, setText] = useState(p.short_description || '');
  useEffect(() => setText(p.short_description || ''), [p.short_description]);
  const dirty = text !== (p.short_description || '');
  const save = async () => {
    try { await api(`/admin/products/${p.slug}`, { method: 'PATCH', body: { short_description: text } }); notify(`Description saved for ${p.name}`); reload(); }
    catch (e) { notify(e.message, 'bad'); }
  };
  return (
    <div className="field" style={{ marginBottom: 8 }}>
      <label htmlFor={`d-${p.slug}`} className="small">Description (product page and catalogue)</label>
      <textarea id={`d-${p.slug}`} rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
      {dirty && <div><button className="btn small" type="button" onClick={save}>Save description</button></div>}
    </div>
  );
}

// Front-page slideshow: position 1, 2, 3… (0 = not in the slideshow). Needs a cover photo.
function FeaturedEdit({ p, reload }) {
  const { notify } = useApp();
  const [n, setN] = useState(p.featured || 0);
  useEffect(() => setN(p.featured || 0), [p.featured]);
  const save = async () => {
    try { await api(`/admin/products/${p.slug}`, { method: 'PATCH', body: { featured: Number(n) || 0 } }); notify(Number(n) ? `${p.name}: slideshow position ${n}` : `${p.name} removed from the slideshow`); reload(); }
    catch (e) { notify(e.message, 'bad'); }
  };
  return (
    <div className="featured-edit">
      <label htmlFor={`f-${p.slug}`} className="small">Front-page slideshow position (0 = not shown)</label>
      <input id={`f-${p.slug}`} className="cell" type="number" min="0" max="99" value={n} onChange={(e) => setN(e.target.value)} />
      {Number(n) !== (p.featured || 0) && <button className="btn small" type="button" onClick={save}>Save</button>}
      {Number(n) > 0 && !p.photo && <span className="small" style={{ color: 'var(--warn)' }}>Needs a cover photo to appear</span>}
    </div>
  );
}

// Occasion tags power the "shop by occasion" filter on the home page.
const OCCASION_SUGGESTIONS = ['Diwali', 'Wedding gifts', 'Office and corporate', 'Birthday', 'Housewarming', 'For her', 'For him', 'For students', 'Travel'];
function OccasionsEdit({ p, reload }) {
  const { notify } = useApp();
  const cur = (p.occasions || []).join(', ');
  const [text, setText] = useState(cur);
  useEffect(() => setText(cur), [cur]);
  const save = async () => {
    const occasions = [...new Set(text.split(',').map((x) => x.trim()).filter((x) => x.length >= 2))];
    try { await api(`/admin/products/${p.slug}`, { method: 'PATCH', body: { occasions } }); notify(`Occasions saved for ${p.name}`); reload(); } catch (e) { notify(e.message, 'bad'); }
  };
  return (
    <div className="featured-edit">
      <label htmlFor={`o-${p.slug}`} className="small">Occasions (comma-separated, for the home-page filter)</label>
      <input id={`o-${p.slug}`} list="occasion-list" className="occ-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Diwali, Office and corporate" />
      <datalist id="occasion-list">{OCCASION_SUGGESTIONS.map((o) => <option key={o} value={o} />)}</datalist>
      {text !== cur && <button className="btn small" type="button" onClick={save}>Save</button>}
    </div>
  );
}

function VariantRow({ v, reload }) {
  const { notify } = useApp();
  const [price, setPrice] = useState(v.price);
  const [qty, setQty] = useState(v.quantity);
  const curFabric = (v.fabrics || []).join(', '), curColours = (v.colours || []).join(', ');
  const [fabric, setFabric] = useState(curFabric);
  const [colours, setColours] = useState(curColours);
  useEffect(() => { setPrice(v.price); setQty(v.quantity); setFabric(curFabric); setColours(curColours); }, [v.price, v.quantity, curFabric, curColours]);
  const dirty = Number(price) !== v.price || Number(qty) !== v.quantity || fabric.trim() !== curFabric || colours.trim() !== curColours;
  const save = async () => {
    try { await api(`/admin/variants/${v.product_code}`, { method: 'PATCH', body: { price: Number(price), quantity: Number(qty), fabric, colours } }); notify(`${v.product_code} saved`); reload(); }
    catch (e) { notify(e.message, 'bad'); }
  };
  return (
    <tr>
      <td className="num" data-label="ID">{v.product_code}</td>
      <td className="num small" data-label="SKU">{v.sku}</td>
      <td data-label="Variant" className="wide">{v.details}{Object.keys(v.options).length > 0 && <div className="small soft">{Object.entries(v.options).map(([k, x]) => `${k}: ${x}`).join(' · ')}</div>}</td>
      <td className="r" data-label="Price ₹"><label className="visually-hidden" htmlFor={`p-${v.product_code}`}>Price</label>
        <input id={`p-${v.product_code}`} className="cell" type="number" min="0" value={price} onChange={(e) => setPrice(e.target.value)} disabled={v.status === 'deleted'} /></td>
      <td className="r" data-label="Stock"><label className="visually-hidden" htmlFor={`q-${v.product_code}`}>Stock</label>
        <input id={`q-${v.product_code}`} className="cell" type="number" min="0" value={qty} onChange={(e) => setQty(e.target.value)} disabled={v.status === 'deleted'} />
        {v.low_stock && v.status !== 'deleted' && <div><span className="badge low">Low</span></div>}</td>
      <td data-label="Fabric · Colour" className="wide tags-cell">
        <label className="small" htmlFor={`f-${v.product_code}`}>Fabric</label>
        <input id={`f-${v.product_code}`} list="fabric-list" value={fabric} onChange={(e) => setFabric(e.target.value)} disabled={v.status === 'deleted'} placeholder="e.g. Cotton, Zari" />
        <label className="small" htmlFor={`c-${v.product_code}`}>Colour</label>
        <input id={`c-${v.product_code}`} list="colour-list" value={colours} onChange={(e) => setColours(e.target.value)} disabled={v.status === 'deleted'} placeholder="e.g. Red, Gold" /></td>
      <td data-label="Status"><span className={`badge ${v.status}`}>{v.status}</span></td>
      <td data-label="Photo">{v.status !== 'deleted' && <PhotoControl photo={v.photo} endpoint={`/admin/variants/${v.product_code}/photo`} label={v.product_code} reload={reload} />}</td>
      <td data-label="Actions" className="wide actions-cell">
        {dirty && <button className="btn small" onClick={save} style={{ marginBottom: 6 }}>Save</button>}
        <div><StatusActions status={v.status} base={`/admin/variants/${v.product_code}`} reload={reload} label={v.product_code} /></div>
        <div className="small soft">{v.updated_by ? `by ${v.updated_by}` : ''}</div>
      </td>
    </tr>
  );
}

// Suggestions for the Fabric / Colour boxes: every value already used, so the same word is reused (one filter, not two).
const usedTags = (products, key) => [...new Set(products.flatMap((p) => p.variants.flatMap((v) => v[key] || [])))].sort();
function TagLists({ products }) {
  return (<>
    <datalist id="fabric-list">{usedTags(products, 'fabrics').map((x) => <option key={x} value={x} />)}</datalist>
    <datalist id="colour-list">{usedTags(products, 'colours').map((x) => <option key={x} value={x} />)}</datalist>
  </>);
}

function Products({ data, reload }) {
  const [q, setQ] = useState('');
  const [showDeleted, setShowDeleted] = useState(false);
  if (!data) return <p className="soft">Loading…</p>;
  const term = q.trim().toLowerCase();
  const list = data.products.filter((p) => (showDeleted || p.status !== 'deleted') &&
    (!term || [p.name, p.category, ...p.variants.flatMap((v) => [v.product_code, v.sku, v.details])].join(' ').toLowerCase().includes(term)));
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
        <div className="search"><label htmlFor="aq" className="visually-hidden">Search products</label>
          <input id="aq" type="search" placeholder="Search name, ID or SKU" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <label className="small"><input type="checkbox" checked={showDeleted} onChange={(e) => setShowDeleted(e.target.checked)} /> Show deleted</label>
      </div>
      <p className="photo-guide small" role="note"><strong>Photos:</strong> {PHOTO_GUIDE}</p>
      <p className="small soft">Fabric and Colour (comma-separated) feed the Fabric and Colour filters on the home page. Use the same words each time — the boxes suggest the ones already used. You can also fill them in Excel (Spreadsheet tab).</p>
      <TagLists products={data.products} />
      {list.map((p) => (
        <section key={p.slug}>
          <div className="group-title">
            <h2 style={{ fontSize: '1.375rem' }}>{p.name}</h2>
            <span className={`badge ${p.status}`}>{p.status}</span>
            <span className="small soft">{p.category}{p.subcategory ? ` › ${p.subcategory}` : ''} · SKU prefix {p.sku_prefix}</span>
            <StatusActions status={p.status} base={`/admin/products/${p.slug}`} reload={reload} label={p.name} />
          </div>
          {p.status !== 'deleted' && <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <span className="small soft">Cover photo (shown on the home page and in the catalogue; with the variants' own photos it makes the front-page slideshow collage):</span>
            <PhotoControl photo={p.photo} endpoint={`/admin/products/${p.slug}/photo`} label={p.name} reload={reload} />
          </div>}
          {p.status !== 'deleted' && <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <span className="small soft">Single-piece photo (one piece on its own, for the small picture beside the front-page slideshow; without it a close-up of the cover photo is used):</span>
            <PhotoControl photo={p.single_photo} endpoint={`/admin/products/${p.slug}/single-photo`} label={`${p.name} (single piece)`} reload={reload} />
          </div>}
          {p.status !== 'deleted' && <DescriptionEdit p={p} reload={reload} />}
          {p.status !== 'deleted' && <FeaturedEdit p={p} reload={reload} />}
          {p.status !== 'deleted' && <OccasionsEdit p={p} reload={reload} />}
          <div className="table-wrap">
            <table className="plain stack">
              <thead><tr><th>ID</th><th>SKU</th><th>Variant</th><th className="r">Price ₹</th><th className="r">Stock</th><th>Fabric · Colour</th><th>Status</th><th>Photo</th><th>Actions</th></tr></thead>
              <tbody>{p.variants.filter((v) => showDeleted || v.status !== 'deleted').map((v) => <VariantRow key={v.product_code} v={v} reload={reload} />)}</tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}

function Add({ data, codes, reload }) {
  const { notify } = useApp();
  const products = data ? data.products.filter((p) => p.status !== 'deleted') : [];
  const designs = codes.filter((c) => c.kind === 'design');
  const mods = codes.filter((c) => c.kind === 'modifier');
  const types = codes.filter((c) => c.kind === 'type');
  const [v, setV] = useState({ product: '', details: '', options: {}, design_code: '', modifiers: ['', ''], price: '', quantity: '10', fabric: '', colours: '', status: 'draft' });
  const [preview, setPreview] = useState(null);
  const prod = products.find((p) => p.slug === v.product);
  const mods2 = v.modifiers.filter(Boolean);

  useEffect(() => {
    if (!v.product || !v.design_code) { setPreview(null); return; }
    const t = setTimeout(() => api(`/admin/next-ids?product=${v.product}&design=${v.design_code}&modifiers=${mods2.join(',')}`).then(setPreview).catch(() => setPreview(null)), 150);
    return () => clearTimeout(t);
  }, [v.product, v.design_code, mods2.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const optionValues = useMemo(() => {
    const out = {};
    if (prod) for (const a of prod.option_axes) out[a] = [...new Set(prod.variants.map((x) => x.options[a]).filter(Boolean))];
    return out;
  }, [prod]);

  async function addVariant(e) {
    e.preventDefault();
    try {
      const options = Object.fromEntries(Object.entries(v.options).filter(([, x]) => x && x.trim()));
      const r = await api(`/admin/products/${v.product}/variants`, { method: 'POST', body: {
        details: v.details, options, design_code: v.design_code, modifier_codes: mods2, price: Number(v.price), quantity: Number(v.quantity), fabric: v.fabric, colours: v.colours, status: v.status } });
      notify(`Added ${r.variant.product_code} · ${r.variant.sku}`);
      setV({ ...v, details: '', options: {}, price: '', fabric: '', colours: '' }); reload();
    } catch (err) { notify(err.message, 'bad'); }
  }

  const [p, setP] = useState({ name: '', category: '', subcategory: '', type: '', modifier: '', option_axes: 'design', status: 'draft' });
  async function addProduct(e) {
    e.preventDefault();
    try {
      const r = await api('/admin/products', { method: 'POST', body: { name: p.name, category: p.category, subcategory: p.subcategory || null,
        sku_prefix: [p.type, p.modifier].filter(Boolean).join('-'), option_axes: p.option_axes.split(',').map((s) => s.trim()).filter(Boolean), status: p.status } });
      notify(`Product “${r.product.name}” created. Now add its first variant.`); setP({ ...p, name: '' });
      // owner, 21 Nov 2026: go straight on to its first variant — the new product is chosen in "Add a variant" (once
      // the list has it), that form is brought into view and the cursor waits in its first box
      await reload();
      setV((x) => ({ ...x, product: r.product.slug, options: {} }));
      requestAnimationFrame(() => {
        document.getElementById('add-variant')?.scrollIntoView({ block: 'start', behavior: 'instant' });   // admin: no smooth scroll
        document.getElementById('vd')?.focus({ preventScroll: true });
      });
    } catch (err) { notify(err.message, 'bad'); }
  }

  const [c, setC] = useState({ kind: 'design', code: '', label: '' });
  async function addCode(e) {
    e.preventDefault();
    try { await api('/admin/sku-codes', { method: 'POST', body: c }); notify(`Code ${c.code.toUpperCase()} added`); setC({ ...c, code: '', label: '' }); reload(); }
    catch (err) { notify(err.message, 'bad'); }
  }
  const categories = [...new Set(products.map((x) => x.category))];

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {/* owner, 21 Nov 2026: first the product, then its variants */}
      <form className="panel" onSubmit={addProduct}>
        <h2 style={{ fontSize: '1.375rem' }}>Add a new product</h2>
        <div className="grid2">
          <div className="field"><label htmlFor="pn">Name</label><input id="pn" required value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></div>
          <div className="field"><label htmlFor="pc">Category</label><input id="pc" required list="pcl" value={p.category} onChange={(e) => setP({ ...p, category: e.target.value })} />
            <datalist id="pcl">{categories.map((x) => <option key={x} value={x} />)}</datalist></div>
          <div className="field"><label htmlFor="ps">Subcategory</label><input id="ps" value={p.subcategory} onChange={(e) => setP({ ...p, subcategory: e.target.value })} /></div>
          <div className="field"><label htmlFor="pt">Product type code</label><select id="pt" required value={p.type} onChange={(e) => setP({ ...p, type: e.target.value })}>
            <option value="">Choose…</option>{types.map((x) => <option key={x.code} value={x.code}>{x.code} — {x.label}</option>)}</select></div>
          <div className="field"><label htmlFor="pm">Sub-type code (optional)</label><select id="pm" value={p.modifier} onChange={(e) => setP({ ...p, modifier: e.target.value })}>
            <option value="">None</option>{mods.map((x) => <option key={x.code} value={x.code}>{x.code} — {x.label}</option>)}</select></div>
          <div className="field"><label htmlFor="pa">Options customers choose</label><input id="pa" value={p.option_axes} onChange={(e) => setP({ ...p, option_axes: e.target.value })} aria-describedby="pa-h" />
            <span className="help" id="pa-h">Comma-separated, in order: e.g. size, design, style</span></div>
        </div>
        <div><button className="btn secondary">Create product</button></div>
      </form>

      <form className="panel" id="add-variant" onSubmit={addVariant}>
        <h2 style={{ fontSize: '1.375rem' }}>Add a variant</h2>
        {prod && prod.variants.length === 0 && <p className="form-ok" role="status">Adding the first variant of <strong>{prod.name}</strong>.</p>}
        {data && <TagLists products={data.products} />}
        <p className="small">The Product ID and SKU are created automatically when you save.</p>
        <div className="grid2">
          <div className="field"><label htmlFor="vp">Product</label>
            <select id="vp" required value={v.product} onChange={(e) => setV({ ...v, product: e.target.value, options: {} })}>
              <option value="">Choose…</option>{products.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}</select></div>
          <div className="field"><label htmlFor="vd">Variant name shown to customers</label>
            <input id="vd" required value={v.details} onChange={(e) => setV({ ...v, details: e.target.value })} placeholder="e.g. Zari edition" /></div>
          {prod && prod.option_axes.map((a) => (
            <div className="field" key={a}><label htmlFor={`vo-${a}`}>{a[0].toUpperCase() + a.slice(1)}</label>
              <input id={`vo-${a}`} list={`vl-${a}`} value={v.options[a] || ''} onChange={(e) => setV({ ...v, options: { ...v.options, [a]: e.target.value } })} />
              <datalist id={`vl-${a}`}>{(optionValues[a] || []).map((x) => <option key={x} value={x} />)}</datalist></div>
          ))}
          <div className="field"><label htmlFor="vdc">Design code (SKU)</label>
            <select id="vdc" required value={v.design_code} onChange={(e) => setV({ ...v, design_code: e.target.value })}>
              <option value="">Choose…</option>{designs.map((x) => <option key={x.code} value={x.code}>{x.code} — {x.label}</option>)}</select></div>
          {[0, 1].map((i) => (
            <div className="field" key={i}><label htmlFor={`vm${i}`}>Modifier code {i + 1} (optional)</label>
              <select id={`vm${i}`} value={v.modifiers[i]} onChange={(e) => { const m = [...v.modifiers]; m[i] = e.target.value; setV({ ...v, modifiers: m }); }}>
                <option value="">None</option>{mods.map((x) => <option key={x.code} value={x.code}>{x.code} — {x.label}</option>)}</select></div>
          ))}
          <div className="field"><label htmlFor="vpr">Price (₹)</label><input id="vpr" required type="number" min="0" value={v.price} onChange={(e) => setV({ ...v, price: e.target.value })} /></div>
          <div className="field"><label htmlFor="vq">Stock</label><input id="vq" required type="number" min="0" value={v.quantity} onChange={(e) => setV({ ...v, quantity: e.target.value })} /></div>
          <div className="field"><label htmlFor="vf">Fabric (optional)</label><input id="vf" list="fabric-list" value={v.fabric} onChange={(e) => setV({ ...v, fabric: e.target.value })} placeholder="e.g. Cotton, Zari" aria-describedby="vf-h" />
            <span className="help" id="vf-h">Comma-separated. Used by the Fabric filter on the home page.</span></div>
          <div className="field"><label htmlFor="vc">Colour (optional)</label><input id="vc" list="colour-list" value={v.colours} onChange={(e) => setV({ ...v, colours: e.target.value })} placeholder="e.g. Red, Gold" aria-describedby="vc-h" />
            <span className="help" id="vc-h">Comma-separated. Used by the Colour filter on the home page.</span></div>
          <div className="field"><label htmlFor="vs">Status</label><select id="vs" value={v.status} onChange={(e) => setV({ ...v, status: e.target.value })}>
            <option value="draft">Draft (hidden)</option><option value="published">Published</option></select></div>
        </div>
        <p aria-live="polite">{preview ? <>Will be saved as <strong className="num">{preview.next_product_code}</strong> · SKU <strong className="num">{preview.sku_preview}</strong></> : <span className="soft small">Choose a product and design code to see the ID and SKU.</span>}</p>
        <div><button className="btn">Add variant</button></div>
      </form>

      <form className="panel" onSubmit={addCode}>
        <h2 style={{ fontSize: '1.375rem' }}>Add an SKU code</h2>
        <div className="grid2">
          <div className="field"><label htmlFor="ck">Kind</label><select id="ck" value={c.kind} onChange={(e) => setC({ ...c, kind: e.target.value })}>
            <option value="design">Design</option><option value="modifier">Modifier / sub-type</option><option value="type">Product type</option></select></div>
          <div className="field"><label htmlFor="cc">Code</label><input id="cc" required maxLength={6} value={c.code} onChange={(e) => setC({ ...c, code: e.target.value.toUpperCase() })} aria-describedby="cc-h" />
            <span className="help" id="cc-h">1–6 capital letters or digits</span></div>
          <div className="field"><label htmlFor="cl">Meaning</label><input id="cl" required value={c.label} onChange={(e) => setC({ ...c, label: e.target.value })} /></div>
        </div>
        <div><button className="btn quiet">Add code</button></div>
      </form>
    </div>
  );
}

function useLoad(path) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const load = useCallback(() => api(path).then(setD).catch((e) => setErr(e.message)), [path]);
  useEffect(() => { load(); }, [load]);
  return [d, err, load];
}

// Enquiries: status, the team's notes, a ready-made WhatsApp reply, and "waiting for a reply" (still New after
// ENQUIRY_FOLLOW_UP_DAYS days, set on the server).
const waUrl = (mobile, text) => `https://wa.me/${String(mobile).replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
const daysAgo = (s) => Math.floor((Date.now() - Date.parse(s)) / 864e5);
function Enquiries() {
  const { notify } = useApp();
  const [d, err, load] = useLoad('/admin/enquiries');
  const [show, setShow] = useState('all');
  if (err) return <p>{err}</p>;
  if (!d) return <p className="soft">Loading…</p>;
  if (!d.enquiries.length) return <p>No enquiries yet.</p>;
  const save = async (ref, body, done) => {
    try { await api(`/admin/enquiries/${ref}`, { method: 'PATCH', body }); notify(done); load(); return true; }
    catch (e) { notify(e.message, 'bad'); return false; }
  };
  // Opening the reply counts as contacting the customer: a New enquiry becomes Contacted (can be changed back).
  const replied = (e) => { if (e.status === 'New') save(e.reference, { status: 'Contacted' }, `${e.reference}: marked Contacted. Change it back if you did not send the message.`); };
  const list = show === 'waiting' ? d.enquiries.filter((e) => e.waiting) : d.enquiries;
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="opt-row" role="group" aria-label="Show">
        <button type="button" className="chip chip-sm" aria-pressed={show === 'all'} onClick={() => setShow('all')}>All ({d.enquiries.length})</button>
        <button type="button" className="chip chip-sm" aria-pressed={show === 'waiting'} onClick={() => setShow('waiting')}>Waiting for a reply ({d.waiting_count})</button>
      </div>
      <p className="small soft" role="status">{d.waiting_count
        ? `${d.waiting_count} ${d.waiting_count === 1 ? 'enquiry is' : 'enquiries are'} still New after ${d.follow_up_days} days. Reply on WhatsApp, or set the status once you have answered.`
        : `Every enquiry older than ${d.follow_up_days} days has an answer.`}</p>
      {list.length === 0 ? <p>Nothing is waiting for a reply.</p> : (
      <div className="table-wrap"><table className="plain stack">
        <thead><tr><th>Reference</th><th>Date</th><th>Customer</th><th>Items</th><th className="r">Estimated total</th><th>Via</th><th>Status</th><th>Team notes</th></tr></thead>
        <tbody>{list.map((e) => (
          <tr key={e.reference}>
            <td className="num" data-label="Reference">{e.reference}</td>
            <td className="small" data-label="Date">{fmt(e.created_at)}{e.waiting && <div className="err">Waiting {daysAgo(e.created_at)} days</div>}</td>
            <td data-label="Customer" className="wide">{e.customer_name}{!e.user_id && <span className="small soft"> (no account)</span>}
              {e.customer_email && <div className="small"><a href={`mailto:${e.customer_email}`}>{e.customer_email}</a></div>}
              {e.customer_mobile && <div className="small">{e.customer_mobile}</div>}
              {e.customer_mobile && <a className="btn small" style={{ marginTop: 8 }} href={waUrl(e.customer_mobile, ENQUIRY_REPLY(e, rupees))} target="_blank" rel="noopener"
                onClick={() => replied(e)} aria-label={`Reply to ${e.customer_name} on WhatsApp (${e.reference})`}>Reply on WhatsApp</a>}</td>
            <td data-label="Items" className="wide">{e.lines.map((l) => <div key={l.sku} className="small">{l.quantity} × {l.description} ({l.sku}) = {rupees(l.line_total)}</div>)}</td>
            <td className="r" data-label="Estimated total">{rupees(e.estimated_total)}</td><td data-label="Via">{e.channel === 'whatsapp' ? 'WhatsApp' : 'E-mail'}</td>
            <td data-label="Status"><label className="visually-hidden" htmlFor={`st-${e.reference}`}>Status</label>
              <select id={`st-${e.reference}`} value={e.status} onChange={(x) => save(e.reference, { status: x.target.value }, `${e.reference}: ${x.target.value}`)}>{d.statuses.map((s) => <option key={s}>{s}</option>)}</select></td>
            <td data-label="Team notes" className="wide"><EnquiryNotes e={e} save={save} /></td>
          </tr>
        ))}</tbody>
      </table></div>)}
    </div>
  );
}

// Team-only notes on one enquiry (never shown to the customer). Save is enabled only when something changed.
function EnquiryNotes({ e, save }) {
  const [text, setText] = useState(e.notes || '');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setText(e.notes || ''); }, [e.notes]);
  const changed = text.trim() !== (e.notes || '');
  const id = `notes-${e.reference}`;
  return (
    <form className="notes-form" onSubmit={async (x) => { x.preventDefault(); setBusy(true); await save(e.reference, { notes: text }, `${e.reference}: notes saved`); setBusy(false); }}>
      <label className="visually-hidden" htmlFor={id}>Team notes for {e.reference}</label>
      <textarea id={id} rows={2} maxLength={2000} value={text} onChange={(x) => setText(x.target.value)} placeholder="e.g. called on Monday, wants red zari" />
      <button className="btn ghost small" disabled={!changed || busy}>{busy ? 'Saving…' : 'Save notes'}</button>
    </form>
  );
}

function LowStock() {
  const [d, err] = useLoad('/admin/low-stock');
  if (err) return <p>{err}</p>;
  if (!d) return <p className="soft">Loading…</p>;
  if (!d.variants.length) return <p>Nothing at or below {d.threshold} in stock.</p>;
  return (
    <div className="table-wrap"><table className="plain stack">
      <thead><tr><th>ID</th><th>Product</th><th>Variant</th><th className="r">Stock</th><th>Status</th></tr></thead>
      <tbody>{d.variants.map((v) => <tr key={v.product_code}><td className="num" data-label="ID">{v.product_code}</td><td data-label="Product">{v.product_name}</td><td data-label="Variant">{v.details}</td><td className="r" data-label="Stock">{v.quantity}</td><td data-label="Status">{v.status}</td></tr>)}</tbody>
    </table></div>
  );
}

function Customers() {
  const [d, err] = useLoad('/admin/customers');
  if (err) return <p>{err}</p>;
  if (!d) return <p className="soft">Loading…</p>;
  if (!d.customers.length) return <p>No customers have registered yet.</p>;
  return (
    <div className="table-wrap"><table className="plain stack">
      <thead><tr><th>Name</th><th>E-mail</th><th>Mobile</th><th>Confirmed</th><th>Registered</th></tr></thead>
      <tbody>{d.customers.map((c) => <tr key={c.id}><td data-label="Name" className="wide">{c.full_name}</td><td data-label="E-mail" className="wide">{c.email}</td><td data-label="Mobile">{c.mobile}</td>
        <td className="small" data-label="Confirmed">{[c.email_verified_at && 'e-mail', c.mobile_verified_at && 'mobile'].filter(Boolean).join(', ') || 'not yet'}</td><td className="small" data-label="Registered">{fmt(c.created_at)}</td></tr>)}</tbody>
    </table></div>
  );
}

function ChangeLog() {
  const [d, err] = useLoad('/admin/change-log?limit=300');
  if (err) return <p>{err}</p>;
  if (!d) return <p className="soft">Loading…</p>;
  return (
    <div className="table-wrap"><table className="plain stack">
      <thead><tr><th>When</th><th>Who</th><th>What</th><th>Action</th><th>Changes</th></tr></thead>
      <tbody>{d.entries.map((e) => (
        <tr key={e.id}><td className="small" data-label="When">{fmt(e.at)}</td><td className="small" data-label="Who">{e.user_email}</td><td className="num" data-label="What">{e.entity} {e.entity_ref}</td><td data-label="Action">{e.action}</td>
          <td className="small wide" data-label="Changes">{e.changes && Object.entries(e.changes).filter(([k]) => !['long_description', 'id', 'created_at'].includes(k)).slice(0, 6).map(([k, [a, b]]) => <div key={k}>{k}: {String(a ?? '—')} → {String(b ?? '—')}</div>)}</td></tr>
      ))}</tbody>
    </table></div>
  );
}

function BulkRequests() {
  const { notify } = useApp();
  const [d, err, load] = useLoad('/admin/bulk-enquiries');
  if (err) return <p>{err}</p>;
  if (!d) return <p className="soft">Loading…</p>;
  if (!d.requests.length) return <p>No bulk or corporate requests yet. They come from the “Corporate orders” page.</p>;
  const set = async (ref, status) => { try { await api(`/admin/bulk-enquiries/${ref}`, { method: 'PATCH', body: { status } }); notify(`${ref}: ${status}`); load(); } catch (e) { notify(e.message, 'bad'); } };
  return (
    <div className="table-wrap"><table className="plain stack">
      <thead><tr><th>Reference</th><th>Date</th><th>From</th><th>Request</th><th className="r">Pieces</th><th>Needed by</th><th>Status</th></tr></thead>
      <tbody>{d.requests.map((b) => (
        <tr key={b.reference}>
          <td className="num" data-label="Reference">{b.reference}</td><td className="small" data-label="Date">{fmt(b.created_at)}</td>
          <td data-label="From" className="wide">{b.contact_name}{b.organisation ? `, ${b.organisation}` : ''}<div className="small"><a href={`mailto:${b.email}`}>{b.email}</a> · <a href={`https://wa.me/${b.mobile.replace('+', '')}`}>{b.mobile}</a></div></td>
          <td data-label="Request" className="wide small">{b.products}{b.budget && <div>Budget: {b.budget}</div>}{b.customisation && <div>Customisation: {b.customisation}</div>}{b.message && <div>{b.message}</div>}</td>
          <td className="r" data-label="Pieces">{b.quantity}</td><td className="small" data-label="Needed by">{b.needed_by || '—'}</td>
          <td data-label="Status"><label className="visually-hidden" htmlFor={`bs-${b.reference}`}>Status</label>
            <select id={`bs-${b.reference}`} value={b.status} onChange={(x) => set(b.reference, x.target.value)}>{d.statuses.map((st) => <option key={st}>{st}</option>)}</select></td>
        </tr>
      ))}</tbody>
    </table></div>
  );
}

// Custom orders from the /custom-orders page. The reference picture is private: it loads only for logged-in admins.
function CustomOrders() {
  const { notify } = useApp();
  const [d, err, load] = useLoad('/admin/custom-orders');
  if (err) return <p>{err}</p>;
  if (!d) return <p className="soft">Loading…</p>;
  if (!d.orders.length) return <p>No custom orders yet. They come from the “Custom orders” page.</p>;
  const set = async (ref, status) => { try { await api(`/admin/custom-orders/${ref}`, { method: 'PATCH', body: { status } }); notify(`${ref}: ${status}`); load(); } catch (e) { notify(e.message, 'bad'); } };
  const pic = (ref) => `${BASE}/api/admin/custom-orders/${ref}/image`;
  return (
    <div className="table-wrap"><table className="plain stack">
      <thead><tr><th>Reference</th><th>Date</th><th>From</th><th>Request</th><th className="r">Pieces</th><th>Needed by</th><th>Picture</th><th>Status</th></tr></thead>
      <tbody>{d.orders.map((o) => (
        <tr key={o.reference}>
          <td className="num" data-label="Reference">{o.reference}</td><td className="small" data-label="Date">{fmt(o.created_at)}</td>
          <td data-label="From" className="wide">{o.name}<div className="small"><a href={`mailto:${o.email}`}>{o.email}</a> · <a href={`https://wa.me/${o.mobile.replace('+', '')}`}>{o.mobile}</a></div></td>
          <td data-label="Request" className="wide small"><strong>{o.product_type}</strong>{o.size && <div>Size: {o.size}</div>}{o.colours_fabric && <div>Colours / fabric: {o.colours_fabric}</div>}
            {o.budget && <div>Budget: {o.budget}</div>}{o.notes && <div>{o.notes}</div>}</td>
          <td className="r" data-label="Pieces">{o.quantity}</td><td className="small" data-label="Needed by">{o.needed_by || '—'}</td>
          <td data-label="Picture">{o.has_image ? <a href={pic(o.reference)} target="_blank" rel="noopener" className="co-pic"><img src={pic(o.reference)} alt={`Reference picture for ${o.reference}`} loading="lazy" /><span className="small">Open</span></a> : <span className="small soft">None</span>}</td>
          <td data-label="Status"><label className="visually-hidden" htmlFor={`cs-${o.reference}`}>Status</label>
            <select id={`cs-${o.reference}`} value={o.status} onChange={(x) => set(o.reference, x.target.value)}>{d.statuses.map((st) => <option key={st}>{st}</option>)}</select></td>
        </tr>
      ))}</tbody>
    </table></div>
  );
}

function FeedbackAdmin({ products }) {
  const { notify } = useApp();
  const [d, err, load] = useLoad('/admin/feedback');
  const [f, setF] = useState({ rating: 5, text: '', display_name: '', city: '', product_slug: '', source: 'whatsapp', permission: false });
  const set = async (id, status) => { try { await api(`/admin/feedback/${id}`, { method: 'PATCH', body: { status } }); notify(`Feedback ${status}`); load(); } catch (e) { notify(e.message, 'bad'); } };
  async function add(e) {
    e.preventDefault();
    try { await api('/admin/feedback', { method: 'POST', body: { ...f, rating: Number(f.rating) } }); notify('Feedback added and shown on the website'); setF({ ...f, text: '', display_name: '', city: '', permission: false }); load(); }
    catch (x) { notify(x.message, 'bad'); }
  }
  if (err) return <p>{err}</p>;
  if (!d) return <p className="soft">Loading…</p>;
  const pending = d.feedback.filter((x) => x.status === 'pending').length;
  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <p>{pending ? `${pending} waiting for review. ` : 'Nothing waiting for review. '}Only approved feedback appears on the website.</p>
      {d.feedback.length > 0 && (
        <div className="table-wrap"><table className="plain stack">
          <thead><tr><th>Status</th><th>Rating</th><th>Feedback</th><th>From</th><th>Piece</th><th>Date</th><th>Action</th></tr></thead>
          <tbody>{d.feedback.map((x) => (
            <tr key={x.id}>
              <td data-label="Status"><span className={`badge ${x.status === 'approved' ? 'published' : x.status === 'pending' ? 'draft' : 'archived'}`}>{x.status}</span></td>
              <td data-label="Rating">{'★'.repeat(x.rating)}</td>
              <td data-label="Feedback" className="wide">{x.text}</td>
              <td data-label="From" className="small">{x.display_name}{x.city ? `, ${x.city}` : ''}<div className="soft">{x.source === 'website' ? x.user_email : `via ${x.source}`}</div></td>
              <td data-label="Piece" className="small">{x.product_name || '—'}</td>
              <td data-label="Date" className="small">{fmt(x.created_at)}</td>
              <td data-label="Action" className="small">
                {x.status !== 'approved' && <button className="link-btn" type="button" onClick={() => set(x.id, 'approved')}>Approve</button>}{' '}
                {x.status !== 'hidden' && <button className="link-btn" type="button" onClick={() => set(x.id, 'hidden')}>Hide</button>}
              </td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <form className="panel" onSubmit={add}>
        <h2 style={{ fontSize: '1.375rem' }}>Add feedback received elsewhere</h2>
        <p className="small">For feedback sent on WhatsApp, by e-mail or in person. It is shown straight away, so only add it if the customer agreed.</p>
        <div className="grid2">
          <div className="field"><label htmlFor="af-r">Rating</label><select id="af-r" value={f.rating} onChange={(e) => setF({ ...f, rating: e.target.value })}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}</select></div>
          <div className="field"><label htmlFor="af-s">Received by</label><select id="af-s" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}><option value="whatsapp">WhatsApp</option><option value="email">E-mail</option><option value="in person">In person</option></select></div>
          <div className="field"><label htmlFor="af-n">Name to show</label><input id="af-n" value={f.display_name} onChange={(e) => setF({ ...f, display_name: e.target.value })} placeholder="e.g. Asha R." /></div>
          <div className="field"><label htmlFor="af-c">City (optional)</label><input id="af-c" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></div>
          <div className="field"><label htmlFor="af-p">Piece (optional)</label><select id="af-p" value={f.product_slug} onChange={(e) => setF({ ...f, product_slug: e.target.value })}><option value="">Not about one piece</option>{products.filter((p) => p.status !== 'deleted').map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}</select></div>
        </div>
        <div className="field"><label htmlFor="af-t">Feedback text</label><textarea id="af-t" rows={3} maxLength={600} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} /></div>
        <label className="check-line"><input type="checkbox" checked={f.permission} onChange={(e) => setF({ ...f, permission: e.target.checked })} /><span>The customer agreed that this may be shown on the website.</span></label>
        <div><button className="btn quiet">Add feedback</button></div>
      </form>
    </div>
  );
}

// Spreadsheets: download products / enquiries / bulk requests / customers; upload the products sheet to change
// prices, stock, status and short descriptions (preview first, then apply).
async function download(what) {
  return downloadFile(`/api/admin/export/${what}`, `Aarohi-${what}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

function Spreadsheet({ reload, owner }) {
  const { notify } = useApp();
  const [file, setFile] = useState(null);
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const dl = async (what) => { try { await download(what); notify('Spreadsheet downloaded'); } catch (e) { notify(e.message, 'bad'); } };
  async function upload(apply) {
    setBusy(true);
    try {
      const data = file.data;
      const r = await api('/admin/import/products', { method: 'POST', body: { data, apply } });
      setPlan(r);
      if (apply) { notify(`${r.changes.length} ${r.changes.length === 1 ? 'change' : 'changes'} applied`); reload(); setFile(null); }
    } catch (e) { notify(e.message, 'bad'); } finally { setBusy(false); }
  }
  async function pick(e) {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; setPlan(null);
    if (!f) return;
    if (f.size > 8 * 1024 * 1024) { notify('That file is too large.', 'bad'); return; }
    const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
    setFile({ name: f.name, data });
  }
  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <div className="panel">
        <h2 style={{ fontSize: '1.375rem' }}>Download as Excel</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button className="btn small" type="button" onClick={() => dl('products')}>Products, prices and stock</button>
          <button className="btn quiet small" type="button" onClick={() => dl('enquiries')}>Enquiries</button>
          <button className="btn quiet small" type="button" onClick={() => dl('bulk')}>Bulk requests</button>
          <button className="btn quiet small" type="button" onClick={() => dl('custom')}>Custom orders</button>
          {owner && <button className="btn quiet small" type="button" onClick={() => dl('customers')}>Customers</button>}
        </div>
      </div>
      <div className="panel">
        <h2 style={{ fontSize: '1.375rem' }}>Update prices and stock from a spreadsheet</h2>
        <p className="small">Download “Products, prices and stock”, change the Price, Stock, Status or Short description columns, save, and upload it here. You will see every change before it is applied. New products are added in the Add tab.</p>
        <div className="field" style={{ maxWidth: 420 }}>
          <label htmlFor="xls">Spreadsheet (.xlsx)</label>
          <input id="xls" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={pick} />
        </div>
        {file && !plan && <div><button className="btn" type="button" disabled={busy} onClick={() => upload(false)}>{busy ? 'Reading…' : `Check ${file.name}`}</button></div>}
        {plan && (
          <div style={{ display: 'grid', gap: 12 }}>
            {plan.problems.length > 0 && <div className="form-error">{plan.problems.map((x) => <div key={x}>{x}</div>)}</div>}
            {plan.changes.length === 0 ? <p>{plan.applied ? 'Done.' : 'No changes found in this file.'}</p> : (
              <div className="table-wrap"><table className="plain stack">
                <thead><tr><th>ID</th><th>Piece</th><th>Changes</th></tr></thead>
                <tbody>{plan.changes.map((c) => (
                  <tr key={c.product_code}><td className="num" data-label="ID">{c.product_code}</td><td data-label="Piece">{c.name}</td>
                    <td data-label="Changes" className="wide small">{Object.entries(c.changes).map(([k, [a, b]]) => <div key={k}>{k === 'quantity' ? 'stock' : k.replace('_', ' ')}: {String(a)} → <strong>{String(b)}</strong></div>)}</td></tr>
                ))}</tbody>
              </table></div>
            )}
            {!plan.applied && plan.changes.length > 0 && <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn" type="button" disabled={busy} onClick={() => upload(true)}>{busy ? 'Applying…' : `Apply ${plan.changes.length} ${plan.changes.length === 1 ? 'change' : 'changes'}`}</button>
              <button className="btn quiet" type="button" onClick={() => { setPlan(null); setFile(null); }}>Cancel</button>
            </div>}
          </div>
        )}
      </div>
    </div>
  );
}

// Team members: owners add people, choose Owner or Editor, and switch accounts off. Editors manage products,
// photos, enquiries and feedback, but not people or the customer list.
function Team({ me }) {
  const { notify } = useApp();
  const [d, err, load] = useLoad('/admin/staff');
  const [f, setF] = useState({ full_name: '', email: '', role: 'editor' });
  if (me.staff_role === 'editor') return <p>Only owners manage the team.</p>;
  if (err) return <p>{err}</p>;
  if (!d) return <p className="soft">Loading…</p>;
  const change = async (u, body, msg) => { try { await api(`/admin/staff/${u.id}`, { method: 'PATCH', body }); notify(msg); load(); } catch (e) { notify(e.message, 'bad'); } };
  async function add(e) {
    e.preventDefault();
    try { await api('/admin/staff', { method: 'POST', body: f }); notify(`${f.full_name} added. Their temporary password was e-mailed to ${f.email}.`); setF({ full_name: '', email: '', role: 'editor' }); load(); }
    catch (x) { notify(x.message, 'bad'); }
  }
  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <div className="table-wrap"><table className="plain stack">
        <thead><tr><th>Name</th><th>E-mail</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{d.staff.map((u) => (
          <tr key={u.id}>
            <td data-label="Name">{u.full_name}{u.id === me.id && <span className="small soft"> (you)</span>}</td>
            <td data-label="E-mail" className="wide">{u.email}</td>
            <td data-label="Role">{u.role === 'owner' ? 'Owner' : 'Editor'}</td>
            <td data-label="Status">{u.disabled ? 'Switched off' : u.must_change_password ? 'Not logged in yet' : 'Active'}</td>
            <td data-label="Actions" className="small">{u.id === me.id ? '—' : <>
              <button className="link-btn" type="button" onClick={() => change(u, { role: u.role === 'owner' ? 'editor' : 'owner' }, `${u.full_name} is now ${u.role === 'owner' ? 'an editor' : 'an owner'}`)}>{u.role === 'owner' ? 'Make editor' : 'Make owner'}</button>{' '}
              <button className="link-btn" type="button" onClick={() => change(u, { disabled: !u.disabled }, u.disabled ? `${u.full_name} switched on` : `${u.full_name} switched off`)}>{u.disabled ? 'Switch on' : 'Switch off'}</button>
            </>}</td>
          </tr>
        ))}</tbody>
      </table></div>
      <form className="panel" onSubmit={add}>
        <h2 style={{ fontSize: '1.375rem' }}>Add a team member</h2>
        <p className="small">They receive an e-mail with a temporary password and choose their own at first login. <strong>Editors</strong> manage products, photos, enquiries and feedback. <strong>Owners</strong> can also see customers and manage the team.</p>
        <div className="grid2">
          <div className="field"><label htmlFor="st-n">Full name</label><input id="st-n" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></div>
          <div className="field"><label htmlFor="st-e">E-mail</label><input id="st-e" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
          <div className="field"><label htmlFor="st-r">Role</label><select id="st-r" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="editor">Editor</option><option value="owner">Owner</option></select></div>
        </div>
        <div><button className="btn quiet">Add team member</button></div>
      </form>
    </div>
  );
}
