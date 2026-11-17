import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import { api } from '../api.js';
import { ORG } from '../content/site.js';
import { CUSTOM } from '../content/custom.js';
import { Field } from '../components/Field.jsx';
import { asset } from '../base.js';
import { useReveal } from '../motion.js';
import { pictureForUpload } from '../lib/image.js';
import { track } from '../lib/analytics.js';

// Custom orders: how it works, ideas, and a form anyone can send (no account). Same form pattern as Corporate.jsx.
export default function CustomOrders() {
  const empty = { name: '', mobile: '', email: '', product_type: '', size: '', colours_fabric: '', quantity: '1', needed_by: '', budget: '', notes: '', consent: false, website: '' };
  const from = useLocation().state || {};   // e.g. { product_type, notes } from a product page
  const [f, setF] = useState({ ...empty, product_type: from.product_type || '', notes: from.notes || '' });
  const [types, setTypes] = useState(null);
  const [typesError, setTypesError] = useState('');
  const [image, setImage] = useState(null);           // { dataUrl, name }
  const [imageBusy, setImageBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(null);
  const fileRef = useRef(null);
  const reveal = useReveal();
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => { document.title = 'Custom orders — Aarohi'; return () => { document.title = 'Aarohi — handmade by women in Bangalore'; }; }, []);
  const loadTypes = () => { setTypesError(''); api('/custom-orders/options').then((r) => setTypes(r.product_types)).catch((e) => setTypesError(e.message)); };
  useEffect(loadTypes, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  async function pick(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setImageBusy(true); setErrors((x) => ({ ...x, image: undefined }));
    try { setImage({ dataUrl: await pictureForUpload(file), name: file.name }); }
    catch (err) { setImage(null); setErrors((x) => ({ ...x, image: err.message })); if (fileRef.current) fileRef.current.value = ''; }
    finally { setImageBusy(false); }
  }
  const removeImage = () => { setImage(null); if (fileRef.current) { fileRef.current.value = ''; fileRef.current.focus(); } };

  async function submit(e) {
    e.preventDefault(); setBusy(true); setError(''); setErrors({});
    try {
      setSent(await api('/custom-orders', { method: 'POST', body: { ...f, quantity: Number(f.quantity) || 0, image: image ? image.dataUrl : '' } }));
      track('custom_order_submit', { product_type: f.product_type, quantity: Number(f.quantity) || 0, with_picture: image ? 'yes' : 'no' });   // only with consent
      window.scrollTo(0, 0);
    } catch (err) {
      const fe = {}; for (const x of (err.body && err.body.fields) || []) if (!fe[x.field]) fe[x.field] = x.message;
      setErrors(fe); setError(err.message);
      const first = Object.keys(fe)[0];
      if (first) requestAnimationFrame(() => document.getElementById(first === 'image' ? 'co-image' : first)?.focus());
    } finally { setBusy(false); }
  }

  if (sent) return (
    <div className="wrap info">
      <div className="page-head">
        <h1 style={{ fontSize: 'var(--size-section)' }}>Thank you, we have your idea</h1>
        <p className="lead">Your reference is <strong>{sent.reference}</strong>. We have e-mailed you a copy and will reply{ORG.replyTime ? ` ${ORG.replyTime}` : ''} with what the artisans can make, the price and the time it takes.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          {sent.whatsapp_url && <a className="btn" href={sent.whatsapp_url} target="_blank" rel="noopener" data-track="custom_order_thank_you">Also tell us on WhatsApp</a>}
          <Link className="btn quiet" to="/#collection">Back to the collection</Link>
        </div>
      </div>
    </div>
  );

  const notes = [CUSTOM.minimum, CUSTOM.leadTime].filter(Boolean);
  return (
    <div className="custom-page">
      <div className="wrap page-head">
        <h1 style={{ fontSize: 'var(--size-section)' }}>{CUSTOM.title}</h1>
        <p className="lead">{CUSTOM.lead}</p>
        <div><a className="btn" href="#custom-form">Tell us your idea</a></div>
      </div>

      <section className="wrap co-how" aria-labelledby="co-how-title">
        <motion.h2 id="co-how-title" {...reveal(0)}>How it works</motion.h2>
        <ol className="co-steps">
          {CUSTOM.steps.map((s, i) => (
            <motion.li key={s.title} {...reveal(i + 1, 16)}>
              <h3>{s.title}</h3>
              <p>{s.text}{i === 1 && ORG.replyTime ? ` We usually reply ${ORG.replyTime}.` : ''}</p>
            </motion.li>
          ))}
        </ol>
        {notes.length > 0 && <ul className="facts">{notes.map((x) => <li key={x}>{x}</li>)}</ul>}
      </section>

      <section className="wrap co-ideas" aria-labelledby="co-ideas-title">
        <motion.h2 id="co-ideas-title" {...reveal(0)}>Ideas you can ask for</motion.h2>
        <ul className="co-examples">
          {CUSTOM.examples.map((x, i) => (
            <motion.li key={x.title} {...reveal(i % 4, 16)}>
              <img src={asset(x.img)} alt={x.alt} loading="lazy" decoding="async" width="600" height="450" />
              <h3>{x.title}</h3>
              <p>{x.text}</p>
            </motion.li>
          ))}
        </ul>
        <p className="small soft">Ordering ready pieces for a company or event? Use the <Link to="/corporate-orders">corporate and bulk order form</Link>.</p>
      </section>

      <div className="wrap form-page corporate co-form" id="custom-form">
        <div style={{ display: 'grid', gap: 20 }}>
          <h2>Tell us your idea</h2>
          <form className="form" onSubmit={submit} noValidate>
            {error && <div className="form-error" role="alert">{error}</div>}
            <Field id="name" label="Your name" autoComplete="name" value={f.name} onChange={set('name')} error={errors.name} />
            <div className="field-row">
              <Field id="mobile" label="Phone (WhatsApp if you have it)" type="tel" autoComplete="tel" inputMode="tel" value={f.mobile} onChange={set('mobile')} error={errors.mobile} />
              <Field id="email" label="E-mail" type="email" autoComplete="email" value={f.email} onChange={set('email')} error={errors.email} />
            </div>
            <div className="field">
              <label htmlFor="product_type">What would you like made?</label>
              <select id="product_type" value={f.product_type} onChange={set('product_type')} disabled={!types} aria-invalid={errors.product_type ? 'true' : undefined} aria-describedby={errors.product_type ? 'product_type-err' : undefined}>
                <option value="">{types ? 'Choose…' : typesError ? 'Could not load the list' : 'Loading…'}</option>
                {(types || []).map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              {typesError && <span className="err">{typesError} <button type="button" className="linkb" onClick={loadTypes}>Try again</button></span>}
              {errors.product_type && <span className="err" id="product_type-err">{errors.product_type}</span>}
            </div>
            <div className="field-row">
              <Field id="size" label="Size (optional)" value={f.size} onChange={set('size')} help="For example 40 × 35 cm, or “fits a 14-inch laptop”." />
              <Field id="quantity" label="How many?" type="number" inputMode="numeric" min="1" value={f.quantity} onChange={set('quantity')} error={errors.quantity} />
            </div>
            <Field id="colours_fabric" label="Colours and fabric (optional)" value={f.colours_fabric} onChange={set('colours_fabric')} help="For example: indigo cotton with a gold zari border." />
            <div className="field-row">
              <Field id="needed_by" label="Needed by (optional)" type="date" min={today} value={f.needed_by} onChange={set('needed_by')} error={errors.needed_by} />
              <Field id="budget" label="Budget (optional)" value={f.budget} onChange={set('budget')} help="Per piece or in total, in ₹." />
            </div>
            <div className="field">
              <label htmlFor="co-image">Reference picture (optional)</label>
              <input id="co-image" ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={pick}
                aria-invalid={errors.image ? 'true' : undefined} aria-describedby={`co-image-help${errors.image ? ' co-image-err' : ''}`} />
              <span className="help" id="co-image-help">A photo, sketch or screenshot: JPEG, PNG or WebP. Large photos are made smaller before sending. Only the Aarohi team sees it.</span>
              {imageBusy && <span className="help" aria-live="polite">Preparing the picture…</span>}
              {image && (
                <div className="co-preview">
                  <img src={image.dataUrl} alt={`Your reference picture: ${image.name}`} />
                  <button type="button" className="btn ghost small" onClick={removeImage}>Remove picture</button>
                </div>
              )}
              {errors.image && <span className="err" id="co-image-err">{errors.image}</span>}
            </div>
            <div className="field">
              <label htmlFor="notes">Tell us more (optional)</label>
              <textarea id="notes" rows={4} value={f.notes} onChange={set('notes')} />
              <span className="help">Names or words to add, who it is for, anything else that helps.</span>
            </div>
            <div className="hp" aria-hidden="true"><label htmlFor="website">Website</label><input id="website" tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} /></div>
            <div className="field">
              <label className="check-line"><input type="checkbox" id="consent" checked={f.consent} onChange={set('consent')} aria-invalid={errors.consent ? 'true' : undefined} />
                <span>I am 18 or older and agree that Aarohi may use these details and my picture to reply to this request, as described in the <Link to="/privacy">privacy policy</Link>.</span></label>
              {errors.consent && <span className="err">{errors.consent}</span>}
            </div>
            <div><button className="btn" disabled={busy || imageBusy}>{busy ? 'Sending…' : 'Send my idea'}</button></div>
          </form>
        </div>
      </div>
    </div>
  );
}
