import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { renderPages, toPdf } from './catalogue.js';
import { saveFile } from './save.js';
import { useApp } from '../state.jsx';
import { EASE } from '../motion.js';
import { asset } from '../base.js';

// Full-screen preview of a generated catalogue with a Download button.
// `spec` null = closed. `downloadOnly` builds and saves without showing the pages.
export default function CatalogueViewer({ spec, filename, onClose, downloadOnly }) {
  const { notify } = useApp();
  const [pages, setPages] = useState(null);
  const [progress, setProgress] = useState([0, 0]);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const closeRef = useRef(null);
  const lastFocus = useRef(null);

  useEffect(() => {
    if (!spec) return undefined;
    let live = true;
    setPages(null); setError(null); setProgress([0, 0]);
    renderPages(spec, (d, t) => live && setProgress([d, t]))
      .then(async (p) => {
        if (!live) return;
        if (downloadOnly) { await download(p); onClose(); } else setPages(p);
      })
      .catch((e) => live && setError(e.message || 'Could not build the catalogue.'));
    return () => { live = false; };
  }, [spec]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!spec || downloadOnly) return undefined;
    lastFocus.current = document.activeElement;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    setTimeout(() => closeRef.current && closeRef.current.focus(), 0);
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; if (lastFocus.current) lastFocus.current.focus(); };
  }, [spec, downloadOnly, onClose]);

  async function download(p = pages) {
    setSaving(true);
    try {
      const blob = spec.pdfUrl ? await fetch(asset(spec.pdfUrl)).then((x) => { if (!x.ok) throw new Error('The catalogue file is missing.'); return x.blob(); }) : await toPdf(p);
      const r = await saveFile(filename, blob);
      if (r === 'saved') notify(`Catalogue saved: ${filename}`);
    } catch (e) { notify(e.message, 'bad'); } finally { setSaving(false); }
  }

  if (downloadOnly) {
    return spec ? <div className="cat-busy" role="status">{error || `Preparing PDF… page ${progress[0]} of ${progress[1] || '…'}`}</div> : null;
  }

  return (
    <AnimatePresence>
      {spec && (
        <motion.div className="cat-overlay" role="dialog" aria-modal="true" aria-labelledby="cat-title"
          initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.2, ease: EASE } }} exit={{ opacity: 0, transition: { duration: 0.15, ease: EASE } }}>
          <div className="cat-bar">
            <h2 id="cat-title">{spec.kind === 'personal' ? 'Your catalogue' : spec.kind === 'original' ? 'Aarohi catalogue 2026' : 'Aarohi catalogue — today’s collection'}</h2>
            <span className="small">{pages ? `${pages.length} pages · A4` : ''}</span>
            <button className="btn small" type="button" onClick={() => download()} disabled={!pages || saving}>{saving ? 'Preparing PDF…' : 'Download PDF'}</button>
            <button className="btn quiet small" type="button" ref={closeRef} onClick={onClose}>Close</button>
          </div>
          <div className="cat-pages">
            {error ? <p className="cat-msg">{error}</p>
              : !pages ? <p className="cat-msg" aria-live="polite">{spec.kind === 'original' ? 'Opening the catalogue…' : `Building the catalogue… page ${progress[0]} of ${progress[1] || '…'}`}</p>
              : pages.map((src, i) => <img key={i} src={asset(src)} alt={i === 0 ? 'Front cover' : i === pages.length - 1 ? 'Back cover' : `Page ${i + 1}`} />)}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
