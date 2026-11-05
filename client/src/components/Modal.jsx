import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

// Pop-up window in the website.zip style (also the gallery lightbox: lightbox prop).
//   <Modal open={open} onClose={() => setOpen(false)} label="Photo of the tote bag" lightbox>
//     <img … />
//   </Modal>
// Behaviour: closes on Esc, on the dark backdrop and on the round close button;
// Tab stays inside while open; the page behind does not scroll;
// focus goes back to whatever opened it.
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const EASE = [0.16, 1, 0.3, 1];

export default function Modal({ open, onClose, label, labelledBy, lightbox = false, className = '', children }) {
  const box = useRef(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    const prev = { overflow: document.body.style.overflow, pad: document.body.style.paddingRight };
    document.body.style.overflow = 'hidden';
    if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`; // no jump when the scrollbar disappears
    const t = setTimeout(() => { const el = box.current; if (el) (el.querySelector('[data-autofocus]') || el).focus(); }, 20);

    function onKey(e) {
      if (e.key === 'Escape') { e.stopPropagation(); onClose && onClose(); return; }
      if (e.key !== 'Tab' || !box.current) return;
      const items = [...box.current.closest('.modal').querySelectorAll(FOCUSABLE)].filter((n) => n.getClientRects().length > 0);
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0]; const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    document.addEventListener('keydown', onKey, true);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prev.overflow; document.body.style.paddingRight = prev.pad;
      if (opener && opener.focus) opener.focus();
    };
  }, [open, onClose]);

  const fade = { initial: { opacity: 0 }, animate: { opacity: 1, transition: { duration: 0.32, ease: EASE } }, exit: { opacity: 0, transition: { duration: 0.18, ease: EASE } } };
  const pop = reduce ? fade : {
    initial: { opacity: 0, transform: 'scale(0.96)' },
    animate: { opacity: 1, transform: 'scale(1)', transition: { duration: 0.32, ease: EASE } },
    exit: { opacity: 0, transform: 'scale(0.98)', transition: { duration: 0.18, ease: EASE } },
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className={`modal ${lightbox ? 'is-lightbox' : ''} ${className}`} key="modal">
          <motion.div className="modal-backdrop" onClick={onClose} {...fade} />
          <motion.button type="button" className="modal-close" onClick={onClose} aria-label="Close" {...fade}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </motion.button>
          <motion.div ref={box} className="modal-box" role="dialog" aria-modal="true" aria-label={labelledBy ? undefined : label} aria-labelledby={labelledBy} tabIndex={-1} {...pop}>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
