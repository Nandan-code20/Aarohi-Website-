// Wording for the Custom orders page (/custom-orders). DSF can edit it; rebuild the website afterwards.
// Only things the site already shows are stated as facts (no online payment, reply time from site.js,
// the designs in the catalogue). Anything the team has not confirmed yet is marked CONFIRM.
export const CUSTOM = {
  title: 'Custom orders',
  lead: 'Want a piece in your own size, colours or fabric, or something made from your own idea? Tell us below. The women artisans of Aarohi will look at it and we will reply with what they can make, the price and the time it takes.',
  steps: [
    { title: 'Tell us your idea', text: 'Fill in the form: what you would like, the size, colours or fabric, how many and by when. Add a picture if you have one; a photo, sketch or screenshot all help.' },
    { title: 'We reply with a quote', text: 'The team checks your idea with the artisans and replies with what is possible, the price and the time needed.' },   // reply time is added from site.js
    { title: 'You decide', text: 'Nothing is confirmed or paid on this website. The Aarohi team agrees the final details, price and delivery with you first.' },
    { title: 'The artisans make it', text: 'Your piece is made by hand by the women of Dream School Foundation. Handmade pieces can vary slightly from one to the next.' },
  ],
  // Ideas, using designs already in the Aarohi catalogue. CONFIRM with the team which of these they take on.
  examples: [
    { img: '/img/site/totebag-4.webp', alt: 'Cream tote bag with a hand-painted tree of life design', title: 'A tote in your size', text: 'One of our tote designs, bigger, smaller or with a different handle length.' },
    { img: '/img/site/why-aarohi-2.webp', alt: 'Artisan hand-painting an intricate mandala design in orange and white', title: 'A hand-painted motif you choose', text: 'A mandala, Warli figures or a motif from your picture, painted by hand.' },
    { img: '/img/site/p2008.webp', alt: 'Fan of colourful silk brocade pouches with zari borders', title: 'Your colours and fabric', text: 'Pouches and purses in the colours of your event, with a zari border.' },
    { img: '/img/site/about-aarohi.webp', alt: 'Five canvas pouches hand-painted with Warli animal motifs laid on grass', title: 'A matching set', text: 'The same design across several pieces, for a family, a wedding or a team.' },
  ],
  // Shown under the steps when filled in (null = hidden). CONFIRM with the team.
  minimum: null,       // e.g. 'Custom orders start from 1 piece; some fabrics need at least 10.'
  leadTime: null,      // e.g. 'Most custom pieces take 2–3 weeks.'
};
