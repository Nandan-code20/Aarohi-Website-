import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../api.js';
import { BULK, ORG } from '../content/site.js';
import { Field } from '../components/Field.jsx';
import { asset } from '../base.js';
import { track } from '../lib/analytics.js';

// Bulk and corporate gifting: a short form anyone can send (no account needed).
export default function Corporate() {
  const empty = { organisation: '', contact_name: '', email: '', mobile: '', products: '', quantity: '', budget: '', needed_by: '', customisation: '', message: '', consent: false, website: '' };
  const loc = useLocation();
  const from = loc.state || {};
  const [f, setF] = useState({ ...empty, products: from.products || '', quantity: from.quantity ? String(from.quantity) : '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(null);
  useEffect(() => { document.title = 'Corporate and bulk orders — Aarohi'; return () => { document.title = 'Aarohi — handmade by women in Bangalore'; }; }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const facts = [BULK.minimum && `Orders ${BULK.minimum}.`, BULK.leadTime && `Please write ${BULK.leadTime}.`, BULK.customisation, BULK.discount].filter(Boolean);

  async function submit(e) {
    e.preventDefault(); setBusy(true); setError(''); setErrors({});
    try {
      setSent(await api('/bulk-enquiries', { method: 'POST', body: { ...f, quantity: Number(f.quantity) || 0 } }));
      track('corporate_form_submit', { quantity: Number(f.quantity) || 0 });   // only with consent; nothing personal
      window.scrollTo(0, 0);
    }
    catch (err) {
      const fe = {}; for (const x of (err.body && err.body.fields) || []) if (!fe[x.field]) fe[x.field] = x.message;
      setErrors(fe); setError(err.message);
    } finally { setBusy(false); }
  }

  if (sent) return (
    <div className="wrap info">
      <div className="page-head">
        <h1 style={{ fontSize: 'var(--size-section)' }}>Thank you, we have your request</h1>
        <p className="lead">Your reference is <strong>{sent.reference}</strong>. We have e-mailed you a copy and will reply{ORG.replyTime ? ` ${ORG.replyTime}` : ''} with availability, prices and timelines.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          {sent.whatsapp_url && <a className="btn" href={sent.whatsapp_url} target="_blank" rel="noopener" data-track="corporate_thank_you">Also tell us on WhatsApp</a>}
          <Link className="btn quiet" to="/#collection">Back to the collection</Link>
        </div>
      </div>
    </div>
  );

  return (
    <div className="wrap form-page corporate">
      <div style={{ display: 'grid', gap: 28 }}>
        <div style={{ display: 'grid', gap: 12 }}>
          <h1 style={{ fontSize: 'var(--size-section)' }}>Corporate and bulk orders</h1>
          <p className="lead">Diwali gifts for a team, conference kits, event giveaways: tell us what you need and we will reply with what the artisans can make, prices and timelines. No account needed.</p>
          <p className="small">Want something made to your own design, size or colours? Use the <Link to="/custom-orders">custom order form</Link>; you can add a picture.</p>
          {facts.length > 0 && <ul className="facts">{facts.map((x) => <li key={x}>{x}</li>)}</ul>}
        </div>
        <form className="form" onSubmit={submit} noValidate>
          {error && <div className="form-error" role="alert">{error}</div>}
          <Field id="contact_name" label="Your name" autoComplete="name" value={f.contact_name} onChange={set('contact_name')} error={errors.contact_name} />
          <Field id="organisation" label="Company or organisation (optional)" autoComplete="organization" value={f.organisation} onChange={set('organisation')} />
          <Field id="email" label="E-mail" type="email" autoComplete="email" value={f.email} onChange={set('email')} error={errors.email} />
          <Field id="mobile" label="Mobile number" type="tel" autoComplete="tel" inputMode="tel" value={f.mobile} onChange={set('mobile')} error={errors.mobile} help="We may call or WhatsApp you about the request." />
          <div className="field">
            <label htmlFor="products">Which pieces are you interested in?</label>
            <textarea id="products" rows={3} value={f.products} onChange={set('products')} aria-invalid={errors.products ? 'true' : undefined} aria-describedby={errors.products ? 'products-err' : 'products-help'} />
            <span className="help" id="products-help">For example: laptop sleeves and diaries, or “gift sets around ₹1,000”.</span>
            {errors.products && <span className="err" id="products-err">{errors.products}</span>}
          </div>
          <div className="field-row">
            <Field id="quantity" label="How many pieces?" type="number" inputMode="numeric" min="1" value={f.quantity} onChange={set('quantity')} error={errors.quantity} />
            <Field id="needed_by" label="Needed by (optional)" type="date" value={f.needed_by} onChange={set('needed_by')} error={errors.needed_by} />
          </div>
          <Field id="budget" label="Budget per piece or in total (optional)" value={f.budget} onChange={set('budget')} />
          <div className="field">
            <label htmlFor="customisation">Logo, colours or other customisation (optional)</label>
            <textarea id="customisation" rows={2} value={f.customisation} onChange={set('customisation')} />
          </div>
          <div className="field">
            <label htmlFor="message">Anything else (optional)</label>
            <textarea id="message" rows={2} value={f.message} onChange={set('message')} />
          </div>
          <div className="hp" aria-hidden="true"><label htmlFor="website">Website</label><input id="website" tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} /></div>
          <div className="field">
            <label className="check-line"><input type="checkbox" checked={f.consent} onChange={set('consent')} aria-invalid={errors.consent ? 'true' : undefined} />
              <span>I am 18 or older and agree that Aarohi may use these details to reply to this request, as described in the <Link to="/privacy">privacy policy</Link>.</span></label>
            {errors.consent && <span className="err">{errors.consent}</span>}
          </div>
          <div><button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button></div>
        </form>
      </div>
      <aside><img src={asset('/img/catalogue/front-thumb.jpg')} alt="" loading="lazy" style={{ aspectRatio: '210 / 297' }} /></aside>
    </div>
  );
}
