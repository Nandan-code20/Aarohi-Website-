# Animation audit (improve-animations, standard effort) — 29 Oct 2026

Stack: React 18 + Motion 12 (`motion/react`) + plain CSS. Tokens: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`, `--t-press: 120ms`, `--t-state: 160ms` (client/src/styles.css); `EASE` in client/src/motion.js.
Frequency map: nav, filter chips, option chips, admin tables = tens/day; toast, wishlist add/remove, enquiry = occasional; home hero entrance = once per visit.

| # | Severity | Category | Location | Finding | Fix | Status |
|---|---|---|---|---|---|---|
| 1 | HIGH | Accessibility | Home.jsx `rise()`, Layout.jsx Toast + WishlistCount, Product.jsx price | Animations used full `transform` strings; `MotionConfig reducedMotion="user"` only disables Motion's x/y/scale shorthands, so with "reduce motion" on the hero still slid 16px (measured: `translateY(1.47px)`, opacity 0.91 at 100 ms). | `useReducedMotion()` drops every transform and keeps the opacity change; hero entrance shortened to 200 ms with no stagger. Shared in `client/src/motion.js`. | Done, re-measured |
| 2 | LOW | Easing & duration | styles.css `.tile .pic img` | Hover zoom ran 500 ms on a tens-per-day element; UI motion should stay under 300 ms. | 300 ms, `--ease-out`, still gated by `(hover: hover) and (pointer: fine)` and removed under reduced motion. | Done |
| 3 | LOW | Interruptibility | Layout.jsx `WishlistCount` | Keyframe pulse restarts from scale(1) if fired twice. Each add waits for the server, so it cannot fire faster than a round trip. | Left as is. | By design |
| 4 | LOW | Cohesion | Toast zone | An outgoing and incoming toast sat side by side during the 180 ms exit. | Both share one grid cell. | Done |

Confirmed correct, not changed: button press `scale(0.97)` 120 ms ease-out with hover gating; chip colour changes 160 ms `ease`; photo crossfade 220 ms opacity-only; price roll 180 ms in / 120 ms out; toast enters and leaves through the bottom (same path); wishlist row removal opacity + `layout="position"` 200 ms; no `transition: all`, no `ease-in`, no `scale(0)`; page changes, nav and admin tables have no animation (high frequency).

Missed opportunities (not built): the option hint line appears instantly — a 160 ms opacity fade would soften it; the "Enquiry saved" notice could rise from the action buttons to show where it came from. Feel-check both on a real phone before adding.
