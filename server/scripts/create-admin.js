// Creates (or resets) the admin account. No admin credentials live in the code.
// Usage:  npm run create-admin -- you@dsfindia.org          (asks for the password; nothing lands in the shell history)
//    or:  ADMIN_EMAIL=you@example.org ADMIN_PASSWORD='...' npm run create-admin
//    or:  npm run create-admin -- you@example.org 'password'   (fine on your own computer)
// The admin must change this password at first login (pass --permanent to skip that).
// With NODE_ENV=production the documented test login (admin123@gmail.com / admin@123) and test addresses are refused.
const db = require('../src/db');
const { hashPassword } = require('../src/lib/security');
const audit = require('../src/lib/audit');

async function createAdmin(email, password, { temporary = true, name = 'Aarohi Admin', production = process.env.NODE_ENV === 'production' } = {}) {
  email = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Give a valid admin e-mail (ADMIN_EMAIL).');
  if (!password || password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) throw new Error('Admin password needs 8+ characters with a letter and a number.');
  if (production) {
    const { TEST_ADMIN, TEST_EMAIL } = require('./launch-check');
    if (email === TEST_ADMIN || TEST_EMAIL.test(email)) throw new Error(`${email} is a test address. On the live site use a real DSF e-mail.`);
    if (password === 'admin@123' || password.length < 12) throw new Error('On the live site the admin password needs 12 or more characters (and not the test password).');
  }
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
  const email = args[0] || process.env.ADMIN_EMAIL;
  const given = args[1] || process.env.ADMIN_PASSWORD;
  (given ? Promise.resolve(given) : askTwice())
    .then((pw) => createAdmin(email, pw, { temporary: !process.argv.includes('--permanent') }))
    .then((r) => console.log(`Admin ${r.created ? 'created' : 'updated'}: ${email}${process.argv.includes('--permanent') ? '' : ' (must change password at first login)'}`))
    .catch((e) => { console.error(e.message); process.exit(1); })
    .finally(() => db.close());
}
module.exports = { createAdmin };

// Asks for the password twice without showing it (only when run by a person at a terminal).
function ask(question) {
  return new Promise((resolve) => {
    const rl = require('readline').createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(question)) process.stdout.write(s); };   // hide what is typed
    rl.question(question, (a) => { rl.close(); process.stdout.write('\n'); resolve(a); });
  });
}
async function askTwice() {
  if (!process.stdin.isTTY) throw new Error('Give the password: ADMIN_PASSWORD=... or as the second argument.');
  const a = await ask('Password for the new admin (not shown): ');
  const b = await ask('Type it again: ');
  if (a !== b) throw new Error('The two passwords are different. Nothing was changed.');
  return a;
}
