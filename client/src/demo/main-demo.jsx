// PREVIEW ONLY: the real website with an in-browser pretend server (api-demo.js) and an on-screen inbox.
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import App from '../App.jsx';
import { inbox, onInbox } from './api-demo.js';
import './demo.css';

function DemoBar() {
  const nav = useNavigate();
  const [items, setItems] = useState([...inbox]);
  const [open, setOpen] = useState(false);
  useEffect(() => onInbox((x) => { setItems(x); setOpen(true); }), []);
  const last = items[0];
  return (
    <>
      <div className="demo-banner" role="note">
        <strong>Preview</strong>
        <span>Runs in your browser; data resets when you reload. Admin: <code>admin123@gmail.com</code> / <code>admin@123</code></span>
        <button type="button" onClick={() => setOpen(!open)}>Inbox{items.length ? ` (${items.length})` : ''}</button>
      </div>
      {open && (
        <aside className="demo-inbox" aria-label="Preview inbox">
          <div className="demo-inbox-head"><strong>Preview inbox</strong><button type="button" onClick={() => setOpen(false)} aria-label="Close inbox">Close</button></div>
          <p className="demo-note">E-mails, SMS codes and enquiry messages appear here instead of being sent.</p>
          {!last && <p className="demo-note">Nothing yet. Register an account to receive a confirmation e-mail.</p>}
          {items.slice(0, 4).map((m) => (
            <div className="demo-msg" key={m.id}>
              <span className="demo-kind">{m.kind === 'sms' ? 'SMS' : m.kind === 'email' ? 'E-mail' : m.to} · to {m.kind === 'enquiry' ? 'Aarohi' : m.to}</span>
              <strong>{m.subject}</strong>
              {m.code && <span className="demo-code">{m.code}</span>}
              {m.link && <button type="button" onClick={() => { nav(m.link); setOpen(false); }}>{m.linkLabel}</button>}
              {m.text && <pre>{m.text}</pre>}
            </div>
          ))}
        </aside>
      )}
    </>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <MemoryRouter><App><DemoBar /></App></MemoryRouter>
  </StrictMode>,
);
