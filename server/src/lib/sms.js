// SMS sender for mobile OTP. Provider not chosen yet, so only "console" exists.
// To add one (e.g. MSG91, Twilio, AWS SNS): add a function to `providers` with the same signature
// and set SMS_PROVIDER=<name> plus that provider's keys in the environment.
const config = require('../config');
const outbox = [];
const providers = {
  async console(to, text) {
    if (process.env.NODE_ENV !== 'test') console.log(`\n[sms:console] To: ${to}\n${text}\n`);
  },
};
async function send(to, text) {
  outbox.push({ to, text }); if (outbox.length > 50) outbox.shift();
  const p = providers[config.sms.provider];
  if (!p) throw new Error(`Unknown SMS_PROVIDER "${config.sms.provider}"`);
  await p(to, text);
}
module.exports = { send, outbox };
