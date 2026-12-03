// ============================================================================================================
//  SITE CONTENT THAT ONLY DREAM SCHOOL FOUNDATION CAN CONFIRM
//  Fill in the values marked null. A question or detail whose answer is null is NOT shown on the website,
//  so nothing unconfirmed is published. After editing, rebuild the website (npm run build in client/).
// ============================================================================================================
export const ORG = {
  name: 'Dream School Foundation',
  legalName: null,             // e.g. 'Dream School Foundation (registered public charitable trust)' — not stated on dsfindia.org
  founded: 'Dream School Foundation was set up in Bangalore in 2005 by a group of volunteers. It works to break the cycle of socio-economic vulnerability of children and families through equity and quality in education.', // from dsfindia.org
  registration: null,          // e.g. 'Trust reg. no. … · 12A … · 80G … · CSR-1 …' (only what you want shown)
  address: 'A1/1, Dattaprasad Apts., 10th Main, Malleswaram,\nBengaluru 560 003',   // registered office (dsfindia.org)
  officePhone: '+91 98440 60478',   // DSF registered office (dsfindia.org)
  officeEmail: 'info@dsfindia.org', // DSF general e-mail (dsfindia.org)
  hours: null,                 // e.g. 'Monday to Saturday, 10 am to 6 pm'
  whatsapp: '917204783332',
  whatsappDisplay: '+91 72047 83332',
  email: 'aarohi@dsfindia.org',
  website: 'https://www.dsfindia.org/aarohi',
  replyTime: 'within 24 hours', // confirmed 5 Nov 2026. Enquiries can be sent any time (24 hours a day); the office is NOT open 24 hours
  dataContact: 'aarohi@dsfindia.org', // who handles requests and complaints about personal data
  grievanceOfficer: null,      // name of the person DSF appoints for privacy complaints (shown when filled in)
  analyticsRetention: null,    // how long Google Analytics keeps statistics, as set in GA → Admin → Data retention ('2 months' is Google's default, or '14 months'). null shows '2 months'
  social: [],                  // e.g. [{ name: 'Instagram', url: 'https://instagram.com/…' }]
};

// Questions for "How ordering works". Answers marked null stay hidden until you write them.
export const FAQ = [
  { q: 'Do I pay on the website?', a: 'No. Nothing is paid online. You send an enquiry, and the Aarohi team confirms availability, the final amount and delivery with you before you pay.' },
  { q: 'How do I enquire?', a: 'Add the pieces you like to your enquiry list, then send it on WhatsApp or by e-mail. The message lists every piece with its price and an estimated total. You can also ask a quick question about any piece on WhatsApp from its page.' },
  { q: 'Do I need an account?', a: 'No. To send an enquiry, give your name and phone number (and an e-mail address if you would like a copy). With a free account your enquiry list is kept between visits, you can see your past enquiries, and you can download your own catalogue of the pieces you chose.' },   // since 17 Nov 2026: enquiries without an account
  { q: 'How soon will you reply?', a: null },
  { q: 'How do I pay after you confirm?', a: null },          // UPI / bank transfer / cash? advance? GST invoice?
  { q: 'Where do you deliver, and what does it cost?', a: null },
  { q: 'Can I collect from you?', a: null },
  { q: 'How long does an order take?', a: null },             // ready pieces vs made to order; Diwali cut-off
  { q: 'Can a design be customised?', a: null },              // colours, names, logos; minimum; extra cost
  { q: 'What if a piece arrives damaged?', a: null },
  { q: 'What do “Available” and “Made to order” mean?', a: '“Available” means pieces are ready now. “Made to order” means the artisans make it after you enquire; we tell you how long it will take.' },
  { q: 'Do you take bulk or corporate orders?', a: 'Yes. Use the corporate and bulk order form and we will reply with availability, prices and timelines.' },
];

// Corporate and bulk orders: details shown on that page once confirmed.
export const BULK = {
  minimum: null,               // e.g. 'from 25 pieces'
  leadTime: null,              // e.g. 'at least 3 weeks before the date you need'
  customisation: null,         // e.g. 'Your logo can be painted or stitched on most pieces.'
  discount: null,              // e.g. 'Prices for 100+ pieces on request.'
};

// Privacy policy and terms: draft written from what the website actually does. Have DSF approve them.
export const LEGAL = { lastUpdated: '17 November 2026', approved: false, retention: null /* e.g. '3 years after your last enquiry' */,
  basedOn: 'Adapted for Aarohi from the privacy policy and terms of www.dsfindia.org' };

// Admin → Enquiries → "Reply on WhatsApp": the message the team starts from (they can change it in WhatsApp before
// sending). `e` is the enquiry: customer_name, reference, lines [{quantity, description, unit_price}], estimated_total.
export const ENQUIRY_REPLY = (e, rupees) => [
  `Hello ${String(e.customer_name || '').trim().split(/\s+/)[0] || 'there'}, this is Aarohi from Dream School Foundation.`,
  `Thank you for your enquiry ${e.reference}:`,
  ...e.lines.map((l) => `• ${l.quantity} × ${l.description} (${rupees(l.unit_price)} each) — Product ID ${l.product_code}`),
  `Estimated total: ${rupees(e.estimated_total)}`,
  '',
  'We are checking availability and will confirm the final amount and delivery with you here.',
].join('\n');
