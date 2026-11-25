import { BASE } from '../base.js';
import { saveFile } from '../catalogue/save.js';

// Downloads an admin Excel file (exports, the dashboard report, the offline-sales template).
export async function downloadFile(path, filename) {
  if (import.meta.env.VITE_PREVIEW) throw new Error('Spreadsheet downloads work on the real website, not in this preview.');
  const res = await fetch(`${BASE}${path}`, { credentials: 'same-origin' });
  if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(j.message || 'Download failed.'); }
  await saveFile(filename, await res.blob());
}
