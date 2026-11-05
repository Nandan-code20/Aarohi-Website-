import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api, rupees } from '../api.js';
import { isVerified, useApp } from '../state.jsx';
import { asset } from '../base.js';

const PASSWORD_RULE = 'At least 8 characters, with a letter and a number.';

export function Field({ id, label, error, help, ...props }) {
  const desc = [help && `${id}-help`, error && `${id}-err`].filter(Boolean).join(' ') || undefined;
  const [shown, setShown] = useState(false);   // password boxes get a Show/Hide button, so people can check what they typed
  const isPassword = props.type === 'password';
  const input = <input id={id} name={id} aria-invalid={error ? 'true' : undefined} aria-describedby={desc} {...props} type={isPassword && shown ? 'text' : props.type} />;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {isPassword ? (
        <div className="pw-wrap">
          {input}
          <button type="button" className="btn ghost small pw-toggle" aria-pressed={shown} aria-controls={id} onClick={() => setShown(!shown)}>
            {shown ? 'Hide' : 'Show'}<span className="visually-hidden"> {label.toLowerCase()}</span></button>
        </div>
      ) : input}
      {help && <span className="help" id={`${id}-help`}>{help}</span>}
      {error && <span className="err" id={`${id}-err`}>{error}</span>}
    </div>
  );
}

// Only allow in-site redirects.
const safeNext = (n) => (n && n.startsWith('/') && !n.startsWith('//') ? n : null);

function FormPage({ title, intro, children, photo = asset('/img/hands-hoop.webp'), alt = 'Hands stitching on an embroidery hoop' }) {
  return (
    <div className="wrap form-page">
      <div style={{ display: 'grid', gap: 28 }}>
        <div style={{ display: 'grid', gap: 12 }}>
          <h1 style={{ fontSize: 'var(--size-section)' }}>{title}</h1>
          {intro && <p>{intro}</p>}
        </div>
        {children}
      </div>
      <aside><img src={photo} alt={alt} loading="lazy" /></aside>
    </div>
  );
}

function fieldErrors(e) {
  const out = {};
  for (const f of (e.body && e.body.fields) || []) if (!out[f.field]) out[f.field] = f.message; // first problem per field
  return out;
}

export function Login() {
  const { setUser, user } = useApp();
  const [params] = useSearchParams();
  const loc = useLocation();
  const nav = useNavigate();
  const next = safeNext(params.get('next'));
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={next || (user.role === 'admin' ? '/admin' : '/')} replace />;

  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const r = await api('/auth/login', { method: 'POST', body: form });
      setUser(r.user);
      nav(r.user.role === 'admin' ? (r.user.must_change_password ? '/account' : next || '/admin') : next || '/', { replace: true });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return (
    <FormPage title="Log in" intro={(loc.state && loc.state.reason) || 'Log in to your Aarohi account.'}>
      <form className="form" onSubmit={submit} noValidate>
        {error && <div className="form-error" role="alert">{error}</div>}
        <Field id="email" label="E-mail" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <Field id="password" label="Password" type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
          <button className="btn" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
          <Link to="/forgot-password">Forgot your password?</Link>
        </div>
        <p>New here? <Link to={`/register${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Create an account</Link></p>
      </form>
    </FormPage>
  );
}

export function Register() {
  const { setUser, user } = useApp();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const next = safeNext(params.get('next'));
  const loc = useLocation();
  const [form, setForm] = useState({ full_name: '', email: '', mobile: '', password: '', consent: false });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={next || '/'} replace />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault(); setBusy(true); setError(''); setErrors({});
    try {
      const r = await api('/auth/register', { method: 'POST', body: form });
      setUser(r.user);
      nav(`/account/verify${next ? `?next=${encodeURIComponent(next)}` : ''}`, { replace: true });
    } catch (err) { setErrors(fieldErrors(err)); setError(err.message); } finally { setBusy(false); }
  }
  return (
    <FormPage title="Create an account" intro={(loc.state && loc.state.reason) || 'A free account keeps your enquiry list and past enquiries. We use your details only to reply to you.'} photo={asset('/img/sewing.webp')} alt="Women working at sewing machines">
      <form className="form" onSubmit={submit} noValidate>
        {error && <div className="form-error" role="alert">{error}</div>}
        <Field id="full_name" label="Full name" autoComplete="name" required value={form.full_name} onChange={set('full_name')} error={errors.full_name} />
        <Field id="email" label="E-mail" type="email" autoComplete="email" required value={form.email} onChange={set('email')} error={errors.email} help="We send a link to confirm it." />
        <Field id="mobile" label="Mobile number" type="tel" autoComplete="tel" inputMode="tel" required value={form.mobile} onChange={set('mobile')} error={errors.mobile} help="10-digit Indian number, or +country code. We send a code by SMS to confirm it." />
        <Field id="password" label="Password" type="password" autoComplete="new-password" required value={form.password} onChange={set('password')} error={errors.password} help={PASSWORD_RULE} />
        <div className="field">
          <label className="check-line"><input type="checkbox" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} aria-invalid={errors.consent ? 'true' : undefined} />
            <span>I am 18 or older and agree that Aarohi may use these details to reply to my enquiries, as described in the <Link to="/privacy">privacy policy</Link>.</span></label>
          {errors.consent && <span className="err">{errors.consent}</span>}
        </div>
        <div><button className="btn" disabled={busy}>{busy ? 'Creating your account…' : 'Create account'}</button></div>
        <p>Already registered? <Link to={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Log in</Link></p>
      </form>
    </FormPage>
  );
}

// Confirm e-mail (link) and mobile (SMS code). Needed before sending enquiries.
export function Verify() {
  const { user, refreshMe, setUser } = useApp();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(null);
  const [sentOtp, setSentOtp] = useState(false);
  useEffect(() => { refreshMe(); }, [refreshMe]);
  if (user === undefined) return <div className="wrap page-head"><p className="soft">Loading…</p></div>;
  if (!user) return <Navigate to="/login?next=/account/verify" replace />;

  const run = async (key, fn) => { setBusy(key); setMsg(null); try { await fn(); } catch (e) { setMsg({ bad: true, text: e.message }); } finally { setBusy(null); } };
  const resend = () => run('mail', async () => { await api('/auth/resend-verification', { method: 'POST' }); setMsg({ text: `We sent a new link to ${user.email}.` }); });
  const sendOtp = () => run('otp', async () => { await api('/auth/mobile/send-otp', { method: 'POST' }); setSentOtp(true); setMsg({ text: `We sent a 6-digit code to ${user.mobile}.` }); });
  const checkOtp = (e) => { e.preventDefault(); run('check', async () => { const r = await api('/auth/mobile/verify', { method: 'POST', body: { code } }); setUser(r.user); setMsg({ text: 'Mobile number confirmed.' }); }); };

  return (
    <FormPage title="Confirm your mobile number" intro="We send a one-time code by SMS. Confirm it once, then you can send enquiries.">
      <div className="form">
        {msg && <div className={msg.bad ? 'form-error' : 'form-ok'} role="status">{msg.text}</div>}
        <div className={`check ${user.mobile_verified ? 'done' : ''}`}><span className="dot" aria-hidden="true" />
          <span><strong>Mobile</strong> {user.mobile} — {user.mobile_verified ? 'confirmed' : 'confirm with an SMS code'}</span></div>
        {!user.mobile_verified && (
          <form onSubmit={checkOtp} style={{ display: 'grid', gap: 12 }} noValidate>
            <button className="btn quiet small" type="button" onClick={sendOtp} disabled={!!busy} style={{ justifySelf: 'start' }}>{busy === 'otp' ? 'Sending…' : sentOtp ? 'Send a new code' : 'Send me a code'}</button>
            {sentOtp && <>
              <Field id="otp" label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
              <div><button className="btn" disabled={code.length !== 6 || !!busy}>{busy === 'check' ? 'Checking…' : 'Confirm mobile'}</button></div>
            </>}
          </form>
        )}
        <div className={`check ${user.email_verified ? 'done' : ''}`}><span className="dot" aria-hidden="true" />
          <span><strong>E-mail</strong> {user.email} — {user.email_verified ? 'confirmed' : 'optional: open the link we e-mailed you'}</span></div>
        {!user.email_verified && <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button className="btn quiet small" type="button" onClick={resend} disabled={!!busy}>{busy === 'mail' ? 'Sending…' : 'Send the link again'}</button>
          <button className="btn quiet small" type="button" onClick={() => run('re', refreshMe)} disabled={!!busy}>I’ve opened it</button>
        </div>}
        {isVerified(user) && <div><Link className="btn" to={next || '/enquiry-list'}>{next ? 'Continue' : 'Go to your enquiry list'}</Link></div>}
      </div>
    </FormPage>
  );
}

export function VerifyEmail() {
  const [params] = useSearchParams();
  const { refreshMe } = useApp();
  const [state, setState] = useState('checking');
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current) return; ran.current = true;
    api('/auth/verify-email', { method: 'POST', body: { token: params.get('token') || '' } })
      .then(() => { setState('ok'); refreshMe(); }).catch((e) => setState(e.message));
  }, [params, refreshMe]);
  return (
    <FormPage title={state === 'ok' ? 'E-mail confirmed' : state === 'checking' ? 'Confirming your e-mail…' : 'This link did not work'}
      intro={state === 'ok' ? 'Thank you. Next, confirm your mobile number.' : state === 'checking' ? '' : state}>
      {state !== 'checking' && <div><Link className="btn" to="/account/verify">Continue</Link></div>}
    </FormPage>
  );
}

export function Forgot() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState('');
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault(); setError('');
    try { const r = await api('/auth/forgot-password', { method: 'POST', body: { email } }); setDone(r.message); } catch (err) { setError(err.message); }
  }
  return (
    <FormPage title="Reset your password" intro="Enter your e-mail and we will send a link to choose a new password.">
      <form className="form" onSubmit={submit} noValidate>
        {done ? <div className="form-ok" role="status">{done}</div> : error && <div className="form-error" role="alert">{error}</div>}
        <Field id="email" label="E-mail" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <div><button className="btn">Send reset link</button></div>
      </form>
    </FormPage>
  );
}

export function Reset() {
  const [params] = useSearchParams();
  const [password, setPassword] = useState('');
  const [state, setState] = useState(null);
  async function submit(e) {
    e.preventDefault();
    try { await api('/auth/reset-password', { method: 'POST', body: { token: params.get('token') || '', password } }); setState({ ok: true }); }
    catch (err) { setState({ text: err.message }); }
  }
  return (
    <FormPage title="Choose a new password">
      {state && state.ok ? <div className="form"><div className="form-ok" role="status">Password changed. Log in with your new password.</div><div><Link className="btn" to="/login">Log in</Link></div></div> : (
        <form className="form" onSubmit={submit} noValidate>
          {state && <div className="form-error" role="alert">{state.text}</div>}
          <Field id="password" label="New password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} help={PASSWORD_RULE} />
          <div><button className="btn">Save new password</button></div>
        </form>
      )}
    </FormPage>
  );
}

export function ChangePassword({ forced }) {
  const { setUser } = useApp();
  const [f, setF] = useState({ current_password: '', new_password: '', again: '' });
  const [state, setState] = useState(null);
  const msgRef = useRef(null);
  useEffect(() => { if (state && msgRef.current) msgRef.current.scrollIntoView({ block: 'nearest' }); }, [state]);   // keep the message in view
  async function submit(e) {
    e.preventDefault();
    // checked here first, so the message says what is actually wrong
    if (!f.current_password) return setState({ text: forced ? 'Type the temporary password you just logged in with.' : 'Type your current password.' });
    if (f.new_password && f.new_password === f.current_password) return setState({ text: forced
      ? 'The first box is for the temporary password you logged in with; the new password must be different from it.'
      : 'The new password must be different from your current one.' });
    if (f.new_password !== f.again) return setState({ text: 'The two new passwords are not the same. Type the new password again.' });
    try {
      const r = await api('/auth/change-password', { method: 'POST', body: { current_password: f.current_password, new_password: f.new_password } });
      setUser(r.user); setState({ ok: true }); setF({ current_password: '', new_password: '', again: '' });
    } catch (err) {
      setState({ text: err.code === 'BAD_PASSWORD' && forced ? 'The temporary password is not right. Type the password you just used on the login page.' : err.message });
    }
  }
  return (
    <form className="form" onSubmit={submit} noValidate>
      <h2 style={{ fontSize: '1.5rem' }}>{forced ? 'Choose your own password' : 'Change password'}</h2>
      {forced && <p>This account has a temporary password. Choose a new one to open the admin pages.</p>}
      {state && (state.ok ? <div className="form-ok" role="status" ref={msgRef}>Password changed.</div> : <div className="form-error" role="alert" ref={msgRef}>{state.text}</div>)}
      <Field id="current_password" label={forced ? 'Temporary password (the one you just logged in with)' : 'Current password'} type="password"
        autoComplete={forced ? 'off' : 'current-password'} value={f.current_password} onChange={(e) => setF({ ...f, current_password: e.target.value })}
        help={forced ? 'Not your new password: the one you typed on the login page a moment ago.' : undefined} />
      <Field id="new_password" label="New password" type="password" autoComplete="new-password" value={f.new_password} onChange={(e) => setF({ ...f, new_password: e.target.value })} help={PASSWORD_RULE} />
      <Field id="new_password_again" label="Type the new password again" type="password" autoComplete="new-password" value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} />
      <div><button className="btn">Change password</button></div>
    </form>
  );
}

export function Account() {
  const { user, logout } = useApp();
  const nav = useNavigate();
  const [enquiries, setEnquiries] = useState(null);
  useEffect(() => { if (user && user.role === 'customer') api('/enquiries').then((r) => setEnquiries(r.enquiries)).catch(() => setEnquiries([])); }, [user]);
  if (user === undefined) return <div className="wrap page-head"><p className="soft">Loading…</p></div>;
  if (!user) return <Navigate to="/login?next=/account" replace />;
  const out = async () => { await logout(); nav('/'); };

  return (
    <div className="wrap">
      <div className="page-head">
        <h1 style={{ fontSize: 'var(--size-section)' }}>{user.full_name}</h1>
        <p>{user.email}{user.mobile ? ` · ${user.mobile}` : ''}</p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {user.role === 'customer' && !isVerified(user) && <Link className="btn" to="/account/verify">Confirm your mobile number</Link>}
          {user.role === 'admin' && !user.must_change_password && <Link className="btn secondary" to="/admin">Open admin</Link>}
          {user.role === 'customer' && <Link className="btn quiet" to="/feedback#share">Share feedback</Link>}
          <button className="btn quiet" type="button" onClick={out}>Log out</button>
        </div>
      </div>
      {user.role === 'customer' && (
        <section style={{ display: 'grid', gap: 16, marginBottom: 56 }} aria-labelledby="enq">
          <h2 id="enq" style={{ fontSize: '1.75rem' }}>Your enquiries</h2>
          {!enquiries ? <p className="soft">Loading…</p> : enquiries.length === 0 ? <p>No enquiries yet. Send one from your <Link to="/wishlist">wishlist</Link>.</p> : (
            <div className="table-wrap">
              <table className="plain stack">
                <thead><tr><th>Reference</th><th>Date</th><th>Items</th><th className="r">Estimated total</th><th>Status</th></tr></thead>
                <tbody>{enquiries.map((e) => (
                  <tr key={e.reference}><td data-label="Reference">{e.reference}</td><td data-label="Date">{new Date(e.created_at).toLocaleDateString('en-IN')}</td>
                    <td data-label="Items" className="wide">{e.lines.map((l) => <div key={l.sku}>{l.quantity} × {l.description}</div>)}</td>
                    <td className="r" data-label="Estimated total">{rupees(e.estimated_total)}</td><td data-label="Status">{e.status}</td></tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </section>
      )}
      <section style={{ marginBottom: 24 }}><ChangePassword forced={user.must_change_password} /></section>
      {user.role === 'customer' && <DeleteAccount />}
    </div>
  );
}

// Delete my account (privacy right): asks for the password, then removes personal details.
function DeleteAccount() {
  const { setUser } = useApp();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  async function del(e) {
    e.preventDefault(); setErr('');
    try { await api('/auth/delete-account', { method: 'POST', body: { password: pw } }); setUser(null); nav('/', { replace: true }); }
    catch (x) { setErr(x.message); }
  }
  return (
    <section className="danger-zone" aria-labelledby="del-h">
      <h2 id="del-h" style={{ fontSize: '1.5rem' }}>Delete my account</h2>
      <p>This removes your name, e-mail, mobile number and enquiry list. Records of enquiries you already sent are kept without your details. This cannot be undone.</p>
      {!open ? <div><button className="btn quiet" type="button" onClick={() => setOpen(true)}>Delete my account…</button></div> : (
        <form className="form" onSubmit={del} noValidate>
          {err && <div className="form-error" role="alert">{err}</div>}
          <Field id="del_password" label="Your password, to confirm" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button className="btn danger" type="submit">Delete my account</button>
            <button className="btn quiet" type="button" onClick={() => setOpen(false)}>Keep my account</button>
          </div>
        </form>
      )}
    </section>
  );
}
