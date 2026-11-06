// ============================================================================================================
//  HOME PAGE WORDING (website.zip design)
//  Text comes from website.zip unless marked. Where website.zip makes a claim that is not confirmed
//  (numbers, materials, how money is used), the confirmed wording from the current site is used and the
//  website.zip line is kept in a comment marked CONFIRM, so DSF can switch it back on after checking.
//  Phone, address, e-mail and reply time are NOT here: they come only from content/site.js.
//  Counts (pieces, categories) are live from the database.
// ============================================================================================================

export const HERO = {
  eyebrow: 'आरोही · The One Who Ascends',
  title: ['Handmade Accessories', 'That Lift Lives'],          // second part is shown in terracotta italics
  // CONFIRM: website.zip: "Every AAROHI tote, pouch and purse is hand-stitched and hand-painted by talented young
  //          artisans from marginalised communities — turning raw creative talent into dignified livelihood, one piece at a time."
  lede: 'Handmade by women artisans of Dream School Foundation · every piece supports education',   // current site
  badges: ['100% Handmade', 'Made by women artisans', 'Supports education'],
  // CONFIRM: website.zip badges "Natural & Upcycled Fabrics", "Youth & Women Led", "Proceeds Fund Education"
  statCaption: 'handmade pieces in the collection',            // the number is live
  // CONFIRM: website.zip stat "9+ Years empowering young artisans through LEAP"
};

// Trust strip: four short promises. All four are confirmed (CLAUDE.md, 5 Nov 2026).
export const TRUST = [
  ['Handmade', 'By artisans, not machines'],
  ['Customisation', 'Ask us about your own design or size'],
  ['Supports education', 'Every piece supports Dream School Foundation'],
  ['Quick reply', 'Enquire any time; we reply within 24 hours'],
];
// CONFIRM: website.zip also had "Eco-Conscious: Natural & upcycled materials", "Purpose-Built: Every rupee funds
//          education" and "One of a Kind: No two pieces are alike".

export const STORY = {
  eyebrow: 'Our story',
  title: 'From Untapped Talent to Thriving Craft',
  paragraphs: [
    'AAROHI — Sanskrit for “the one who ascends” — is an initiative of Dream School Foundation under our Livelihood and Employment Assistance Programme (LEAP).',
    // CONFIRM: website.zip sentence "Today, barely 53% of India’s graduating youth are considered employable." (a statistic; source needed)
    'Over the years, as we mentored students from marginalised communities, we saw extraordinary untapped talent in art, embroidery and tailoring go unexploited — pushed instead toward conventional clerical jobs that families felt were “safer”.',
    'AAROHI exists to change that story. We identify youth with a calling for the creative arts and give them a real platform — mentoring, training and a market — to turn their skill into a sustainable livelihood.',
    'Every piece supports the education work of Dream School Foundation.',   // current site
    // CONFIRM: website.zip: "Every proceed from an AAROHI product goes back into supporting the education and livelihood of marginalised children and youth."
  ],
  photo: { src: '/img/site/ihadina.webp', alt: 'Artisan Ihdina Anjum stitching fabric on a sewing machine', w: 843, h: 843, chip: 'Ihdina at work, AAROHI studio' },
  quote: { text: 'I was just like any other average child with regular aspirations, but through this programme I’m able to dream big, and I’m so much more confident today.',
    by: 'Ihdina Anjum, AAROHI Artisan & DSF student since 8th standard' },
  // stats are live counts; CONFIRM: website.zip "53% Graduate employability in India", "100% Proceeds fund education & livelihood", "4 Product lines"
};

export const FEATURED = {
  eyebrow: 'Featured products',
  title: 'Crafted to Carry, Made to Matter',
  lede: 'A few pieces picked by the Aarohi team. Choose the size and design on each piece’s page, then send us an enquiry.',
  // CONFIRM: website.zip: "Four signature lines — each hand-finished, each one funding a young artisan’s future. Prices on enquiry; every piece is made in small, limited batches."
};

export const CATEGORIES = { eyebrow: 'Product categories', title: 'Shop by Category' };

export const CRAFT = {
  eyebrow: 'Craftsmanship',
  title: 'Made By Hand, Made to Last',
  lede: 'Every AAROHI piece is conceived out of sheer passion and the individual skill of its maker — with a deliberate emphasis on quality and utility.',
  // CONFIRM: website.zip ends "… quality, utility and the planet."; its heading eyebrow is "Craftsmanship & Sustainability"
  features: [
    ['paint', 'Hand-painted and hand-embroidered', 'Designs are painted and stitched by hand, from Warli motifs to festive Rangoli embroidery.'],
    ['zari', 'Zari borders from saris', 'Some pieces carry woven zari borders cut from saris, so each one looks a little different.'],
    ['size', 'Made to your size and design', 'Pick the size and design on each piece’s page, or ask us about customising one.'],
  ],
  // CONFIRM: website.zip features "Natural & Upcycled Materials (natural canvas, cotton and reclaimed sari silk — nothing is
  //          mass-synthesised)" and "Exclusive, Never Mass-Produced".
  photos: [
    { src: '/img/site/about-aarohi.webp', alt: 'Five canvas pouches hand-painted with Warli animal motifs laid on grass', w: 1024, h: 680, cls: 'tall' },
    { src: '/img/site/why-aarohi-1.webp', alt: 'Artisan’s hands guiding fabric through a sewing machine', w: 500, h: 332, cls: 'small' },
    { src: '/img/site/why-aarohi-2.webp', alt: 'Artisan hand-painting an intricate mandala design in orange and white', w: 720, h: 1600, cls: 'small' },
  ],
};

export const COMMUNITY = {
  eyebrow: 'Empowering communities',
  title: 'Livelihood That Creates Ripples',
  // current site ("The women who make Aarohi"); CONFIRM: website.zip paragraph about the pandemic and school drop-outs
  lede: 'Each piece in this collection is handmade with care, creativity and purpose. Aarohi is part of Dream School Foundation in Bangalore, and its work is connected to a larger vision: creating opportunities, supporting education and making a positive difference in the community.',
  pillars: [
    ['Enable', 'A platform for marginalised youth to gain real employment and experience in a field of their choice.'],
    ['Learn & Develop', 'Continuous training polishes raw talent into professional, market-ready craft skills.'],
    ['Mentor', 'Intensive mentoring and nurturing from experts in art, design and tailoring.'],
    ['Collective Action', 'Enrolling more people from diverse backgrounds to support education and livelihood together.'],
  ],
  helpEyebrow: 'How you can help',
  helpTitle: 'Small Acts, Real Impact',
  help: ['Promote AAROHI products within your circles', 'Invest in an AAROHI piece for yourself or as a gift',
    'Connect us with your organisation for partnerships', 'Spread the word about AAROHI'],
  photo: { src: '/img/artisans-embroidery.webp', alt: 'Two women embroidering on hoops at a work table' },
  pair: [
    { src: '/img/hands-hoop.webp', alt: 'Hands stitching a leaf pattern on an embroidery hoop' },
    { src: '/img/sewing.webp', alt: 'Women working at sewing machines' },
    { src: '/img/stall.webp', alt: 'Aarohi artisans at their stall beside the Dream School Foundation banner' },
  ],
};

export const GALLERY = { eyebrow: 'Product showcase', title: 'A Closer Look at the Craft', lede: 'Click any piece to see it up close.' };

// Instagram section (shown only when INSTAGRAM_HANDLE is set on the server; posts need the access token too)
export const INSTAGRAM = { eyebrow: 'On Instagram', title: 'New from the workshop', lede: 'Fresh pieces and behind-the-scenes moments from our artisans.' };
export const REVIEWS = { eyebrow: 'What our customers say', title: 'Loved for Its Craft & Cause' };
// Photo and role for the three website.zip quotes (shown only after the team approves them in Admin → Feedback).
export const REVIEW_PEOPLE = {
  'Regine Oesch-Aiyer': { photo: '/img/site/regine-sm.webp', role: 'Founder, Meenakshi Foundation' },
  'Louisa Ramdane Cherif': { photo: '/img/site/louisa-sm.webp', role: 'Student & DSF Volunteer' },
  'Thenmozhi Arunan': { photo: '/img/site/thenmozhi-sm.webp', role: 'Software Professional & DSF Volunteer' },
};

export const CONTACT = {
  eyebrow: 'Get in touch',
  title: 'Let’s Create Something Meaningful',
  lede: 'Have a question about a product, a bulk order, or a partnership idea? We’d love to hear from you.',
  formNote: 'This opens your email app addressed to {email} — nothing is sent from this page directly.',
};
