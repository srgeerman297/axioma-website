// Build step: add a PRESS link (to /press/) before PRIVACY in the footer of every
// design-tool bundle page under the given directory (default: dist/). Idempotent.
// Usage: node scripts/patch-footer.mjs [dir]
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2] || new URL('../dist', import.meta.url).pathname;
const templateRe = /(<script type="__bundler\/template"[^>]*>)([\s\S]*?)(<\/script>)/;
const encode = (s) => JSON.stringify(s).replace(/<\//g, '<\\u002F');
const PRIVACY = '<a href="./Axioma Privacy.dc.html">PRIVACY</a>';
const PRESS = '<a href="/press/">PRESS</a>';

let patched = 0;
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.html'))) {
  const full = path.join(dir, file);
  const html = fs.readFileSync(full, 'utf8');
  const m = html.match(templateRe);
  if (!m) continue;
  const raw = m[2].trim();
  const tpl = JSON.parse(raw);
  if (encode(tpl) !== raw) throw new Error(`${file}: template encoding changed; aborting`);

  const footer = tpl.match(/<footer[\s\S]*?<\/footer>/);
  if (!footer || footer[0].includes(PRESS) || !footer[0].includes(PRIVACY)) continue;
  const next = tpl.replace(footer[0], footer[0].replace(PRIVACY, `${PRESS}${PRIVACY}`));

  fs.writeFileSync(full, html.replace(templateRe, (_, open, body, close) =>
    `${open}${body.slice(0, body.indexOf(raw))}${encode(next)}${body.slice(body.indexOf(raw) + raw.length)}${close}`));
  patched += 1;
}
console.log(`PRESS footer link added to ${patched} page(s)`);
