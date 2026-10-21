// Build step: restrict the animated preloader (assets/preloader.gif + progress bar) to the
// homepage. Every design-tool bundle embeds the same gzip-compressed preloader script; we add
// a pathname guard to it in each page under the given directory (default: dist/).
// Usage: node scripts/patch-preloader.mjs [dir]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const dir = process.argv[2] || new URL('../dist', import.meta.url).pathname;
const MARKER = "window.__axPreload = true;";
const GUARD = "  // Homepage only (added by scripts/patch-preloader.mjs).\n"
  + "  if (!/^\\/(index(\\.html)?)?$/.test(location.pathname)) return;\n";
const manifestRe = /(<script type="__bundler\/manifest"[^>]*>)([\s\S]*?)(<\/script>)/;
const encode = (o) => JSON.stringify(o).replace(/<\//g, '<\\u002F');

let patched = 0;
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.html'))) {
  const full = path.join(dir, file);
  const html = fs.readFileSync(full, 'utf8');
  const m = html.match(manifestRe);
  if (!m) continue;
  const raw = m[2].trim();
  const manifest = JSON.parse(raw);
  if (encode(manifest) !== raw) throw new Error(`${file}: manifest encoding changed; aborting`);

  let changed = false;
  for (const entry of Object.values(manifest)) {
    if (!entry.compressed || !/javascript/.test(entry.mime)) continue;
    const src = zlib.gunzipSync(Buffer.from(entry.data, 'base64')).toString('utf8');
    if (!src.includes(MARKER) || src.includes('patch-preloader')) continue;
    const next = src.replace(MARKER, `${MARKER}\n${GUARD}`);
    entry.data = zlib.gzipSync(Buffer.from(next, 'utf8'), { level: 9 }).toString('base64');
    changed = true;
  }
  if (!changed) continue;
  fs.writeFileSync(full, html.replace(manifestRe, (_, open, body, close) =>
    `${open}${body.slice(0, body.indexOf(raw))}${encode(manifest)}${body.slice(body.indexOf(raw) + raw.length)}${close}`));
  patched += 1;
}
console.log(`preloader limited to homepage in ${patched} page(s)`);
