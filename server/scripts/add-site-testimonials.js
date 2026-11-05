// Adds the three website.zip testimonials to the feedback table as "pending" (hidden until approved).
// Safe to run more than once: a quote that is already there (any status) is not added again.
//   npm run add-testimonials
const db = require('../src/db');
const QUOTES = require('../seed/testimonials');

function addSiteTestimonials({ quiet = false } = {}) {
  const d = db.get();
  const exists = d.prepare('SELECT 1 FROM feedback WHERE display_name = ? AND text = ?');
  const add = d.prepare(`INSERT INTO feedback (display_name, rating, text, source, status) VALUES (?, ?, ?, 'website', 'pending')`);
  let added = 0;
  for (const q of QUOTES) if (!exists.get(q.display_name, q.text)) { add.run(q.display_name, q.rating, q.text); added++; }
  if (!quiet) console.log(added ? `Added ${added} testimonial(s) as pending. Approve them in Admin → Feedback.` : 'Testimonials already present; nothing added.');
  return added;
}

if (require.main === module) { try { addSiteTestimonials(); } finally { db.close(); } }
module.exports = { addSiteTestimonials };
