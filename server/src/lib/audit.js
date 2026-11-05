const db = require('../db');
// Field-by-field difference between two records: {field: [before, after]}
function diff(before = {}, after = {}) {
  const out = {};
  for (const k of new Set([...Object.keys(before || {}), ...Object.keys(after || {})])) {
    if (['updated_at', 'updated_by', 'password_hash'].includes(k)) continue;
    const a = before ? before[k] : undefined, b = after ? after[k] : undefined;
    if (JSON.stringify(a) !== JSON.stringify(b)) out[k] = [a === undefined ? null : a, b === undefined ? null : b];
  }
  return out;
}
function log(user, entity, ref, action, changes) {
  db.get().prepare(`INSERT INTO change_log (user_id,user_email,entity,entity_ref,action,changes) VALUES (?,?,?,?,?,?)`)
    .run(user ? user.id : null, user ? user.email : 'system', entity, String(ref), action, changes ? JSON.stringify(changes) : null);
}
module.exports = { diff, log };
