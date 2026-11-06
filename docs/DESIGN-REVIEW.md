# Design review — 5 Nov 2026 (design-taste-frontend skill, review only; nothing changed)

Pages: home, product (Tote Bag), Custom orders, Corporate orders; widths 1440, 768 and 390 px; production build.
The skill's measuring scripts (inspect/lint/draw) and reference files were missing from this installation, so the
checks below were measured with Playwright against the skill's house rules, and the screenshots were judged by eye.
No Awwwards-weighted score is given (its rubric file was missing).

## Measurements

| Check (skill rule) | Home | Product | Custom | Corporate |
|---|---|---|---|---|
| Headlines over 2 lines | H1 3 lines (1440 and 390); 2 more H2s 3 lines at 390 | none | one H3 3 lines | none |
| Small tracked-caps labels above headings ("eyebrows") | 15 | 0 | 0 | 0 |
| Gradients | 2 (hero, slideshow caption) | 0 | 0 | 0 |
| Shadows on things at rest | 42 | 7 | 12 | 3 |
| Borders of 1.5 px or less | 46 | 16 | 15 | 14 |
| Pill-shaped buttons/links | 34 | 5 | 6 | 5 |
| Corner radii in use | 6, 10, 12, 18, 28 px | 10–14 | 18 | 18 |
| Font sizes (rule: 5 at most) | 12 | 12 | 9 | 8 |
| Largest type | 60 px (4.2 vw) | 34 px | 35 px | 26 px |
| Outer margins L/R at 1440 | 132 / 100 | 120 / 120 | 120 / 120 | 389 / 389 |
| Page height | 13,136 px (1440) · 21,080 px (390) | 2,510 | 3,324 | 2,357 |
| Horizontal overflow | none | none | none | none |
| Real pictures | 56 | 7 | 6 | 2 |

## What works
- Real photographs of the real pieces on every page, shot on festive floors: the site's strongest asset.
- The "How an enquiry works" panel shows the actual message with real prices: a true interface fragment, the
  one thing on the page only Aarohi has.
- Live data everywhere (collection, categories, counts, slideshow from admin picks), filters and search work,
  no overflow at any width, one h1 per page, running text in dark ink.

## What holds it back
1. **The ornament layer.** Each home section opens with a small tracked-caps label and a dash ("— OUR STORY",
   "FEATURED PRODUCTS", 15 in all); the hero headline has an italic terracotta accent phrase; the community cards
   are numbered 01–04; craft and contact items sit next to icons in tinted squares; 42 resting shadows, 46 thin
   borders and five different corner radii. Individually harmless, together they make the page read as a template.
2. **Cream ground with terracotta** is the exact combination the skill lists as the generated-site default. It is
   also DSF's chosen brand palette (DESIGN.md, 4 Nov decision), so it is reported, not changed.
3. **Too long, and it repeats itself.** At 13,000 px (21,000 on a phone) the home page shows the products three
   times (featured, full collection, "A Closer Look" gallery with the same photos), and the story is told twice
   (Our story, then Community). The full collection sits in the middle, so a visitor scrolling for "what can I buy"
   passes four sections first.
4. **Type does not lead.** 12 sizes where five would do; the largest is 60 px, small for a hero; the hero headline
   breaks to three lines at desktop and phone, as do two section headings on phones.
5. **Four products show the logo with "Photo coming soon"** (Vanity Pouch, Lunch Bag, Card Holder, Thorana); in a
   grid of photographs they look like gaps.
6. **Hero frame**: the left and right margins differ (132 / 100 px) because the photo card overhangs.

## The three changes that would move it most
1. **Strip the ornaments, keep the look.** Remove the eyebrow labels, the italic accent phrase, the 01–04
   numbers and icon squares; shadows only on things that float (menus, drawer, dialogs); one corner radius for
   cards and photos and one button shape. Same palette, fonts and photographs, so people who saw the prototype
   still recognise it. Mostly CSS, low risk.
2. **Shorten and reorder the home page.** Hero → the full collection with its filters → how an enquiry works →
   one story section (Our story + Community merged, with the artisan photos) → contact. Drop the duplicate gallery
   (the collection already has every photo; its lightbox can move there). Hero headline in two lines and larger;
   five type sizes.
3. **Photographs for the four missing pieces** (owner action). Until then, keep them off the featured rows and put
   them at the end of the collection.

Bigger option, not recommended now: a full redesign through the skill (new direction, palette and composition).
It would change the look DSF decided to keep on 4 Nov and needs the skill's missing scripts.

## After (6 Nov 2026) — changes 1 and 2 applied (owner: "ok go on")

| Check | Home before | Home after |
|---|---|---|
| Headlines over 2 lines | 3 (H1 at 1440 and 390, two H2s at 390) | 0 at 320, 390, 768 and 1440 |
| Small tracked-caps labels | 15 | 0 |
| Shadows at rest | 42 | 1 (inside the slideshow) |
| Borders ≤ 1.5 px | 46 | 8 (form fields) |
| Gradients | 2 | 1 (the scrim under the slideshow caption) |
| Corner radii | 6, 10, 12, 18, 28 | 14 (+ 6 for the catalogue cover, round buttons) |
| Text sizes in the page content | 9+ | 5 at every width (e.g. 14, 17, 22, 48, 84 at 1440) |
| Largest type | 60 px | 84 px |
| Outer margins at 1440 | 132 / 100 | 132 / 132 |
| Page height desktop / phone | 13,136 / 21,080 px | about 10,200 / 14,400 px |
| Horizontal overflow | none | none |

Other pages get the quiet layer (no resting shadows, no card borders, one radius) but keep their own type sizes;
the product page still uses eight sizes. Change 3 (photographs for Vanity Pouch, Lunch Bag, Card Holder and
Thorana) is with DSF; meanwhile those four come last in the collection.

**Reverted 6 Nov 2026** at the owner's request; the site is back to the "before" state. This review stays as a
reference for later decisions.
