import { api } from '../api.js';
import { track } from '../lib/analytics.js';
import { leave } from '../lib/leave.js';

// Saves the enquiry, then asks "You are leaving the Aarohi website" (lib/leave.js); on Continue WhatsApp opens in a
// new tab, or the e-mail app with the prepared message. Opening on that second click also keeps pop-up blockers
// happy. If the visitor stays, the enquiry list still shows an "Open WhatsApp" / "Open e-mail" button.
// guest = true: sent without an account (name + phone in `body`, POST /enquiries/guest).
export async function sendEnquiry(channel, body, { guest = false } = {}) {
  const r = await api(guest ? '/enquiries/guest' : '/enquiries', { method: 'POST', body: { channel, ...body } });
  // analytics (only with consent): how it was sent, number of lines and the estimated value — nothing personal
  track('enquiry_submit', { method: channel, items: r.lines ? r.lines.length : 0, value: r.estimated_total, currency: 'INR' });
  if (channel === 'whatsapp') track('whatsapp_click', { link_location: 'enquiry' });
  leave(channel === 'whatsapp' ? r.whatsapp_url : r.email_url);
  return { ...r, channel };
}
