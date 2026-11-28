// Build step: remove the "08 LOGIN" link from the header nav of every design-tool bundle page.
// It pointed at the old WordPress page /axioma-login/, which no longer exists (it showed the homepage).
// Idempotent; aborts if the template encoding changed.
// Usage: node scripts/patch-nav.mjs [dir]
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2] || new URL('../dist', import.meta.url).pathname;
const templateRe = /(<script type="__bundler\/template"[^>]*>)([\s\S]*?)(<\/script>)/;
const encode = (s) => JSON.stringify(s).replace(/<\//g, '<\\u002F');
const LOGIN = /\n[ \t]*<a href="https:\/\/axioma-corp\.com\/axioma-login\/"[^>]*><span[^>]*>08<\/span>LOGIN<\/a>/g;

let patched = 0;
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.html'))) {
  const full = path.join(dir, file);
  const html = fs.readFileSync(full, 'utf8');
  const m = html.match(templateRe);
  if (!m) continue;
  const raw = m[2].trim();
  const tpl = JSON.parse(raw);
  if (encode(tpl) !== raw) throw new Error(`${file}: template encoding changed; aborting`);
  const next = tpl.replace(LOGIN, '');
  if (next === tpl) continue;
  if (next.includes('axioma-login')) throw new Error(`${file}: unexpected LOGIN link markup; aborting`);
  fs.writeFileSync(full, html.replace(templateRe, (_, open, body, close) =>
    `${open}${body.slice(0, body.indexOf(raw))}${encode(next)}${body.slice(body.indexOf(raw) + raw.length)}${close}`));
  patched += 1;
}
console.log(`LOGIN link removed from ${patched} page(s)`);
