// How the 49 master-sheet rows become ~20 homepage products with options, plus the products the owner asked to keep.
// Corrections approved by the owner (see seed report): spelling fixed, "com" -> "compartment", both Zari totes ₹400.
// Prices, stock, descriptions for sheet rows come from the spreadsheet; this file only adds grouping, option labels and corrections.

const H = 'Hand painted', PW = 'Patch work', AP = 'Applique work', ZR = 'Zari edition', EM = 'Embroidered';

// slug, name, category, subcategory, sku_prefix, option_axes, extra_choices
const PRODUCTS = [
  ['tote-bag', 'Tote Bag', 'Bags & Pouches', 'Tote Bags', 'TOT', ['size', 'design'], []],
  ['sling-bag', 'Sling Bag', 'Bags & Pouches', 'Sling Bags', 'SLG', ['compartments', 'size', 'design'], []],
  ['phone-sling', 'Phone Sling', 'Bags & Pouches', 'Sling Bags', 'SLG-PH', ['design'], []],
  ['laptop-sleeve', 'Laptop Sleeve', 'Tech Accessories', 'Laptop & Tab Sleeves', 'SLV-LT', ['style', 'design'], [{ name: 'size', values: ['13"', '15"'] }]],
  ['tab-sleeve', 'Tab Sleeve', 'Tech Accessories', 'Laptop & Tab Sleeves', 'SLV-TB', ['style'], []],
  ['travel-kit', 'Travel Kit', 'Bags & Pouches', 'Bags', 'KIT-TRV', ['style', 'design'], []],
  ['pencil-pouch', 'Pencil Pouch', 'Bags & Pouches', 'Pencil Pouches', 'PCH-PN', ['design'], []],
  ['vanity-pouch', 'Vanity Pouch', 'Bags & Pouches', 'Vanity Pouches', 'PCH-VN', ['design'], []],
  ['lunch-bag', 'Lunch Bag', 'Bags & Pouches', 'Pouches', 'BAG-LNC', [], []],
  ['string-bag', 'String Bag', 'Bags & Pouches', 'Pouches', 'BAG-STR', [], []],
  ['small-pouch', 'Small Pouch', 'Bags & Pouches', 'Pouches', 'PCH-SM', [], []],
  ['prosperity-purse', 'Prosperity Purse', 'Bags & Pouches', 'Purses', 'PRP', [], []],
  ['diaries', 'Diaries', 'Stationery', 'Office & Journals', 'GEN', ['design'], []],
  ['file-folder', 'File Folder', 'Stationery', 'Office & Journals', 'FLD', [], []],
  ['table-linen', 'Table Linen', 'Home & Living', 'Table Linen', 'RNR', ['item'], []],
  ['tray', 'Tray', 'Home & Living', 'Decor & Utilities', 'TRY', [], []],
  ['key-holder', 'Key Holder', 'Home & Living', 'Decor & Utilities', 'HLD-KY', [], []],
  ['card-holder', 'Card Holder', 'Home & Living', 'Decor & Utilities', 'HLD-CRD', [], []],
  ['diya', 'Diya', 'Home & Living', 'Decor & Utilities', 'DYA', [], []],
  ['thorana', 'Thorana', 'Home & Living', 'Decor & Utilities', 'TRN', [], []],
  // kept from the earlier catalogue (owner: "keep the old Diwali combos and Eco Tote")
  ['eco-crafted-tote', 'Eco Crafted Tote', 'Bags & Pouches', 'Tote Bags', 'TOT-ECO', [], []],
  ['combo-set-1', 'Combo Set 1', 'Gift Combos', null, 'CMB-S1', [], []],
  ['combo-set-2', 'Combo Set 2', 'Gift Combos', null, 'CMB-S2', [], []],
  ['combo-set-3', 'Combo Set 3', 'Gift Combos', null, 'CMB-S3', [], []],
  ['combo-set-4', 'Combo Set 4', 'Gift Combos', null, 'CMB-S4', [], []],
];

// sheet Product ID -> [product slug, variant name, details (corrected), options]
const ROWS = {
  'AAR-001': ['prosperity-purse', 'Prosperity Purse', 'Prosperity purse', {}],
  'AAR-002': ['small-pouch', 'Small Pouch', 'With base', {}],
  'AAR-003': ['card-holder', 'Card Holder', 'Card holder', {}],
  'AAR-004': ['string-bag', 'String Bag', ZR, { design: ZR }],
  'AAR-005': ['pencil-pouch', 'Pencil Pouch', PW, { design: PW }],
  'AAR-006': ['pencil-pouch', 'Pencil Pouch', AP, { design: AP }],
  'AAR-007': ['pencil-pouch', 'Pencil Pouch', EM, { design: EM }],
  'AAR-008': ['pencil-pouch', 'Pencil Pouch', ZR, { design: ZR }],
  'AAR-009': ['pencil-pouch', 'Pencil Pouch', 'Hand painted (New)', { design: 'Hand painted (New)' }],
  'AAR-010': ['vanity-pouch', 'Vanity Pouch', H, { design: H }],
  'AAR-011': ['vanity-pouch', 'Vanity Pouch', 'Zari edition / 2 compartment', { design: 'Zari edition (2 compartment)' }],
  'AAR-012': ['lunch-bag', 'Lunch Bag', PW, { design: PW }],
  'AAR-013': ['tote-bag', 'Tote Bag - Small', H, { size: 'Small', design: H }],
  'AAR-014': ['tote-bag', 'Tote Bag - Small', AP, { size: 'Small', design: AP }],
  'AAR-015': ['tote-bag', 'Tote Bag - Small', PW, { size: 'Small', design: PW }],
  'AAR-016': ['tote-bag', 'Tote Bag - Small', ZR, { size: 'Small', design: ZR }],
  'AAR-017': ['tote-bag', 'Tote Bag - Big', H, { size: 'Big', design: H }],
  'AAR-018': ['tote-bag', 'Tote Bag - Big', AP, { size: 'Big', design: AP }],
  'AAR-019': ['tote-bag', 'Tote Bag - Big', PW, { size: 'Big', design: PW }],
  'AAR-020': ['tote-bag', 'Tote Bag - Big', ZR, { size: 'Big', design: ZR }],
  'AAR-021': ['tote-bag', 'Tote Bag - Big', 'Quilt', { size: 'Big', design: 'Quilt' }],
  'AAR-022': ['sling-bag', 'Sling Bag', 'Hand painted / 2 compartment', { compartments: '2 compartment', design: H }],
  'AAR-023': ['sling-bag', 'Sling Bag - Small', 'Patch work / 4 compartment', { compartments: '4 compartment', size: 'Small', design: PW }],
  'AAR-024': ['sling-bag', 'Sling Bag - Small', 'Hand painted / 4 compartment', { compartments: '4 compartment', size: 'Small', design: H }],
  'AAR-025': ['sling-bag', 'Sling Bag - Big', 'Patch work / 4 compartment', { compartments: '4 compartment', size: 'Big', design: PW }],
  'AAR-026': ['phone-sling', 'Phone Sling', PW, { design: PW }],
  'AAR-027': ['phone-sling', 'Phone Sling', H, { design: H }],
  'AAR-028': ['phone-sling', 'Phone Sling', ZR, { design: ZR }],
  'AAR-029': ['tab-sleeve', 'Tab Sleeve', PW, { style: 'Standard', design: PW }],
  'AAR-030': ['tab-sleeve', 'Tab Sleeve with base', H, { style: 'With base', design: H }],
  'AAR-031': ['laptop-sleeve', 'Laptop Sleeve 13" & 15"', PW, { style: 'Standard', design: PW }],
  'AAR-032': ['laptop-sleeve', 'Laptop Sleeve 13" & 15"', H, { style: 'Standard', design: H }],
  'AAR-033': ['laptop-sleeve', 'Laptop Sleeve 13" & 15"', 'Patch work / 2 compartment', { style: '2 compartment', design: PW }],
  'AAR-034': ['laptop-sleeve', 'Laptop Sleeve 13" & 15"', 'Hand painted / 2 compartment', { style: '2 compartment', design: H }],
  'AAR-035': ['laptop-sleeve', 'Laptop Sleeve 13" & 15"', 'Hand painted with base', { style: 'With base', design: H }],
  'AAR-036': ['file-folder', 'File Folder', PW, { design: PW }],
  'AAR-037': ['diaries', 'Diaries', PW, { design: PW }],
  'AAR-038': ['diaries', 'Diaries', H, { design: H }],
  'AAR-039': ['table-linen', 'Table Runner', PW, { item: 'Runner' }],
  'AAR-040': ['table-linen', 'Table Mats', PW, { item: 'Mats' }],
  'AAR-041': ['table-linen', 'Table Coasters', PW, { item: 'Coasters' }],
  'AAR-042': ['tray', 'Tray', 'Painted', { design: 'Painted' }],
  'AAR-043': ['key-holder', 'Key Holder', 'Painted', { design: 'Painted' }],
  'AAR-044': ['diya', 'Diya', 'Painted', { design: 'Painted' }],
  'AAR-045': ['travel-kit', 'Travel Kit', H, { style: 'Standard', design: H }],
  'AAR-046': ['travel-kit', 'Travel Kit', PW, { style: 'Standard', design: PW }],
  'AAR-047': ['travel-kit', 'Travel Kit', 'Hand painted / 2 compartment', { style: '2 compartment', design: H }],
  'AAR-048': ['travel-kit', 'Travel Kit', 'Patch work / 2 compartment', { style: '2 compartment', design: PW }],
  'AAR-049': ['thorana', 'Thorana', 'Traditional edition', { design: 'Traditional edition' }],
};

const PRICE_CORRECTIONS = { 'AAR-016': 400, 'AAR-020': 400 }; // owner: both Zari totes ₹400 (sheet: 450 / 300)

// Kept products: data from the owner's earlier product list ("Products to Keep" sheet). Stock 10 approved by the owner.
// They get new Product IDs after AAR-049 and SKUs built by the same rule as admin-created items.
const KEPT = [
  { slug: 'eco-crafted-tote', name: 'Eco Crafted Tote', details: 'Upcycled fabric', design: 'STD', price: 400, qty: 10,
    short: 'Upcycled fabric in vibrant colours.' },
  { slug: 'combo-set-1', name: 'Combo Set 1', details: 'Sling bag, pencil pouch, hand-painted notebook, 2 diyas', design: 'STD', price: 1000, qty: 10,
    short: 'Sling bag, pencil pouch, hand-painted notebook and a pack of 2 hand-painted diyas.' },
  { slug: 'combo-set-2', name: 'Combo Set 2', details: 'Laptop sleeve, mobile sling, 6 diyas', design: 'STD', price: 1000, qty: 10,
    short: 'Laptop sleeve, mobile sling, and 6 diyas. Colour: Green/White.' },
  { slug: 'combo-set-3', name: 'Combo Set 3', details: 'Hand-painted tote bag, notebook, mobile sling, 2 diyas', design: 'STD', price: 1000, qty: 10,
    short: 'Hand-painted tote bag, notebook, mobile sling and a pack of 2 hand-painted diyas.' },
  { slug: 'combo-set-4', name: 'Combo Set 4', details: 'Hand-made thorana, 4 diyas', design: 'STD', price: 500, qty: 10,
    short: 'Hand-made thorana and 4 hand-painted diyas.' },
];

// SKU code table, from the codes already used in the master sheet (+ ECO, CMB, S1–S4 for the kept products).
const SKU_CODES = [
  ['type', 'PRP', 'Prosperity purse'], ['type', 'PCH', 'Pouch'], ['type', 'HLD', 'Holder'], ['type', 'BAG', 'Bag'],
  ['type', 'TOT', 'Tote bag'], ['type', 'SLG', 'Sling bag'], ['type', 'SLV', 'Sleeve'], ['type', 'FLD', 'File folder'],
  ['type', 'GEN', 'Diary'], ['type', 'RNR', 'Table linen'], ['type', 'TRY', 'Tray'], ['type', 'DYA', 'Diya'],
  ['type', 'KIT', 'Kit'], ['type', 'TRN', 'Thorana'], ['type', 'CMB', 'Gift combo'],
  ['modifier', 'SM', 'Small'], ['modifier', 'BG', 'Big'], ['modifier', 'PN', 'Pencil'], ['modifier', 'VN', 'Vanity'],
  ['modifier', 'LNC', 'Lunch'], ['modifier', 'STR', 'String'], ['modifier', 'CRD', 'Card'], ['modifier', 'KY', 'Key'],
  ['modifier', 'MT', 'Mats'], ['modifier', 'CS', 'Coaster'], ['modifier', 'TRV', 'Travel'], ['modifier', 'TB', 'Tab'],
  ['modifier', 'LT', 'Laptop'], ['modifier', 'PH', 'Phone'], ['modifier', '2C', '2 compartment'], ['modifier', '4C', '4 compartment'],
  ['modifier', 'BS', 'With base'], ['modifier', 'ECO', 'Eco'],
  ['modifier', 'S1', 'Set 1'], ['modifier', 'S2', 'Set 2'], ['modifier', 'S3', 'Set 3'], ['modifier', 'S4', 'Set 4'],
  ['design', 'PT', 'Hand painted / painted'], ['design', 'PW', 'Patch work'], ['design', 'AP', 'Applique work'],
  ['design', 'ZR', 'Zari edition'], ['design', 'EM', 'Embroidered'], ['design', 'QLT', 'Quilt'],
  ['design', 'STD', 'Standard'], ['design', 'TRD', 'Traditional'],
];

// Spelling fixes applied to every text column of the sheet (owner said "correct it").
const TEXT_FIXES = [
  [/Embridered/g, 'Embroidered'], [/embridered/g, 'embroidered'],
  [/Dairies/g, 'Diaries'], [/dairies/g, 'diaries'],
  [/Hand Painted-new/g, 'Hand painted (New)'], [/hand painted-new/g, 'hand painted (new)'],
  [/(\d) com\b/g, '$1 compartment'], [/-(\d)-com-/g, '-$1-compartment-'],
  [/ {2,}/g, ' '],
];

module.exports = { PRODUCTS, ROWS, PRICE_CORRECTIONS, KEPT, SKU_CODES, TEXT_FIXES };

// Photos from the owner's PRODUCTS_2026 folder (520px copies taken from the earlier site; replace with full-size later).
// Product cover photo, and variant photos only where the photo shows that exact design.
// No photo yet: Card Holder, Vanity Pouch, Lunch Bag, Thorana ("Photo coming soon").
module.exports.PHOTOS = {
  products: {
    'prosperity-purse': 'p21', 'small-pouch': 'p11', 'string-bag': 'p20', 'pencil-pouch': 'p12', 'phone-sling': 'p13',
    'tote-bag': 'p10', 'sling-bag': 'p01', 'laptop-sleeve': 'p03', 'tab-sleeve': 'p05', 'diaries': 'p07', 'file-folder': 'p08',
    'table-linen': 'p25', tray: 'p14', 'key-holder': 'p15', diya: 'p16', 'travel-kit': 'p17',
    'eco-crafted-tote': 'p09', 'combo-set-1': 'p22', 'combo-set-2': 'p18', 'combo-set-3': 'p23', 'combo-set-4': 'p24',
  },
  variants: {
    'AAR-013': 'p10', 'AAR-017': 'p10',                               // Hand-Painted Totes
    'AAR-022': 'p01', 'AAR-024': 'p01', 'AAR-023': 'p02', 'AAR-025': 'p02', // Hand-Painted / Patch-Work Sling Bags
    'AAR-032': 'p03', 'AAR-034': 'p03', 'AAR-035': 'p03', 'AAR-031': 'p04', 'AAR-033': 'p04', // Laptop Sleeves
    'AAR-038': 'p06', 'AAR-037': 'p07',                               // Hand-Painted NoteBooks / NoteBooks & Diaries
  },
};

// Product descriptions copied from the owner's printed catalogue (Aarohi_catalogue_2026.pdf). Shown on the
// product page and in the generated catalogue. Admins can change them (Admin → Products → Description).
const POUCHES = 'From elegant patchwork to hand painting, our pouch collection celebrates creativity in every shape and size for your daily essentials.';
module.exports.PRODUCT_COPY = {
  'sling-bag': 'Add creativity to your style with our hand-painted sling bags, featuring unique designs, vibrant colours, and artistic details. Stylish, lightweight, and perfect for every occasion.',
  'laptop-sleeve': 'More than a sleeve, it’s art on the move! Give your laptop a creative identity with hand-painted designs that turn everyday protection into a statement of style.',
  'tab-sleeve': 'Shield your tech gadgets in style! Designed for safety with durable lining and adorned with ethnic prints.',
  diaries: 'Capture your thoughts in style with handcrafted notebooks and diaries, featuring premium fabric bindings accented by vibrant, traditional Indian block prints and Kalamkari motifs. Elegantly detailed and beautifully presented, they serve as the perfect cultural keepsake or a thoughtful holiday gift for the stationery lover.',
  'file-folder': 'Organize your documents in style with handcrafted file folders, elegantly detailed and beautifully presented, they serve as the perfect cultural corporate gift for professionals.',
  'eco-crafted-tote': 'These exquisite handmade bags bring together art, utility and tradition from upcycled fabric in vibrant colours with an artistic touch, custom made just for you.',
  'tote-bag': 'Where art meets everyday elegance, each hand-painted piece tells its own story. Thoughtfully crafted with hand-painted ethnic motifs, these bags turn everyday accessories into wearable masterpieces.',
  'pencil-pouch': POUCHES, 'small-pouch': POUCHES, 'string-bag': POUCHES, 'prosperity-purse': POUCHES, 'phone-sling': POUCHES, 'vanity-pouch': POUCHES,
  tray: 'Bring home a touch of art with our durable hand painted trays, adorned with intricate traditional designs, ideal for serving or decor.',
  'key-holder': 'Keep your keys organized with a touch of charm! Handcrafted keyholders beautifully painted by our women artisans.',
  diya: 'This festive season, light up your home with eco friendly hand painted lamps.',
  'travel-kit': 'Travel in style with our vibrant traditional-print travel kit, designed to keep your essentials organized on every journey. Upgrade your travel essentials today and make every trip stylish!',
};

// Front-page slideshow, in this order (admin can change it: Admin → Products → "Front-page slideshow").
module.exports.FEATURED = ['sling-bag', 'tote-bag', 'laptop-sleeve', 'travel-kit', 'diaries', 'phone-sling', 'combo-set-2', 'tray'];
