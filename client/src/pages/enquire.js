import { api } from '../api.js';

// Saves the enquiry, then opens WhatsApp (new tab) or the e-mail app with the prepared message.
// The tab is opened before the request so pop-up blockers treat it as part of the click.
export async function sendEnquiry(channel, body) {
  const win = channel === 'whatsapp' ? window.open('', '_blank') : null;
  try {
    const r = await api('/enquiries', { method: 'POST', body: { channel, ...body } });
    if (channel === 'whatsapp') {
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
