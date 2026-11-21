import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { useEffect } from 'react';
import { ORG, FAQ, LEGAL } from '../content/site.js';
import { useReveal } from '../motion.js';
import { asset } from '../base.js';
import { useApp } from '../state.jsx';
import { openAnalyticsSettings, useAnalytics } from '../lib/analytics.js';

const wa = (text) => `https://wa.me/${ORG.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
function useTitle(t) { useEffect(() => { document.title = `${t} — Aarohi`; return () => { document.title = 'Aarohi — handmade by women in Bangalore'; }; }, [t]); }

function PageHead({ title, children }) {
  return (
    <div className="page-head">
      <h1 style={{ fontSize: 'var(--size-section)' }}>{title}</h1>
      {children && <p className="lead">{children}</p>}
    </div>
  );
}

export function About() {
  useTitle('About Aarohi');
  const reveal = useReveal();
  return (
    <div className="wrap info">
      <PageHead title="About Aarohi">Aarohi is the handmade collection of Dream School Foundation in Bangalore. Women artisans paint, embroider and stitch every piece.</PageHead>
      <div className="info-split">
        <motion.figure {...reveal(0)}><img src={asset('/img/artisans-embroidery.webp')} alt="Two women embroidering on hoops at a work table" /></motion.figure>
        <div className="prose">
          <p>Each piece in this collection is handmade with care, creativity and purpose. From bags and pouches to everyday accessories, the products combine thoughtful design with traditional craftsmanship.</p>
          <p>{ORG.founded}</p>
          <p>As part of Dream School Foundation, Aarohi’s work is connected to a larger vision: creating opportunities, supporting education and making a positive difference in the community. By choosing a handmade piece, you take home something special and support that work.</p>
          <p><a className="btn" href="https://www.dsfindia.org/">Know more <span className="visually-hidden">about Dream School Foundation</span></a></p>
          <p><Link to="/collection">See the collection</Link> · <Link to="/how-ordering-works">How ordering works</Link></p>
        </div>
      </div>
      <div className="info-pair">
        <motion.figure {...reveal(1)}><img src={asset('/img/sewing.webp')} alt="Women working at sewing machines" loading="lazy" /><figcaption className="cap soft">At the sewing machines</figcaption></motion.figure>
        <motion.figure {...reveal(2)}><img src={asset('/img/stall.webp')} alt="Aarohi artisans at their stall beside the Dream School Foundation banner" loading="lazy" /><figcaption className="cap soft">The Aarohi stall</figcaption></motion.figure>
      </div>
    </div>
  );
}

export function HowOrdering() {
  useTitle('How ordering works');
  const answered = FAQ.filter((f) => f.a);
  return (
    <div className="wrap info">
      <PageHead title="How ordering works">Aarohi does not sell online. You tell us what you would like, and we confirm the details with you.</PageHead>
      <ol className="how-steps info-steps">
        <li><strong>Add pieces to your enquiry list</strong><p>Choose the size, design and quantity of each piece. You need a free account for this.</p></li>
        <li><strong>Send the list</strong><p>WhatsApp or your e-mail opens with every piece, its price and an estimated total.</p></li>
        <li><strong>We confirm with you</strong><p>The Aarohi team replies{ORG.replyTime ? ` ${ORG.replyTime}` : ''} to confirm availability, the final amount and delivery. You pay only after that.</p></li>
      </ol>
      <h2 className="info-h2">Questions</h2>
      <div className="faq">
        {answered.map((f) => (
          <details key={f.q}><summary>{f.q}</summary><p>{f.a}{f.q.startsWith('Do you take bulk') && <> <Link to="/corporate-orders">Open the form</Link>.</>}</p></details>
        ))}
      </div>
      <p className="ask">Something not answered here? <a href={wa('Hello Aarohi, I have a question about ordering.')}>Ask us on WhatsApp</a> or write to <a href={`mailto:${ORG.email}`}>{ORG.email}</a>.</p>
    </div>
  );
}

export function Contact() {
  useTitle('Contact');
  const { instagram } = useApp();
  const social = [...(instagram ? [{ name: `Instagram @${instagram}`, url: `https://www.instagram.com/${instagram}/` }] : []), ...ORG.social];
  return (
    <div className="wrap info">
      <PageHead title="Contact Aarohi">The quickest way to reach us is WhatsApp. For bulk or corporate gifting, use the <Link to="/corporate-orders">corporate order form</Link>.</PageHead>
      <dl className="contact-list">
        <div><dt>WhatsApp</dt><dd><a href={wa('Hello Aarohi,')}>{ORG.whatsappDisplay}</a></dd></div>
        <div><dt>E-mail</dt><dd><a href={`mailto:${ORG.email}`}>{ORG.email}</a></dd></div>
        <div><dt>Website</dt><dd><a href={ORG.website}>{ORG.website.replace('https://', '')}</a></dd></div>
        {ORG.hours && <div><dt>Hours</dt><dd>{ORG.hours}</dd></div>}
        {ORG.address && <div><dt>Registered office</dt><dd style={{ whiteSpace: 'pre-line' }}>{ORG.name}{'\n'}{ORG.address}</dd></div>}
        {ORG.officePhone && <div><dt>Office</dt><dd><a href={`tel:${ORG.officePhone.replace(/\s/g, '')}`}>{ORG.officePhone}</a>{ORG.officeEmail && <> · <a href={`mailto:${ORG.officeEmail}`}>{ORG.officeEmail}</a></>}<div className="small soft">For Dream School Foundation in general. For Aarohi pieces, WhatsApp is quickest.</div></dd></div>}
        {social.length > 0 && <div><dt>Follow</dt><dd>{social.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noopener" style={{ marginRight: 16 }}>{s.name}</a>)}</dd></div>}
      </dl>
      <p className="small soft">{ORG.legalName || ORG.name}{ORG.registration ? ` · ${ORG.registration}` : ''}</p>
    </div>
  );
}

// Privacy policy and terms: adapted from www.dsfindia.org for what this website actually does (see docs/DECISIONS.md).
// DSF must approve them before launch (LEGAL.approved in content/site.js).
const addressLine = () => (ORG.address ? ORG.address.replace(/\n/g, ' ') : '');
const Mail = ({ to }) => <a href={`mailto:${to}`}>{to}</a>;

export function Privacy() {
  const ga = useAnalytics();
  const { instagram } = useApp();   // the analytics text appears only when GA_MEASUREMENT_ID is set on the server
  useTitle('Privacy policy');
  return (
    <div className="wrap info prose-page">
      <PageHead title="Privacy policy">{ORG.name} (“DSF”, “we”) is committed to collecting, keeping and using your personal information ethically. This policy explains how the Aarohi website does that. Last updated {LEGAL.lastUpdated}.</PageHead>
      <div className="prose">
        <h2>Who we are</h2>
        <p>Aarohi is the handmade collection of {ORG.name}, {addressLine()}. This website lets you see Aarohi pieces and send enquiries; nothing is sold or paid for on it. For our wider work, see the privacy policy on <a href="https://www.dsfindia.org/">www.dsfindia.org</a>.</p>

        <h2>Browsing without an account</h2>
        <p>You can look at the whole collection and download the catalogues without giving this website any personal information. If you ask about a piece on WhatsApp, we see your WhatsApp name and number, as with any WhatsApp message. You do not need an account to send an enquiry. A free account keeps your enquiry list between visits and shows your past enquiries.</p>

        <h2>What we collect</h2>
        <p><strong>When you create an account:</strong> your full name, e-mail address, mobile number and a password. The password is stored only in scrambled form; nobody at Aarohi can read it.</p>
        <p><strong>When you send an enquiry without an account:</strong> your name, phone number, the e-mail address if you give one, the pieces you chose with their prices at that time, and any note you add. We use them only to reply to your enquiry.</p>
        <p><strong>When you use your account:</strong> the pieces in your enquiry list and the enquiries you send, with the prices at that time.</p>
        <p><strong>When you send a bulk or corporate request:</strong> your name, organisation, e-mail, mobile number and what you write in the form.</p>
        <p><strong>When you send a custom order request:</strong> your name, phone number, e-mail, what you would like made (size, colours, fabric, quantity, date, budget, notes) and, if you add one, a reference picture. We remove the photo data (such as location) from the picture when we receive it. Only the Aarohi team can see it; it is never shown on the website. It is also e-mailed to the team so they can reply.</p>
        <p><strong>When you share feedback:</strong> your rating, what you write, the piece it is about, and the name and city you choose to show (for example “Asha R., Bengaluru”). It is published only after the Aarohi team has read it, and only because you agreed by ticking the box. Your e-mail and mobile number are never shown.</p>
        <p><strong>Technical records:</strong> when you log in, we store your network (IP) address and browser type with your login session, and count attempts from each network address for a short time to stop repeated wrong passwords. We use these only to keep accounts secure, not to follow you around the web.</p>
        <p>We do not collect your age, occupation, postal address or any payment details on this website.</p>

        <h2>Your consent</h2>
        <p>We use your details only after you agree, by ticking the box when you create an account, send an enquiry without an account, send a bulk or custom order request or share feedback{ga.id ? ', and for analytics by pressing “Accept”' : ''}. Accounts are for people aged 18 or over. You can withdraw your consent at any time by deleting your account (see “Your rights”); this does not affect what was done before.</p>

        <h2>How we use your information</h2>
        <p>Only to: reply to your enquiries and requests and agree availability, price and delivery with you; confirm your mobile number with a one-time code and, if you choose, your e-mail address; let you log in and reset your password; send you a receipt for each enquiry; show the feedback you chose to share; keep a record of enquiries; and keep the website secure and working. We do not send newsletters, promotions or donation appeals from this website, and we do not sell your information.</p>

        <h2>Who can see it</h2>
        <p>Only people at DSF who handle Aarohi enquiries. We also use a few services that run the website for us: hosting, e-mail sending and SMS sending{ga.id ? ', and, only if you agree, Google Analytics (see “Cookies and analytics”)' : ''}. They receive only what they need to do that job and may not use it for anything else. When you send an enquiry on WhatsApp or by e-mail, the message goes through WhatsApp or your e-mail provider, under their own privacy policies. Custom order and bulk requests are not linked to an account: to have one erased, write to us (see “Your rights”). We may disclose information when the law requires it, for example to a court or the police.</p>

        <h2 id="cookies">{ga.id ? 'Cookies and analytics' : 'Cookies'}</h2>
        <p>Cookies are small pieces of data a website stores in your browser. Two are needed for this website to work: one keeps you logged in (it holds a random session number, not your details) and one protects forms against misuse.{ga.id ? '' : ' There are no advertising, analytics or tracking cookies.'} You can block or delete cookies in your browser settings; you can still browse, but you will not be able to log in.</p>
        {ga.id && <>
          <p><strong>Google Analytics, only if you agree.</strong> When you first visit, we ask whether we may count your visit. Only if you press “Accept” does the website load Google Analytics (a service of Google LLC), which then sets its own cookies (named _ga) for up to 2 years. Until then, nothing is sent to Google.</p>
          <p>It tells us which pages and pieces people look at, roughly where visitors come from (country or city, worked out by Google from the network address, which Google does not store), the type of device and browser, and how many people use the WhatsApp buttons or send an enquiry, custom order or corporate request (with the number of pieces, the kind of piece chosen from the list and the estimated value, but never who sent it). We never send your name, e-mail, phone number, messages, pictures or anything you write in a form. Pages for the Aarohi team are not counted. We have switched off Google’s advertising features, so this information is not used for ads. Google may process it outside India. We keep these statistics for {ORG.analyticsRetention || '2 months'}.</p>
          <p>You can change your mind at any time with <button type="button" className="linkb" onClick={openAnalyticsSettings}>Analytics settings</button> (also at the bottom of every page). If you withdraw, we stop at once and delete the Google Analytics cookies from your browser. {ga.choice === 'granted' ? 'You have currently agreed.' : ga.choice === 'denied' ? 'You have currently said no.' : 'You have not chosen yet.'}</p>
        </>}

        <h2>How long we keep it</h2>
        <p>{LEGAL.retention ? `We keep your account and enquiries for ${LEGAL.retention}, unless you delete your account earlier.` : 'We keep your account and enquiries while your account is open.'} When you delete your account we remove your name, e-mail, mobile number, enquiry list and feedback straight away. You can also ask us to take down a piece of feedback at any time. Records of enquiries you already sent are kept without your personal details, for our accounts.</p>

        <h2>Security</h2>
        <p>We protect your information with reasonable security measures: encrypted connections, scrambled passwords, limits on login attempts and access only for authorised staff. No website can be completely secure, so please keep your password private and tell us at once if you think your account has been misused.</p>

        <h2>Your rights</h2>
        <p>Under India’s Digital Personal Data Protection Act, 2023 you can ask to see the information we hold about you, have it corrected or completed, have it erased, and nominate someone to act for you. You can delete your account yourself on the Account page (“Delete my account”). For anything else, write to <Mail to={ORG.dataContact} />. We will reply as soon as we can.</p>

        <h2>Questions and complaints</h2>
        <p>{ORG.grievanceOfficer ? `${ORG.grievanceOfficer} handles privacy questions and complaints: ` : 'Send privacy questions and complaints to '}<Mail to={ORG.dataContact} />, or by post to {ORG.name}, {addressLine()}. If you are not satisfied with our answer, you may complain to the Data Protection Board of India.</p>

        <h2>Other websites</h2>
        <p>This website links to others, such as WhatsApp and www.dsfindia.org. This policy does not cover them; please read their privacy policies before giving them your information.</p>
        {instagram && <p>The Instagram pictures on the home page are copies kept on our own server, so seeing them does not connect you to Instagram. When you open a post or our Instagram page, Instagram’s own privacy policy applies.</p>}

        <h2>Changes to this policy</h2>
        <p>We may update this policy. The date at the top shows the latest version. If a change affects how we use the information you have already given us, we will tell you by e-mail before it applies.</p>
      </div>
    </div>
  );
}

export function Terms() {
  useTitle('Terms of use');
  return (
    <div className="wrap info prose-page">
      <PageHead title="Terms of use">These terms apply when you use the Aarohi website of {ORG.name} (“DSF”, “we”). By using the website you accept them. Last updated {LEGAL.lastUpdated}.</PageHead>
      <div className="prose">
        <h2>Enquiries, not sales</h2>
        <p>This website shows Aarohi’s handmade pieces and lets you send an enquiry. An enquiry is not an order: it does not oblige you to buy or us to sell. Prices on the website are a guide. The final amount, availability, delivery and payment are agreed with you by the Aarohi team before you pay, and those agreed terms apply to your purchase.</p>

        <h2>Handmade pieces</h2>
        <p>Every piece is made by hand, so colours, patterns and sizes can differ slightly from the photographs and from one piece to another. Not every piece or service is available in every location.</p>

        <h2>Your account</h2>
        <p>Accounts are for people aged 18 or over. Give correct contact details so we can reply, keep your password private, and tell us if you think someone else has used your account. We may suspend accounts that misuse the website.</p>

        <h2>What you send us</h2>
        <p>We use what you send in an enquiry or request only to answer it, as described in the <Link to="/privacy">privacy policy</Link>. Please do not send anything unlawful, threatening, defamatory, obscene or otherwise harmful, or anything that encourages a crime. We will co-operate with the authorities if the law requires us to.</p>

        <h2>Feedback</h2>
        <p>Feedback must be your own honest experience of Aarohi pieces. The Aarohi team reads every review before it appears and may decline or remove reviews that are unrelated, abusive, or contain someone else’s personal details. We do not edit what you wrote, and we do not pay or reward anyone for reviews. You can ask us to remove your feedback at any time.</p>

        <h2>Catalogues, photographs and designs</h2>
        <p>The designs, photographs, catalogues, text and logos on this website belong to DSF or to those who supplied them, and are protected by copyright. You may view, download and share the catalogues and pages to look at, recommend or enquire about Aarohi pieces. You may not copy the designs, sell or republish the content, or use it commercially without DSF’s written permission. Do not show this website inside another website (framing).</p>

        <h2>Accuracy and availability</h2>
        <p>We try to keep the information on this website correct and up to date, but it may contain mistakes, and it is provided “as is”. We may change the information, pieces and prices at any time. We may also pause or stop parts of the website, for example for maintenance.</p>

        <h2>Liability</h2>
        <p>As far as the law allows, DSF is not responsible for loss or damage arising from the use of this website or its content, including problems with your device or files caused by using or downloading from it. Nothing in these terms limits rights you have by law.</p>

        <h2>Links</h2>
        <p>The website links to other sites, such as WhatsApp and www.dsfindia.org. We do not control them and are not responsible for their content.</p>

        <h2>Changes to these terms</h2>
        <p>We may update these terms. The date at the top shows the latest version, and the version on the website when you use it applies.</p>

        <h2>Contact</h2>
        <p>{ORG.name}, {addressLine()}. E-mail <Mail to={ORG.email} />{ORG.officeEmail ? <> or <Mail to={ORG.officeEmail} /></> : null}.</p>
      </div>
    </div>
  );
}
