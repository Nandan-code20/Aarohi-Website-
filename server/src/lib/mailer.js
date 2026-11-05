// E-mail sender. MAIL_TRANSPORT=console logs instead of sending (development / until SMTP details arrive).
const nodemailer = require('nodemailer');
const config = require('../config');

const outbox = []; // last messages, used by tests and handy when debugging
let transporter;
function getTransport() {
  if (transporter) return transporter;
  if (config.mail.transport === 'smtp') {
    transporter = nodemailer.createTransport({
      host: config.mail.host, port: config.mail.port, secure: config.mail.secure,
      auth: config.mail.user ? { user: config.mail.user, pass: config.mail.pass } : undefined,
    });
  }
  return transporter;
}
// attachments (optional): [{ filename, content: Buffer, contentType }] — e.g. a custom order's reference image for the team
async function send({ to, subject, text, attachments }) {
  const msg = { from: config.mail.from, to, subject, text, ...(attachments && attachments.length ? { attachments } : {}) };
  outbox.push(msg); if (outbox.length > 50) outbox.shift();
  const t = getTransport();
  if (!t) {
    if (process.env.NODE_ENV !== 'test') console.log(`\n[mail:console] To: ${to}\nSubject: ${subject}\n${text}\n${(attachments || []).map((a) => `[attachment: ${a.filename}, ${a.content.length} bytes]\n`).join('')}`);
    return;
  }
  await t.sendMail(msg);
}
module.exports = { send, outbox };
