// Creates (or resets) the admin account. No admin credentials live in the code.
// Usage:  ADMIN_EMAIL=you@example.org ADMIN_PASSWORD='...' npm run create-admin
//    or:  npm run create-admin -- you@example.org 'password'
// The admin must change this password at first login (pass --permanent to skip that).
const db = require('../src/db');
const { hashPassword } = require('../src/lib/security');
const audit = require('../src/lib/audit');

async function createAdmin(email, password, { temporary = true, name = 'Aarohi Admin' } = {}) {
  email = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Give a valid admin e-mail (ADMIN_EMAIL).');
  if (!password || password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) throw new Error('Admin password needs 8+ characters with a letter and a number.');
  const d = db.open();
  const hash = await hashPassword(password);
  const existing = d.prepare(`SELECT * FROM users WHERE email=?`).get(email);
  if (existing) {
    d.prepare(`UPDATE users SET role='admin', password_hash=?, must_change_password=?, is_disabled=0, failed_logins=0, locked_until=NULL, email_verified_at=COALESCE(email_verified_at,?), updated_at=? WHERE id=?`)
      .run(hash, temporary ? 1 : 0, db.now(), db.now(), existing.id);
    d.prepare(`DELETE FROM sessions WHERE user_id=?`).run(existing.id);
    audit.log(null, 'user', existing.id, 'admin_reset', null);
    return { id: existing.id, created: false };
  }
  const info = d.prepare(`INSERT INTO users (role,full_name,email,password_hash,email_verified_at,must_change_password) VALUES ('admin',?,?,?,?,?)`)
    .run(name, email, hash, db.now(), temporary ? 1 : 0);
  audit.log(null, 'user', info.lastInsertRowid, 'admin_create', null);
  return { id: info.lastInsertRowid, created: true };
}

if (require.main === module) {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const email = args[0] || process.env.ADMIN_EMAIL, pw = args[1] || process.env.ADMIN_PASSWORD;
  createAdmin(email, pw, { temporary: !process.argv.includes('--permanent') })
    .then((r) => console.log(`Admin ${r.created ? 'created' : 'updated'}: ${email}${process.argv.includes('--permanent') ? '' : ' (must change password at first login)'}`))
    .catch((e) => { console.error(e.message); process.exit(1); })
    .finally(() => db.close());
}
module.exports = { createAdmin };
