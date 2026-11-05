// Shared by the header search (with suggestions) and the collection.
// Search that forgives: words people use for the same thing, and small spelling mistakes.
const SYNONYMS = { bag: ['tote', 'sling', 'pouch', 'bag', 'purse', 'kit'], bags: ['tote', 'sling', 'pouch', 'bag'], cover: ['sleeve'], case: ['sleeve', 'pouch', 'holder'],
  laptop: ['laptop'], tablet: ['tab'], ipad: ['tab'], notebook: ['diary', 'diaries'], diary: ['diaries'], journal: ['diaries'], lamp: ['diya'], lamps: ['diya'],
  diyas: ['diya'], purse: ['purse', 'pouch'], wallet: ['purse', 'pouch', 'card'], gift: ['combo', 'gift'], gifts: ['combo', 'gift'], hamper: ['combo'],
  table: ['runner', 'mats', 'coasters', 'linen'], keys: ['key'], mobile: ['phone'], toran: ['thorana'], torana: ['thorana'], painted: ['painted'], embroidery: ['embroidered'] };
export function lev(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
export function matches(p, term) {
  const words = [p.name, p.category, p.subcategory, p.short_description, ...(p.occasions || []), ...(p.fabrics || []), ...(p.colours || []),
    ...p.variants.flatMap((v) => [v.details, ...Object.values(v.options)])]
    .join(' ').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return term.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).every((t) => {
    const alts = [t, ...(SYNONYMS[t] || [])];
    return alts.some((a) => words.some((w) => w.startsWith(a) || (a.length >= 4 && lev(a, w.slice(0, a.length + 1)) <= 1) || (a.length >= 4 && lev(a, w) <= 1)));
  });
}


// Fabric and colour belong to variants: "Red" + "Canvas" shows a product only if one of its pieces is both.
export const hasTags = (v, fabric, colour) => (!fabric || (v.fabrics || []).includes(fabric)) && (!colour || (v.colours || []).includes(colour));
