# Aarohi website — design system

## Subject
Handmade bags, sleeves, pouches and festive décor made by women artisans of Dream School Foundation, Bangalore.
Audience: people buying gifts (Diwali, corporate, personal) who will enquire on WhatsApp or e-mail. Primary job: find a piece, pick its options, send an enquiry with prices.

Things only Aarohi has (inventory used for the idea): the block-printed red/orange border that frames every page of the 2026 catalogue; every product photo shot from above on a festive floor (marigolds, rangoli, diyas); the deep-blue Devanagari-style "aarohi" wordmark; the women at embroidery hoops and sewing machines (catalogue page 14); the stall under the "Making the Right to Education Real" banner; hand-painted mandalas; zari borders cut from sarees; WhatsApp 7204783332.

**Idea:** the catalogue's block-printed border becomes the frame of the site (top of every page and the footer seam), and the overhead flat-lays become the shop floor — products laid edge to edge with no card chrome.
**The live thing:** the option picker (size → design → style) with live photo, price, SKU and availability, as on a phone shop page.

## Tokens
Brand palette is fixed by the owner, so it is used as given (the cream + terracotta pairing is a known generic look; it is offset by making deep blue the dominant field and keeping terracotta for actions only).

| Role | Value |
|---|---|
| ground | `#f9f6f0` cream |
| surface step | `#f0eadf` (tone step instead of borders/shadows) |
| ink | `#333333` |
| field | `#1e3a8a` deep blue (hero, makers, footer) — text on it `#f9f6f0` |
| action | `#c05a3b` terracotta, hover `#a84d31` — buttons only |
| available | `#2f5d46` forest green — stock status, success |

Type: **Anek Latin** (variable weight and width; by Ek Type, Mumbai — chosen because its Devanagari sibling matches the wordmark's world). One family.
Display: weight 640, width 112%, tracking −0.02em, leading 0.95. Body 17px / 1.55, width 100%. Four sizes: display, section, body, small.

Shape: square corners everywhere (photos, buttons, inputs). No shadows on things at rest; the toast and menus are the only floating things.

## Layout
```
[ block-print border strip ................................................ ]
[ aarohi logo        Shop   Our makers   Wishlist (n)   Log in             ]
[ DEEP BLUE FIELD                                                          ]
[  Handmade by women                    |  big overhead flat-lay photo     ]
[  in Bangalore                         |  (bleeds to the right edge)      ]
[  one sentence. [Browse the collection]|                                  ]
[ The collection   [All][Bags & Pouches][Tech]...        [search........]  ]
[ photo|photo|photo|photo   <- tiles touching, name + "from ₹" beneath     ]
[ BLUE: Made by the women of DSF  | large hoop photo | sewing, stall       ]
[ How an enquiry works (real <ol>: wishlist -> message with prices -> reply)]
[ footer: big logo, contact, DSF, border strip                             ]
```
Text left-aligned; one centred moment (none needed). Equal outer margins `clamp(16px, 4vw, 56px)`.

## Motion (Emil Kowalski rules via /animate)
Tokens: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`.
| Element | Frequency / purpose | Tool | Values |
|---|---|---|---|
| Home first load: headline, sentence, button, photo | once per visit / explanation | Motion | opacity + translateY(16px), 520ms ease-out, 70ms stagger |
| Button press | tens/day / feedback | CSS | scale(0.97), 120ms ease-out |
| Option chip select | tens/day / state | CSS | background/color 160ms ease |
| Product photo on option change | occasional / preventing a jarring change | Motion AnimatePresence | crossfade opacity 220ms ease-out |
| Price on option change | occasional / state | Motion | opacity + translateY(6px) 180ms |
| Wishlist count | occasional / feedback | Motion | scale 1 → 1.18 → 1 spring (duration .4, bounce .2) |
| Toast | occasional / feedback | Motion | in from translateY(100%) 240ms ease-out, out same path 180ms |
| Wishlist row remove | occasional / spatial | Motion | opacity + layout collapse 200ms |
| Page change, nav hover, admin tables | high frequency | none | instant |
Hover motion only under `(hover: hover) and (pointer: fine)`. `prefers-reduced-motion`: Motion `reducedMotion="user"` + CSS drops transforms, keeps fades.

## Admin (app screen)
Quiet: table rows with tone steps, small labels allowed, no decoration. Same type and palette.

## Enhancement pass (2 Nov 2026) — frontend-design, design-taste-frontend, motion-framer, polish, ui-ux-pro-max
Audit against the house rules and the accessibility/touch priorities; fixed:
- "How an enquiry works" was a row of three identical boxes. Now the steps as a real list beside the actual
  enquiry message, built from live prices (marked `data-ui`, a real interface fragment).
- Catalogue section: removed the shadow on the cover at rest and the divider lines; the two choices are tone-step panels.
- Makers: the stall row's text now starts at the top at statement size (no empty stretch above it).
- Footer: a designed close — one statement with the WhatsApp number — before the logos and contacts.
- Motion: each section's parts enter in turn as they scroll in (heading, text, picture; 75 ms apart, 24–28 px, once);
  product tiles enter row by row; the hero photograph settles from 108 % (1.6 s). Reduced motion: fades only.
  Press feedback added to chips. Print shows everything.
- Accessibility: crossed-out options darkened to #6f675f (4.9:1); text buttons ("Remove", admin actions) are 44 px tall;
  tile descriptions in full ink.
Kept on purpose: the cream + terracotta brand palette (owner's brand, though the skills flag it as a common look).
Not done: the skills' measuring scripts (draw/inspect/impeccable) are not installed, so checks were by screenshots
at 1440, 768 and 390 and browser tests.

## Every screen size (2 Nov 2026)
Checked at 280, 320, 360, 390, 430, 667×375, 844×390, 768, 1024, 1280, 1440, 1920, 2560 px and 200% zoom (tests-e2e/responsive_sweep.py).
- Text: 16 px up to 1440 px wide, growing to 19 px at 2560 (rem-based, so the visitor's own browser text size still applies).
- Content width up to 1680 px; hero photo runs to the right edge; 5 products per row from 1700 px.
- Under 360 px the menu sits on its own line under the logo; product buttons stack.
- Under 760 px every table (admin, customer enquiries) becomes one card per row with labelled values.
- Phones sideways (short screens): product page and other sections go two-column; photos fit the screen height.
- Short pages keep the footer at the bottom of the screen.

## Back to the prototype's look (4 Nov 2026) — owner: "keep the features, change the UI/UX to the template"
The owner's earlier prototype (index.html) is the agreed look, so client/src/theme.css re-applies it to every page:
white sticky header with terracotta line, logo, big search with terracotta button (now with photo suggestions),
blue Login button and list icon with count; blue gradient banner; catalogue box with terracotta edge; category pills
(terracotta when on); white rounded product cards (Georgia titles, blue category, hover zoom, "View options");
product page with back link, bordered zoomable photo and thumbnails, green price/option pills/button, details table,
green note; the enquiry list as the prototype's right-hand drawer; white footer with terracotta line; admin in the
dashed blue box. Segoe UI body, Georgia headings, 8–12 px corners.
Kept from the newer site: slideshow (as a rounded card under the banner), page links row (Menu on phones),
WhatsApp button, feedback, filters/sort, all admin tools.
Changed from the prototype on purpose: terracotta and WhatsApp-green buttons a shade darker and some greys darker
(contrast 4.5:1); buttons and pills at least 40–44 px; no prices on cards (owner's decision); no ♡ on cards (the
enquiry list replaces the separate wishlist).

## Quiet pass (6 Nov 2026) — owner: "ok go on" after docs/DESIGN-REVIEW.md
Same palette, the same two typefaces and every photograph; the ornaments removed. All of it is in
client/src/quiet.css (loaded last; remove its import in App.jsx to see the earlier look) plus markup changes:
- No small spaced-capital labels above headings, no coloured italic phrase in the title, no 01–04 numbering,
  no icons in tinted squares, no shadows on things at rest (menus, drawer, dialogs, toast keep theirs), no thin
  card borders (surfaces separated by tone), no background motif, no gradient behind the first screen (the dark
  scrim under the slideshow caption stays: it keeps the text readable), no accent edge on the catalogue box.
- One corner radius (14 px) for cards, panels and photos; buttons and filter pills stay fully round.
- Home type scale, five sizes: title 27→84 px (two lines at every width, measured from 320 to 1440 px),
  section 28→48, sub-heading 22, text 17, small 14. Running text in the full ink. Form labels in sentence case.
- Home order: first screen (title across the width; sentence and actions beside the slideshow; on phones title
  first) → promise strip → full collection (pieces without a photo last) → catalogue → how an enquiry works →
  craft → story (one maroon section: our story, the programme, how to help) → reviews → Instagram → contact
  (a plain list instead of icon cards). Removed: Featured, Shop by category, the gallery (they repeated the
  slideshow, the category buttons and the collection's photos), the story's count row and the hero's badge row.

**Reverted the same day** (owner: "Go back to the earlier look completely."): the site keeps the look described
above this section; quiet.css no longer exists.

## Responsive fixes (16 Nov 2026)
Layout-only fixes from a 14-page × 14-width sweep (CHANGELOG): headline before the slideshow on phones/tablets,
product page side by side from 600 px, custom-order steps 2×2 below 1180 px, admin tabs in one scrolling row on
phones, one-line header at 360 px, taller footer tap targets. The look itself is unchanged.
