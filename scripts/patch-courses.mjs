// Patches the design-tool bundle courses.html: features the AI in Compliance masterclass
// as the upcoming course. Template is JSON-encoded with "</" written as "</".
import fs from 'node:fs';

const FILE = new URL('../courses.html', import.meta.url);
const html = fs.readFileSync(FILE, 'utf8');
const re = /(<script type="__bundler\/template"[^>]*>)([\s\S]*?)(<\/script>)/;
const [, open, rawBody, close] = html.match(re);
const encode = (s) => JSON.stringify(s).replace(/<\//g, '<\\u002F');
if (encode(JSON.parse(rawBody.trim())) !== rawBody.trim()) throw new Error('template encoding changed; aborting');
let t = JSON.parse(rawBody.trim());

const rep = (a, b) => { if (!t.includes(a)) throw new Error('missing: ' + a.slice(0, 80)); t = t.split(a).join(b); };
const URL_MC = '/ai-compliance-masterclass-2026/';
const mono = "font-family:'JetBrains Mono',monospace";

// Meta descriptions
rep('Training and courses, including Forensic Accounting and Fraud Examination, delivered on your own case material.',
    'Upcoming: AI in Compliance masterclass, Thursday 19 November 2026 in Aruba. Plus public and in-house training in internal audit, AML/CFT, risk, compliance and governance.');

// Hero CTA
rep(`<a href="#ect" style="padding:16px 30px;background:#EDEEF0;color:#06070A;${mono};font-size:11px;letter-spacing:0.16em">UPCOMING · FORENSIC ACCOUNTING ↓</a>`,
    `<a href="#upcoming" style="padding:16px 30px;background:#EDEEF0;color:#06070A;${mono};font-size:11px;letter-spacing:0.16em">UPCOMING · AI IN COMPLIANCE · 19 NOV ↓</a>`);

// New upcoming-course section, inserted before the training portfolio
const fact = (label, value) => `<div style="background:#0A0C11;padding:18px 22px"><div style="${mono};font-size:9.5px;letter-spacing:0.2em;color:#8B93A0;margin-bottom:8px">${label}</div><div style="font-size:16px;font-weight:500;font-stretch:104%">${value}</div></div>`;
const upcoming = `  <section id="upcoming" style="padding:clamp(56px,8vw,130px) 4vw;background:#0A0C11;border-top:1px solid rgba(255,255,255,0.12)">
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:clamp(32px,5vw,72px);align-items:center">
      <div>
        <div style="${mono};font-size:10px;letter-spacing:0.24em;color:#4D8BFF;margin-bottom:18px">01 / UPCOMING COURSE · REGISTRATION OPEN</div>
        <h2 style="margin:0 0 14px;font-size:clamp(30px,4.2vw,60px);line-height:1;font-weight:600;font-stretch:112%;letter-spacing:-0.025em">AI in Compliance</h2>
        <p style="margin:0 0 22px;font-size:clamp(17px,1.5vw,21px);line-height:1.35;color:#78AFFF;font-weight:500">Biometrics, Digital Identity &amp; Automated KYC/AML Screening</p>
        <p style="margin:0;max-width:56ch;font-size:16px;line-height:1.7;color:#B7BDC7">A practical three-hour masterclass with live demonstrations: ID and passport verification, facial biometrics and liveness, AML/PEP/sanctions screening, false positives and responsible AI governance. For compliance, finance, legal and business professionals, students and anyone curious about AI. Certificate of participation included.</p>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));max-width:520px;gap:1px;margin-top:30px;background:rgba(255,255,255,0.12);border:1px solid rgba(255,255,255,0.12)">
          ${fact('DATE', 'Thu 19 Nov 2026')}
          ${fact('TIME', '9:00 – 12:00')}
          ${fact('LOCATION', 'Aruba · venue TBA')}
          ${fact('FEE', 'From AWG 275*')}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:14px;margin-top:30px">
          <a href="${URL_MC}#register" style="padding:17px 32px;background:#EDEEF0;color:#06070A;${mono};font-size:11px;letter-spacing:0.16em">REGISTER NOW →</a>
          <a href="${URL_MC}" style="padding:17px 32px;border:1px solid rgba(255,255,255,0.28);color:#EDEEF0;${mono};font-size:11px;letter-spacing:0.16em">PROGRAMME &amp; DETAILS</a>
        </div>
        <div style="margin-top:16px;${mono};font-size:10px;letter-spacing:0.1em;color:#8B93A0">*Early bird AWG 275 for the first 15 who register and pay by 6 Nov · regular AWG 375 · excl. 7% BBO/BAZV/BAVP</div>
      </div>
      <a href="${URL_MC}" style="display:block;position:relative;border:1px solid rgba(255,255,255,0.14);background:#040713">
        <img src="/assets/og-aic26.png" alt="AI in Compliance masterclass, Thursday 19 November 2026, 9:00 to 12:00, Aruba" width="1200" height="630" loading="lazy" style="display:block;width:100%;height:auto">
      </a>
    </div>
  </section>

`;
const portfolioStart = `  <section style="padding:clamp(56px,8vw,130px) 4vw;border-top:1px solid rgba(255,255,255,0.12)">
    <div style="margin-bottom:clamp(28px,3.5vw,52px)">
      <div style="${mono};font-size:10px;letter-spacing:0.24em;color:#4D8BFF;margin-bottom:18px">01 / GENERAL COURSES</div>`;
rep(portfolioStart, upcoming + portfolioStart.replace('01 / GENERAL COURSES', '02 / GENERAL COURSES'));

// Renumber and de-"upcoming" the Forensic Accounting / ECT block (past edition)
rep('>02 / PARTNERSHIP<', '>03 / PARTNERSHIP<');
rep('>03 / REGISTRATION<', '>04 / FORENSIC ACCOUNTING<');
rep('We are pleased to invite you to our upcoming Forensic Accounting & Fraud Examination training program. This highly practical in-person course',
    'Our Forensic Accounting & Fraud Examination training program, delivered with ECT, is a highly practical in-person course. It');
rep('>CLICK HERE TO REGISTER →<', '>VIEW THE PROGRAMME AT ECT →<');
rep('>OR SCAN THE QR CODE ON THE POSTER →<', '>ASK US ABOUT THE NEXT EDITION →<');
rep('>Scan the poster, or register online.<', '>Interested in the next Forensic Accounting edition?<');
rep('Seats are limited and the course runs in person. For groups, we also deliver the same program as a closed in-house session on your own case material.',
    'Let us know and we will notify you when the next public edition opens. For groups, we also deliver the same program as a closed in-house session on your own case material.');
rep(`>ASK ABOUT GROUP RATES<`, `>NOTIFY ME / GROUP RATES<`);

// Forensic Accounting has already taken place: present it as a completed past course.
rep('>03 / PARTNERSHIP<', '>03 / PAST COURSE · COMPLETED<');
rep('Our Forensic Accounting & Fraud Examination training program, delivered with ECT, is a highly practical in-person course. It',
    'Our Forensic Accounting & Fraud Examination training program, delivered with ECT, has been completed. It was a highly practical in-person course that');
rep('The program provides participants with practical knowledge', 'The program provided participants with practical knowledge');
rep('By the end of the course, participants will have a stronger understanding', 'By the end of the course, participants had a stronger understanding');
rep('{ label: "EDITION", value: "Third year" }', '{ label: "STATUS", value: "Completed" }');
rep('<a href="https://www.ectaruba.com/service-page/forensic-accounting-fraud-examination-2?referral=service_list_widget"', '<a href="./Axioma Contact.dc.html"');
rep('>VIEW THE PROGRAMME AT ECT →<', '>ASK ABOUT THE NEXT EDITION →<');
rep('>ASK US ABOUT THE NEXT EDITION →<', '>CURRENTLY UPCOMING: AI IN COMPLIANCE · 19 NOV ↑<');
rep('>04 / FORENSIC ACCOUNTING<', '>04 / PAST EDITION<');
rep('alt="Forensic Accounting &amp; Fraud Examination training poster"', 'alt="Poster of the completed Forensic Accounting &amp; Fraud Examination training"');

fs.writeFileSync(FILE, html.replace(re, `${open}\n${encode(t)}\n${close}`));
console.log('courses.html patched');
