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

// Section entrance (taste skill: heading, then text, then picture, 60–90 ms apart, rising 16–32 px, once).
// Reduced motion: a short fade with no travel.
export function useReveal() {
  const reduce = useReducedMotion();
  return (i = 0, distance = 24) => ({
    initial: { opacity: 0, ...(reduce ? {} : { transform: `translateY(${distance}px)` }) },
    whileInView: { opacity: 1, ...(reduce ? {} : { transform: 'translateY(0px)' }),
      transition: { duration: reduce ? 0.2 : 0.6, ease: EASE, delay: reduce ? 0 : i * 0.08 } },   // website.zip staggers by 80 ms
    // starts just before the section scrolls into view (not when a fifth of it is already on screen), so fast
    // scrolling on a slow phone never shows empty patches waiting to fade in
    viewport: { once: true, amount: 0, margin: '0px 0px 15% 0px' },
  });
}

// The one moving picture: the hero photograph settles from a slight zoom as the page opens.
export function useSettle() {
  const reduce = useReducedMotion();
  return reduce ? {} : { initial: { transform: 'scale(1.08)' }, animate: { transform: 'scale(1)', transition: { duration: 1.6, ease: EASE } } };
}
