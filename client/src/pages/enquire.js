import { api } from '../api.js';
import { track } from '../lib/analytics.js';

// Saves the enquiry, then opens WhatsApp (new tab) or the e-mail app with the prepared message.
// The tab is opened before the request so pop-up blockers treat it as part of the click.
// If the browser still blocks it, the enquiry list shows an "Open WhatsApp" button (a plain link always works).
// The claude.ai preview runs in a frame that may not open windows or leave the page, so there only that button is used.
const PREVIEW = !!import.meta.env.VITE_PREVIEW;
// guest = true: sent without an account (name + phone in `body`, POST /enquiries/guest).
export async function sendEnquiry(channel, body, { guest = false } = {}) {
  const win = channel === 'whatsapp' && !PREVIEW ? window.open('', '_blank') : null;
  try {
    const r = await api(guest ? '/enquiries/guest' : '/enquiries', { method: 'POST', body: { channel, ...body } });
    // analytics (only with consent): how it was sent, number of lines and the estimated value — nothing personal
    track('enquiry_submit', { method: channel, items: r.lines ? r.lines.length : 0, value: r.estimated_total, currency: 'INR' });
    if (channel === 'whatsapp') track('whatsapp_click', { link_location: 'enquiry' });
    if (PREVIEW) { /* nothing opened automatically; the enquiry list shows the button */ }
    else if (channel === 'whatsapp') {
      if (win) { win.opener = null; win.location.href = r.whatsapp_url; } else window.location.href = r.whatsapp_url;
    } else {
      window.location.href = r.email_url;
    }
    return { ...r, channel };
  } catch (e) {
    if (win) win.close();
    throw e;
  }
}
