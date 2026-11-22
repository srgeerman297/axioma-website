// Build step: link the Biometric Intelligence page (/biometric-intelligence/) from the design-tool bundle pages.
//   fintech.html: capability card 06 "Biometric intelligence & smart operations" + a "NEW · 06" link bar under the cards
//   index.html:   "BIOMETRIC INTELLIGENCE" in the scrolling services strip after KYC / AML AUTOMATION (both loop copies)
// Same method as patch-risk-intelligence.mjs. Idempotent; aborts if the template encoding or the expected markup changed.
// Usage: node scripts/patch-biometric-intelligence.mjs [dir]
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2] || new URL('../dist', import.meta.url).pathname;
const templateRe = /(<script type="__bundler\/template"[^>]*>)([\s\S]*?)(<\/script>)/;
const encode = (s) => JSON.stringify(s).replace(/<\//g, '<\\u002F');
const MARK = '/biometric-intelligence/';

const CARD_05_END = 'turn raw data into actionable decisions and regulator-ready reports."\n        }';
const CARD_06 = `,
        {
                "num": "06",
                "title": "Biometric intelligence & smart operations",
                "body": "Visitor analytics, SmartAccess, identity assurance and operational insight for retail, banking, gaming, hospitality and critical infrastructure, with governance designed in."
        }`;
const LINK_BAR = `
    <a href="${MARK}" data-ax-tilt="2.2" style="background:#08090D;border:1px solid rgba(255,255,255,0.12);border-top:0;padding:26px 28px;display:flex;align-items:center;justify-content:space-between;gap:24px;color:inherit;text-decoration:none;transition:background 0.25s" style-hover="background:#111621"><span style="display:flex;align-items:baseline;gap:18px;flex-wrap:wrap"><span style="font-family:'JetBrains Mono',monospace;font-size:10px;letter-spacing:0.2em;color:#4D8BFF">NEW · 06</span><span style="font-size:20px;font-weight:600;font-stretch:106%;letter-spacing:-0.015em">Biometric intelligence &amp; smart operations</span></span><span style="font-family:'JetBrains Mono',monospace;font-size:14px;color:#4D8BFF">→</span></a>`;
const STRIP_ITEM = '<span>KYC / AML AUTOMATION</span><span style="color:#4D8BFF">◆</span>';
const STRIP_NEW = `${STRIP_ITEM}<a href="${MARK}" style="color:inherit;text-decoration:none">BIOMETRIC INTELLIGENCE</a><span style="color:#4D8BFF">◆</span>`;

function fintechPage(tpl) {
  if (tpl.includes(MARK)) return null;
  if (tpl.split(CARD_05_END).length !== 2) throw new Error('fintech: capability 05 not found exactly once');
  const start = tpl.indexOf('<sc-for list="{{ capabilities }}"');
  const end = tpl.indexOf('</sc-for>\n    </div>', start);
  if (start < 0 || end < 0) throw new Error('fintech: capability grid not found');
  const at = end + '</sc-for>\n    </div>'.length;
  return (tpl.slice(0, at) + LINK_BAR + tpl.slice(at)).replace(CARD_05_END, CARD_05_END + CARD_06);
}

function homePage(tpl) {
  if (tpl.includes(MARK)) return null;
  const count = tpl.split(STRIP_ITEM).length - 1;
  if (count !== 2) throw new Error(`index: expected the strip item twice, found ${count}`);
  return tpl.split(STRIP_ITEM).join(STRIP_NEW);
}

let patched = 0;
for (const [file, patch] of [['fintech.html', fintechPage], ['index.html', homePage]]) {
  const full = path.join(dir, file);
  if (!fs.existsSync(full)) continue;
  const html = fs.readFileSync(full, 'utf8');
  const m = html.match(templateRe);
  if (!m) throw new Error(`${file}: no bundler template`);
  const raw = m[2].trim();
  const tpl = JSON.parse(raw);
  if (encode(tpl) !== raw) throw new Error(`${file}: template encoding changed; aborting`);
  const next = patch(tpl);
  if (next === null) continue;
  fs.writeFileSync(full, html.replace(templateRe, (_, open, body, close) =>
    `${open}${body.slice(0, body.indexOf(raw))}${encode(next)}${body.slice(body.indexOf(raw) + raw.length)}${close}`));
  patched += 1;
}
console.log(`Biometric Intelligence links added to ${patched} page(s)`);
