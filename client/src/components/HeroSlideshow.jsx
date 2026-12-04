import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { asset } from '../base.js';

const IN_OUT = [0.77, 0, 0.175, 1];   // on-screen movement: ease-in-out (animate skill)
const EVERY = 5500;                   // ms per slide

// Front-page slideshow of the products the team picked (Admin → Products → front-page slideshow).
// Pauses on hover, keyboard focus and the Pause button; never moves by itself for visitors who reduce motion
// (WCAG 2.2.2: moving content needs a way to pause it).
// The state lives in useSlides() so the big picture and the small picture beside it (HeroSmall) always show the
// same piece and change at the same moment, in the same direction, with the same movement (owner, 21 Nov 2026).
export function useSlides(products) {
  const slides = (products || []).filter((p) => p.featured > 0 && p.photo).sort((a, b) => a.featured - b.featured);
  const reduce = useReducedMotion();
  // phones: no slow zoom on each photo (a large image scaling for 6 s is heavy work for low-end phones)
  const small = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 600px)').matches;
  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const [paused, setPaused] = useState(false);
  const [hold, setHold] = useState(false);          // pointer over it or keyboard focus inside
  const n = slides.length;
  const auto = n > 1 && !reduce && !paused && !hold;
  const started = useRef(false);

  useEffect(() => { if (i >= n && n) setI(0); }, [n, i]);
  useEffect(() => {
    if (!auto) return undefined;
    const t = setTimeout(() => { started.current = true; setDir(1); setI((x) => (x + 1) % n); }, EVERY);
    return () => clearTimeout(t);
  }, [auto, i, n]);
  const go = (d) => { started.current = true; setDir(d); setI((x) => (x + d + n) % n); };
  const index = Math.min(i, Math.max(n - 1, 0));
  // the same movement for both pictures
  const move = reduce
    ? { initial: { opacity: 0 }, animate: { opacity: 1, transition: { duration: 0.4 } }, exit: { opacity: 0, transition: { duration: 0.4 } } }
    : {
        initial: (d) => ({ transform: `translateX(${d * 100}%)` }),
        animate: { transform: 'translateX(0%)', transition: { duration: 0.85, ease: IN_OUT } },
        exit: (d) => ({ transform: `translateX(${d * -100}%)`, transition: { duration: 0.85, ease: IN_OUT } }),
      };
  return { products, slides, n, index, slide: slides[index], dir, go, paused, setPaused, setHold, auto, reduce, small, started, move };
}

export default function HeroSlideshow({ show, fallback }) {
  const { products, slides, n, index, slide, dir, go, paused, setPaused, setHold, auto, reduce, small, started, move } = show;

  // While the products are not known yet, an empty panel of the same size (no stand-in photo that would then be
  // swapped for a different one, which looked like a glitch). Only with no slideshow picks at all: the stand-in photo.
  if (!products) return <figure className="hero-photo" aria-hidden="true" />;
  if (!n) return <figure className="hero-photo"><img src={asset(fallback)} alt="Hand-painted Aarohi sling bags laid out among marigolds and diyas" /></figure>;

  return (
    <section className="hero-photo hero-show" aria-roledescription="carousel" aria-label="Pieces from the collection"
      onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}
      onFocus={() => setHold(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setHold(false); }}>
      <AnimatePresence initial={false} custom={dir}>
        <motion.div key={slide.slug} className="slide" custom={dir} variants={{ initial: move.initial, animate: move.animate, exit: move.exit }}
          initial="initial" animate="animate" exit="exit" role="group" aria-roledescription="slide" aria-label={`${index + 1} of ${n}: ${slide.name}`}>
          <Link to={`/product/${slide.slug}`} tabIndex={-1} aria-hidden="true" className="slide-pic">
            {collageOf(slide).length > 1 ? <Collage photos={collageOf(slide)} /> : (
              <motion.img src={asset(slide.photo)} srcSet={slide.photo_srcset || undefined} sizes="(max-width: 860px) 100vw, 62vw" alt="" draggable="false"
                initial={reduce || small || !started.current ? false : { transform: 'scale(1.06)' }}
                animate={reduce || small ? undefined : { transform: 'scale(1)', transition: { duration: 6, ease: [0.23, 1, 0.32, 1] } }} />)}
          </Link>
          <div className="slide-caption">
            <Link to={`/product/${slide.slug}`}>{slide.name}</Link>
            {(slide.short_description || slide.variants[0].short_description) && <span className="slide-desc">{slide.short_description || slide.variants[0].short_description}</span>}
          </div>
        </motion.div>
      </AnimatePresence>
      {n > 1 && (
        <div className="show-controls">
          <button type="button" onClick={() => go(-1)} aria-label="Previous piece">‹</button>
          {!reduce && <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? 'Play the slideshow' : 'Pause the slideshow'}>{paused ? '▶' : '❚❚'}</button>}
          <button type="button" onClick={() => go(1)} aria-label="Next piece">›</button>
          <span className="show-dots" aria-hidden="true">{slides.map((s, k) => <i key={s.slug} className={k === index ? 'on' : ''} />)}</span>
        </div>
      )}
      <p className="visually-hidden" aria-live={auto ? 'off' : 'polite'}>{`${slide.name}, ${index + 1} of ${n}`}</p>
    </section>
  );
}

// Big picture (owner, 4 Dec 2026): a collage of the same product's variants — its cover photo and the variants' own
// photos (Admin → Products → each variant's photo), up to 4: 2 side by side, 3 as one large and two small, 4 in a grid.
// With only one photo it stays a single full picture (with the slow zoom).
export function collageOf(p) {
  const seen = new Set(), out = [];
  for (const [src, srcset] of [[p.photo, p.photo_srcset], ...p.variants.map((v) => [v.photo, v.photo_srcset])]) {
    if (src && !seen.has(src)) { seen.add(src); out.push({ src, srcset }); }
  }
  return out.slice(0, 4);
}
function Collage({ photos }) {
  return (
    <span className={`collage n${photos.length}`}>
      {photos.map((ph, k) => <img key={ph.src} src={asset(ph.src)} srcSet={ph.srcset || undefined} alt="" draggable="false"
        sizes={photos.length === 2 || (photos.length === 3 && k > 0) || photos.length === 4 ? '(max-width: 860px) 50vw, 31vw' : '(max-width: 860px) 100vw, 62vw'} />)}
    </span>
  );
}

// The small picture beside the slideshow: the same piece on its own (Admin → product → "Single-piece photo").
// Until that photo is uploaded, a close crop of the main photo. Decorative (the big picture names the piece).
export function HeroSmall({ show, fallback }) {
  const { products, n, slide, dir, move } = show;
  if (!products || !n) return <div className="hero-img-float hero-small" aria-hidden="true">{!products ? null : <img src={asset(fallback)} alt="" />}</div>;
  const own = !!slide.single_photo;
  return (
    <div className="hero-img-float hero-small" aria-hidden="true" data-slug={slide.slug}>
      <AnimatePresence initial={false} custom={dir}>
        <motion.div key={slide.slug} className="slide" custom={dir} variants={{ initial: move.initial, animate: move.animate, exit: move.exit }}
          initial="initial" animate="animate" exit="exit">
          <img src={asset(own ? slide.single_photo : slide.photo)} srcSet={(own ? slide.single_photo_srcset : slide.photo_srcset) || undefined}
            sizes="240px" alt="" draggable="false" className={own ? '' : 'crop'} />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
