// Build step: link the Risk Intelligence page (/risk-intelligence/) from the design-tool bundle pages.
//   risk-management.html: capability card 07 "Risk intelligence" + a "NEW · 07" link bar under the cards
//   index.html:           "RISK INTELLIGENCE" in the scrolling services strip (both copies of the loop)
// Idempotent; aborts if the template encoding or the expected markup changed.
// Usage: node scripts/patch-risk-intelligence.mjs [dir]
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2] || new URL('../dist', import.meta.url).pathname;
const templateRe = /(<script type="__bundler\/template"[^>]*>)([\s\S]*?)(<\/script>)/;
const encode = (s) => JSON.stringify(s).replace(/<\//g, '<\\u002F');
const MARK = '/risk-intelligence/';

const CARD_06 = '{ num: "06", title: "Monitoring & reporting", body: "Key risk indicators, reporting cadence, and escalation paths so issues surface before an examiner finds them." }';
const CARD_07 = '{ num: "07", title: "Risk intelligence", body: "Background checks, enhanced due diligence and investigations on people and companies, with audit-grade evidence." }';
const LINK_BAR = `
    <a href="${MARK}" data-ax-tilt="2.2" style="background:#08090D;border:1px solid rgba(255,255,255,0.12);border-top:0;padding:26px 28px;display:flex;align-items:center;justify-content:space-between;gap:24px;color:inherit;text-decoration:none;transition:background 0.25s" style-hover="background:#111621"><span style="display:flex;align-items:baseline;gap:18px;flex-wrap:wrap"><span style="font-family:'JetBrains Mono',monospace;font-size:10px;letter-spacing:0.2em;color:#4D8BFF">NEW · 07</span><span style="font-size:20px;font-weight:600;font-stretch:106%;letter-spacing:-0.015em">Risk intelligence: know who you're dealing with</span></span><span style="font-family:'JetBrains Mono',monospace;font-size:14px;color:#4D8BFF">→</span></a>`;
const STRIP_ITEM = '<span>RISK MANAGEMENT</span><span style="color:#4D8BFF">◆</span>';
const STRIP_NEW = `${STRIP_ITEM}<a href="${MARK}" style="color:inherit;text-decoration:none">RISK INTELLIGENCE</a><span style="color:#4D8BFF">◆</span>`;

function riskPage(tpl) {
  if (tpl.includes(MARK)) return null;
  if (!tpl.includes(CARD_06)) throw new Error('risk-management: capability 06 not found');
  const start = tpl.indexOf('<sc-for list="{{ capabilities }}"');
  const end = tpl.indexOf('</sc-for>\n    </div>', start);
  if (start < 0 || end < 0) throw new Error('risk-management: capability grid not found');
  const at = end + '</sc-for>\n    </div>'.length;
  return (tpl.slice(0, at) + LINK_BAR + tpl.slice(at)).replace(CARD_06, `${CARD_06},\n        ${CARD_07}`);
}

function homePage(tpl) {
  if (tpl.includes(MARK)) return null;
  const count = tpl.split(STRIP_ITEM).length - 1;
  if (count !== 2) throw new Error(`index: expected the strip item twice, found ${count}`);
  return tpl.split(STRIP_ITEM).join(STRIP_NEW);
}

let patched = 0;
for (const [file, patch] of [['risk-management.html', riskPage], ['index.html', homePage]]) {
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
console.log(`Risk Intelligence links added to ${patched} page(s)`);
