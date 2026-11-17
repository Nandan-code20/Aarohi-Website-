import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useApp } from '../state.jsx';
import { Field } from '../components/Field.jsx';
import { REVIEWS, REVIEW_PEOPLE } from '../content/home.js';
import { asset } from '../base.js';

export function Stars({ n, size }) {
  return <span className="stars" style={size ? { fontSize: size } : undefined} aria-label={`${n} out of 5`} role="img">{'★★★★★'.slice(0, n)}<span className="off">{'★★★★★'.slice(n)}</span></span>;
}

const monthName = (ym) => new Date(ym + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

export function FeedbackList({ items, showProduct = true }) {
  return (
    <ul className="fb-list">
      {items.map((f) => (
        <li key={f.id} className="fb">
          <Stars n={f.rating} />
          <blockquote>{f.text}</blockquote>
          <p className="fb-who"><strong>{f.display_name}</strong>{f.city ? `, ${f.city}` : ''}
            <span className="soft"> · {monthName(f.month)}{showProduct && f.product_slug && f.product_name ? <> · <Link to={`/product/${f.product_slug}`}>{f.product_name}</Link></> : null}</span></p>
        </li>
      ))}
    </ul>
  );
}

export function useFeedback(product) {
  const [d, setD] = useState(null);
  useEffect(() => { let live = true; api(`/feedback${product ? `?product=${encodeURIComponent(product)}` : ''}`).then((r) => live && setD(r)).catch(() => live && setD({ feedback: [], count: 0 })); return () => { live = false; }; }, [product]);
  return d;
}

// Home page "Reviews" section (website.zip testimonial cards): only shown once there is approved feedback.
// The three website.zip quotes start as pending, so this stays hidden until the team approves feedback.
export function FeedbackSection() {
  const d = useFeedback();
  if (!d || !d.count) return null;
  return (
    <section className="band band--tint fb-section" id="reviews" aria-labelledby="fb-title">
      <div className="container">
        <div className="band-head center">
          <span className="eyebrow">{REVIEWS.eyebrow}</span>
          <h2 id="fb-title">{REVIEWS.title}</h2>
          <p className="lede"><Stars n={Math.round(d.average)} /> <strong>{d.average}</strong> out of 5 · {d.count} {d.count === 1 ? 'review' : 'reviews'}</p>
        </div>
        <ul className="testi-track">
          {d.feedback.slice(0, 3).map((f) => {
            const who = REVIEW_PEOPLE[f.display_name];
            const initials = f.display_name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
            return (
              <li key={f.id} className="testi-card">
                <Stars n={f.rating} />
                <blockquote><p>“{f.text}”</p></blockquote>
                <div className="testi-person">
                  {who ? <img src={asset(who.photo)} alt="" width="48" height="48" loading="lazy" /> : <span className="testi-initials" aria-hidden="true">{initials}</span>}
                  <div>
                    <div className="name">{f.display_name}</div>
                    <div className="role">{who ? who.role : [f.city, monthName(f.month)].filter(Boolean).join(' · ')}
                      {f.product_slug && f.product_name ? <> · <Link to={`/product/${f.product_slug}`}>{f.product_name}</Link></> : null}</div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <div className="section-cta">
          <Link className="btn btn-ghost" to="/feedback">Read all feedback</Link>
          <Link className="btn btn-ghost" to="/feedback#share">Share yours</Link>
        </div>
      </div>
    </section>
  );
}

export default function FeedbackPage() {
  const { user, products } = useApp();
  const d = useFeedback();
  useEffect(() => { document.title = 'Customer feedback — Aarohi'; return () => { document.title = 'Aarohi — handmade by women in Bangalore'; }; }, []);
  return (
    <div className="wrap info">
      <div className="page-head">
        <h1 style={{ fontSize: 'var(--size-section)' }}>Customer feedback</h1>
        <p className="lead">{d && d.count ? <>Rated <strong>{d.average}</strong> out of 5 by {d.count} {d.count === 1 ? 'customer' : 'customers'}. Every review is read by the Aarohi team before it appears.</> : 'Feedback from customers appears here after the Aarohi team has read it.'}</p>
      </div>
      {d && d.count > 0 && <FeedbackList items={d.feedback} />}
      <section id="share" className="fb-share" aria-labelledby="share-h">
        <h2 id="share-h" style={{ fontSize: '1.75rem' }}>Share your feedback</h2>
        {!user ? <p><Link to="/login?next=/feedback">Log in</Link> or <Link to="/register?next=/feedback">create a free account</Link> to share feedback about a piece you bought.</p>
          : user.role !== 'customer' ? <p>Admins add feedback received on WhatsApp or by e-mail in Admin → Feedback.</p>
          : <FeedbackForm user={user} products={products || []} />}
      </section>
    </div>
  );
}

function FeedbackForm({ user, products }) {
  const parts = user.full_name.trim().split(/\s+/);
  const suggested = parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
  const [f, setF] = useState({ rating: 0, text: '', display_name: suggested, city: '', product_slug: '', consent_publish: false });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError(''); setErrors({});
    try { await api('/feedback', { method: 'POST', body: f }); setDone(true); }
    catch (err) { const fe = {}; for (const x of (err.body && err.body.fields) || []) if (!fe[x.field]) fe[x.field] = x.message; setErrors(fe); setError(err.message); }
    finally { setBusy(false); }
  }
  if (done) return <div className="form-ok" role="status">Thank you! The Aarohi team will read your feedback and show it here once it is approved.</div>;
  return (
    <form className="form" onSubmit={submit} noValidate>
      {error && <div className="form-error" role="alert">{error}</div>}
      <fieldset className="opt-group">
        <legend>Your rating</legend>
        <div className="rate" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={f.rating === n} aria-label={`${n} out of 5`} className={n <= f.rating ? 'on' : ''}
              onClick={() => setF({ ...f, rating: n })}>★</button>
          ))}
        </div>
        {errors.rating && <span className="field"><span className="err">{errors.rating}</span></span>}
      </fieldset>
      <div className="field">
        <label htmlFor="fb-text">Your feedback</label>
        <textarea id="fb-text" rows={4} maxLength={600} value={f.text} onChange={set('text')} aria-invalid={errors.text ? 'true' : undefined} aria-describedby="fb-text-help" />
        <span className="help" id="fb-text-help">What did you buy, and what did you like? Up to 600 characters.</span>
        {errors.text && <span className="err">{errors.text}</span>}
      </div>
      <div className="field">
        <label htmlFor="fb-product">Which piece? (optional)</label>
        <select id="fb-product" value={f.product_slug} onChange={set('product_slug')}>
          <option value="">Not about one piece</option>
          {products.map((p) => <option key={p.slug} value={p.slug}>{p.name}</option>)}
        </select>
      </div>
      <div className="field-row">
        <Field id="fb-name" label="Name to show" value={f.display_name} onChange={set('display_name')} error={errors.display_name} />
        <Field id="fb-city" label="City (optional)" value={f.city} onChange={set('city')} />
      </div>
      <div className="field">
        <label className="check-line"><input type="checkbox" checked={f.consent_publish} onChange={set('consent_publish')} />
          <span>I agree that Aarohi may show this feedback on its website with the name and city above.</span></label>
        {errors.consent_publish && <span className="err">{errors.consent_publish}</span>}
      </div>
      <div><button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send feedback'}</button></div>
    </form>
  );
}
