// Shared motion values (docs/DESIGN.md). Motion's reducedMotion="user" only switches off its x/y/scale
// shorthands, not full transform strings, so every transform here is dropped by hand when the visitor
// asks for reduced motion; opacity changes stay so state changes are still visible.
import { useReducedMotion } from 'motion/react';

export const EASE = [0.16, 1, 0.3, 1];   // website.zip --ease-out: cubic-bezier(.16,1,.3,1)

// Fade + rise, used once for the first screen of the home page.
export function useRise() {
  const reduce = useReducedMotion();
  return (i) => ({
    initial: { opacity: 0, ...(reduce ? {} : { transform: 'translateY(16px)' }) },
    animate: { opacity: 1, ...(reduce ? {} : { transform: 'translateY(0px)' }), transition: { duration: reduce ? 0.2 : 0.52, ease: EASE, delay: reduce ? 0 : 0.07 * i } },
  });
}

// Section entrance, kept minimal (20 Nov 2026, owner: "glitches and lag while scrolling … smooth minimal
// transitions"): a 350 ms fade with an 8 px rise, at most 3 steps of 40 ms apart, once. It starts while the block is
// still a quarter of a screen below the fold, so it has finished by the time it is read; before, 0.6 s fades with up to
// 0.4 s of stagger left sections half-faded during a quick scroll. Repeated items (the product grid, Instagram) do not
// use it: they are simply there. Reduced motion: a short fade with no travel.
export function useReveal() {
  const reduce = useReducedMotion();
  return (i = 0) => ({
    initial: { opacity: 0, ...(reduce ? {} : { transform: 'translateY(8px)' }) },
    whileInView: { opacity: 1, ...(reduce ? {} : { transform: 'translateY(0px)' }),
      transition: { duration: reduce ? 0.2 : 0.35, ease: EASE, delay: reduce ? 0 : Math.min(i, 3) * 0.04 } },
    viewport: { once: true, amount: 0, margin: '0px 0px 25% 0px' },
  });
}

// The one moving picture: the hero photograph settles from a slight zoom as the page opens.
export function useSettle() {
  const reduce = useReducedMotion();
  return reduce ? {} : { initial: { transform: 'scale(1.08)' }, animate: { transform: 'scale(1)', transition: { duration: 1.6, ease: EASE } } };
}
