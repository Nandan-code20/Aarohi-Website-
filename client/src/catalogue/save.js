// Saves a generated file. Inside the claude.ai preview the page asks the viewer through the `downloads`
// capability; on the real website it is an ordinary browser download.
export async function saveFile(filename, blob) {
  if (window.claude && typeof window.claude.use === 'function') {
    const dl = await window.claude.use('downloads');
    if (dl) {
      try { await dl.save({ filename, data: blob }); return 'saved'; }
      catch (e) { if (e && e.code === 'declined') return 'declined'; throw new Error('This preview could not save the file. Use the real website to download it.'); }
    }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'saved';
}
