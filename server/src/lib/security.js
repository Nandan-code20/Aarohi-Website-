const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const ROUNDS = Number(process.env.BCRYPT_ROUNDS || 12);
const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const hashPassword = (pw) => bcrypt.hash(pw, ROUNDS);
const checkPassword = (pw, hash) => bcrypt.compare(pw, hash);
const otpCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');
// constant-time string compare
function safeEqual(a, b) {
  const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
module.exports = { randomToken, sha256, hashPassword, checkPassword, otpCode, safeEqual };
