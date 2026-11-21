import { useEffect, useRef, useState } from 'react';
import Modal from './Modal.jsx';
import { destination, isOutside, openOutside, setSkipNotice, skipNotice } from '../lib/leave.js';

// The notice shown before any link leaves the website (see lib/leave.js). Not on the admin pages, where the team
// replies to customers on WhatsApp many times a day. A link with data-no-leave is not caught.
export default function LeaveDialog({ admin }) {
  const [url, setUrl] = useState(null);
  const [dontAsk, setDontAsk] = useState(false);
  const adminRef = useRef(admin);
  adminRef.current = admin;

  useEffect(() => {
    // asked before and "Don't ask again" ticked: straight to the new tab (still never inside this website)
    const ask = (u) => { if (skipNotice()) openOutside(u); else { setDontAsk(false); setUrl(u); } };
    const onAsk = (e) => ask(e.detail.url);
    const onClick = (e) => {
      if (e.defaultPrevented || e.button > 0 || adminRef.current) return;
      const a = e.target instanceof Element && e.target.closest('a[href]');
      if (!a || a.hasAttribute('data-no-leave') || a.hasAttribute('download')) return;
      const href = a.getAttribute('href');
      if (!isOutside(href)) return;
      e.preventDefault();
      ask(a.href);
    };
    window.addEventListener('aarohi:leave', onAsk);
    document.addEventListener('click', onClick);
    return () => { window.removeEventListener('aarohi:leave', onAsk); document.removeEventListener('click', onClick); };
  }, []);

  const to = url ? destination(url) : null;
  const go = () => { const u = url; if (dontAsk) setSkipNotice(true); setUrl(null); openOutside(u); };
  return (
    <Modal open={!!url} onClose={() => setUrl(null)} labelledBy="leave-title" className="leave-modal">
      {to && (
        <div className="leave-box">
          <h2 id="leave-title">You are leaving the Aarohi website</h2>
          <p>{to.kind === 'email'
            ? 'Your e-mail app opens with the message ready. This page stays as it is.'
            : `${to.kind === 'whatsapp' ? 'WhatsApp' : to.name} opens in a new tab. Aarohi stays open in this one, so you can come back any time.`}</p>
          {to.kind === 'web' && <p className="small soft leave-url">{url}</p>}
          <label className="check-line small leave-skip"><input type="checkbox" checked={dontAsk} onChange={(e) => setDontAsk(e.target.checked)} />
            <span>Don’t ask again during this visit</span></label>
          <div className="leave-actions">
            <button type="button" className="btn" onClick={go} data-autofocus>{to.button}</button>
            <button type="button" className="btn ghost" onClick={() => setUrl(null)}>Stay on Aarohi</button>
          </div>
        </div>
      )}
    </Modal>
  );
}
