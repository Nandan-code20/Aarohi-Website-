import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { rupees } from '../api.js';
import { isVerified, useApp } from '../state.jsx';
import { Photo, Qty } from '../components/bits.jsx';
import { sendEnquiry } from './enquire.js';
import CatalogueViewer from '../catalogue/CatalogueViewer.jsx';
import { personalCatalogueSpec, UNLOCK_PIECES } from '../catalogue/catalogue.js';

import { EASE } from '../motion.js';

export default function Wishlist() {
  const { user, wishlist, setQuantity, removeItem, notify } = useApp();
  const nav = useNavigate();
  const [busy, setBusy] = useState(null);
  const from = useLocation().state;
  const [sent, setSent] = useState((from && from.sent) || null);   // set here, or by the side panel after sending
  const sentRef = useRef(null);
  useEffect(() => { if (sent && sentRef.current) { sentRef.current.scrollIntoView({ block: 'center' }); sentRef.current.focus(); } }, [sent]);
  const [cat_, setCatalogue] = useState(null);
  const [message, setMessage] = useState('');
  // many pieces? turn the list into a bulk / corporate quote request
  const toBulk = () => nav('/corporate-orders', { state: { products: wishlist.filter((i) => i.available).map((i) => `${i.description} × ${i.quantity}`).join('; '),
    quantity: wishlist.filter((i) => i.available).reduce((s, i) => s + i.quantity, 0) } });

  if (user === undefined) return <div className="wrap page-head"><p className="soft">Loading…</p></div>;

  const available = wishlist.filter((i) => i.available);
  const total = available.reduce((s, i) => s + i.line_total, 0);
  const pieces = available.reduce((s, i) => s + i.quantity, 0);

  async function enquire(channel) {
    if (!user) { nav('/register?next=/enquiry-list', { state: { reason: 'Create a free account to send your enquiry list. Your pieces stay in the list.' } }); return; }
    if (!isVerified(user)) { nav('/account/verify?next=/enquiry-list'); return; }
    setBusy(channel);
    try { setSent(await sendEnquiry(channel, { source: 'wishlist', ...(message.trim() ? { message: message.trim() } : {}) })); }
    catch (e) { notify(e.message, 'bad'); } finally { setBusy(null); }
  }
  const update = (fn) => fn.catch((e) => notify(e.message, 'bad'));

  return (
    <div className="wrap">
      <div className="page-head">
        <h1 style={{ fontSize: 'var(--size-section)' }}>Your enquiry list</h1>
        <p>{wishlist.length ? `${pieces} ${pieces === 1 ? 'piece' : 'pieces'}. Send them to us in one enquiry; nothing is paid online.` : 'Your list is empty.'}</p>
      </div>
      {sent && (
        <div className="form-ok enquiry-sent" role="status" tabIndex={-1} ref={sentRef}>
          <strong>Enquiry {sent.reference} saved.</strong>
          <p>{sent.channel === 'whatsapp'
            ? 'Now send the prepared message to Aarohi on WhatsApp. If WhatsApp did not open by itself, press the button.'
            : 'Now send the prepared e-mail from your e-mail app. If it did not open by itself, press the button.'}</p>
          <a className={`btn ${sent.channel === 'whatsapp' ? 'wa' : ''}`} href={sent.channel === 'whatsapp' ? sent.whatsapp_url : sent.email_url}
            target={sent.channel === 'whatsapp' ? '_blank' : undefined} rel="noopener">{sent.channel === 'whatsapp' ? 'Open WhatsApp' : 'Open e-mail'}</a>
        </div>
      )}
      {wishlist.length === 0 ? (
        <div className="empty"><p>Open a piece, choose its options and press “Add to enquiry”.</p><Link className="btn" to="/#collection">Browse the collection</Link></div>
      ) : (
        <div className="wl">
          <ul className="wl-list">
            <AnimatePresence initial={false}>
              {wishlist.map((i) => (
                <motion.li key={i.id} layout="position" className={`wl-item ${i.available ? '' : 'unavailable'}`}
                  exit={{ opacity: 0, transition: { duration: 0.2, ease: EASE } }} transition={{ layout: { duration: 0.2, ease: EASE } }}>
                  <div className="thumb"><Photo src={i.variant.photo || i.product.photo} alt="" /></div>
                  <div className="body">
                    <Link to={`/product/${i.product.slug}`}>{i.description}</Link>
                    {i.available ? <span className="num">{i.quantity} × {rupees(i.variant.price)} = <strong>{rupees(i.line_total)}</strong></span>
                      : <span className="small" style={{ color: 'var(--error)' }}>No longer available — not included in enquiries</span>}
                  </div>
                  <div className="right">
                    {i.available && <Qty value={i.quantity} label={`Quantity of ${i.description}`} onChange={(q) => update(setQuantity(i.id, q))} />}
                    <button type="button" className="link-btn small" onClick={() => update(removeItem(i.id))}>Remove</button>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          <aside className="wl-total" aria-labelledby="total-title">
            <h2 id="total-title" style={{ fontSize: '1.375rem' }}>Estimated total</h2>
            <div className="total" aria-live="polite">{rupees(total)}</div>
            <p className="small">The message lists each piece as quantity × price. We confirm availability, the final amount and delivery before you pay.</p>
            {!user && <p className="small">To send it, you will create a free account (name, e-mail, mobile). Your pieces stay in the list.</p>}
            {user && !isVerified(user) && <p className="small">Before sending, <Link to="/account/verify?next=/enquiry-list" style={{ color: 'inherit' }}>confirm your mobile number</Link> with a one-time code.</p>}
            <div className="field">
              <label htmlFor="enq-msg" className="small" style={{ color: 'inherit' }}>Message for the team (optional)</label>
              <textarea id="enq-msg" rows={2} maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="e.g. gift wrap, a note for the recipient, the date you need it" />
            </div>
            <button className="btn on-field" type="button" disabled={!available.length || !!busy} onClick={() => enquire('whatsapp')}>{busy === 'whatsapp' ? 'Opening WhatsApp…' : 'Send enquiry on WhatsApp'}</button>
            <button className="btn" type="button" disabled={!available.length || !!busy} onClick={() => enquire('email')}>{busy === 'email' ? 'Opening e-mail…' : 'Send enquiry by email'}</button>
            <button className="link-btn small" type="button" onClick={toBulk} style={{ color: 'inherit' }}>Need many? Ask for a bulk or corporate quote</button>
            <div className="wl-cat">
              <strong>Your own catalogue</strong>
              {pieces >= UNLOCK_PIECES ? <>
                <p className="small">A PDF with our covers and the pieces in your list, with prices and the estimated total.</p>
                <button className="btn on-field" type="button" onClick={() => setCatalogue({ spec: personalCatalogueSpec(wishlist, user || { full_name: 'you' }), downloadOnly: false })}>Preview my catalogue</button>
                <button className="btn on-field" type="button" onClick={() => setCatalogue({ spec: personalCatalogueSpec(wishlist, user || { full_name: 'you' }), downloadOnly: true })}>Download my catalogue</button>
              </> : <p className="small">Add {UNLOCK_PIECES - pieces} more {UNLOCK_PIECES - pieces === 1 ? 'piece' : 'pieces'} (6 or more in total) to download your own catalogue as a PDF.</p>}
            </div>
          </aside>
        </div>
      )}
      <CatalogueViewer spec={cat_ && cat_.spec} downloadOnly={cat_ && cat_.downloadOnly} filename={`Aarohi-Catalogue${user ? '-' + user.full_name.split(' ')[0] : ''}.pdf`} onClose={() => setCatalogue(null)} />
    </div>
  );
}
