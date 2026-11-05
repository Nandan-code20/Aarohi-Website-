// Small text helpers shared by the seed script and the admin API.
function slugify(s) {
  return String(s).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);
}
// Indian 10-digit numbers become +91XXXXXXXXXX; other numbers must already be in +<country><number> form.
function normaliseMobile(input) {
  const raw = String(input || '').replace(/[\s()-]/g, '');
  if (/^[6-9]\d{9}$/.test(raw)) return '+91' + raw;
  if (/^0[6-9]\d{9}$/.test(raw)) return '+91' + raw.slice(1);
  if (/^91[6-9]\d{9}$/.test(raw)) return '+' + raw;
  if (/^\+[1-9]\d{7,14}$/.test(raw)) return raw;
  return null;
}
// Fabric / colour lists typed by the team ("cotton, Zari ; cotton") → "Cotton, Zari" (trimmed, first letter capital,
// no repeats ignoring case, at most 6 entries of up to 30 characters). Empty → null.
function tagList(input) {
  const seen = new Set(), out = [];
  for (const raw of String(input == null ? '' : input).split(/[,;\n]/)) {
    const t = raw.trim().replace(/\s+/g, ' ').slice(0, 30);
    if (!t || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase()); out.push(t[0].toUpperCase() + t.slice(1));
    if (out.length === 6) break;
  }
  return out.length ? out.join(', ') : null;
}
const splitTags = (s) => (s ? String(s).split(',').map((x) => x.trim()).filter(Boolean) : []);
const rupees = (n) => '₹' + Number(n).toLocaleString('en-IN');
module.exports = { slugify, normaliseMobile, rupees, tagList, splitTags };
