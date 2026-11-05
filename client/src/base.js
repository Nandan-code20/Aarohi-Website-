// Where the website lives. On dsfindia.org it is /aarohi (vite.config.js `base`); the preview build uses /.
// Every image, PDF and API address goes through these helpers so the site works under any path.
export const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');          // '' or '/aarohi'
export const asset = (p) => {
  if (!p || /^(data:|blob:|https?:)/.test(p) || (BASE && p.startsWith(BASE + '/'))) return p;
  return BASE + p;
};
