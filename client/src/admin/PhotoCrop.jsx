import { useCallback, useEffect, useRef, useState } from 'react';
import Modal from '../components/Modal.jsx';

// Crop window for product photos (owner, 4 Dec 2026): the frame is fixed square (1:1, the shape of the website's tiles
// and product page); the admin zooms in or out and drags the photo to choose what shows. The result is always
// 1600 × 1600 px, whatever was chosen; the server also makes every photo that size.
export const PHOTO_SIZE = 1600;
export const PHOTO_GUIDE = 'Square photo, at least 1200 × 1200 px (best 1600 × 1600 px), JPEG, PNG or WebP, up to 10 MB. You can zoom and choose the part to show after picking it; every photo is saved at 1600 × 1600 px.';
const MAX_ZOOM = 4;

export default function PhotoCrop({ file, title, onCancel, onDone }) {
  const [img, setImg] = useState(null);           // { el, w, h, url }
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 }); // top-left of the photo inside the frame, in screen px
  const [busy, setBusy] = useState(false);
  const frame = useRef(null);
  const [size, setSize] = useState(320);          // frame size on screen
  const drag = useRef(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const el = new Image();
    el.onload = () => setImg({ el, w: el.naturalWidth, h: el.naturalHeight, url });
    el.onerror = () => setError('That file is not a readable picture.');
    el.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  // the square fills the window's width (up to 380 px), measured from the box itself so it fits any phone
  const box = useRef(null);
  useEffect(() => {
    const el = box.current; if (!el) return undefined;
    const fit = () => setSize(Math.max(160, Math.min(380, Math.floor(el.clientWidth) - 8)));
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  }, []);

  const base = img ? size / Math.min(img.w, img.h) : 1;   // zoom 1 = the photo just covers the square
  const clamp = useCallback((p, z) => {
    if (!img) return p;
    const W = img.w * base * z, H = img.h * base * z;
    return { x: Math.min(0, Math.max(size - W, p.x)), y: Math.min(0, Math.max(size - H, p.y)) };
  }, [img, base, size]);
  // centre the photo when it is loaded or the frame changes size
  useEffect(() => { if (img) { setZoom(1); setPos(clamp({ x: (size - img.w * base) / 2, y: (size - img.h * base) / 2 }, 1)); } }, [img, size]); // eslint-disable-line react-hooks/exhaustive-deps

  const zoomTo = (z) => {
    const nz = Math.min(MAX_ZOOM, Math.max(1, z));
    // keep the middle of the frame on the same spot of the photo
    const cx = (size / 2 - pos.x) / (base * zoom), cy = (size / 2 - pos.y) / (base * zoom);
    setPos(clamp({ x: size / 2 - cx * base * nz, y: size / 2 - cy * base * nz }, nz)); setZoom(nz);
  };
  const move = (dx, dy) => setPos((p) => clamp({ x: p.x + dx, y: p.y + dy }, zoom));
  const onPointerDown = (e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY }; };
  const onPointerMove = (e) => { if (!drag.current) return; move(e.clientX - drag.current.x, e.clientY - drag.current.y); drag.current = { x: e.clientX, y: e.clientY }; };
  const onPointerUp = () => { drag.current = null; };
  const onKey = (e) => {
    const step = e.shiftKey ? 40 : 10;
    const k = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
    if (k) { e.preventDefault(); move(...k); }
    if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomTo(zoom + 0.25); }
    if (e.key === '-') { e.preventDefault(); zoomTo(zoom - 0.25); }
  };
  const onWheel = (e) => { e.preventDefault(); zoomTo(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); };
  useEffect(() => {   // wheel needs a non-passive listener to stop the page scrolling while zooming
    const el = frame.current; if (!el) return undefined;
    el.addEventListener('wheel', onWheel, { passive: false }); return () => el.removeEventListener('wheel', onWheel);
  });

  async function use() {
    setBusy(true);
    try {
      const scale = base * zoom, side = size / scale;
      const canvas = document.createElement('canvas'); canvas.width = PHOTO_SIZE; canvas.height = PHOTO_SIZE;
      const ctx = canvas.getContext('2d'); ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
      ctx.drawImage(img.el, -pos.x / scale, -pos.y / scale, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
      await onDone(canvas.toDataURL('image/jpeg', 0.92));
    } finally { setBusy(false); }
  }

  const small = img && Math.min(img.w, img.h) < 800;
  return (
    <Modal open onClose={onCancel} labelledBy="crop-title" className="crop-modal">
      <div className="crop-box" ref={box}>
        <h2 id="crop-title">Crop the photo{title ? ` — ${title}` : ''}</h2>
        <p className="small soft" id="crop-help">The frame is square, like the website. Drag the photo (or use the arrow keys) to choose what shows; zoom in or out with the buttons, the slider or the mouse wheel.</p>
        {error ? <p className="err" role="alert">{error}</p> : !img ? <p className="soft">Loading the photo…</p> : (
          <>
            <div className="crop-frame" ref={frame} style={{ width: size, height: size }} tabIndex={0} role="img"
              aria-label={`Photo inside the square frame, zoom ${Math.round(zoom * 100)}%. Arrow keys move it; plus and minus zoom.`}
              aria-describedby="crop-help" onKeyDown={onKey} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
              <img src={img.url} alt="" draggable="false" style={{ width: img.w * base * zoom, height: img.h * base * zoom, transform: `translate(${pos.x}px, ${pos.y}px)` }} />
            </div>
            <div className="crop-zoom">
              <button type="button" className="btn ghost small" onClick={() => zoomTo(zoom - 0.25)} disabled={zoom <= 1}>Zoom out</button>
              <label className="visually-hidden" htmlFor="crop-z">Zoom</label>
              <input id="crop-z" type="range" min="1" max={MAX_ZOOM} step="0.01" value={zoom} onChange={(e) => zoomTo(Number(e.target.value))} />
              <button type="button" className="btn ghost small" onClick={() => zoomTo(zoom + 0.25)} disabled={zoom >= MAX_ZOOM}>Zoom in</button>
            </div>
            <p className="small">Your photo: {img.w} × {img.h} px → saved as {PHOTO_SIZE} × {PHOTO_SIZE} px.</p>
            {small && <p className="small crop-warn" role="status">This photo is small. It will be enlarged and may look blurry on big screens; a photo of at least 1200 × 1200 px is best.</p>}
          </>
        )}
        <div className="crop-actions">
          <button type="button" className="btn" onClick={use} disabled={!img || busy} data-autofocus>{busy ? 'Saving…' : 'Use this photo'}</button>
          <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>Cancel</button>
        </div>
      </div>
    </Modal>
  );
}
