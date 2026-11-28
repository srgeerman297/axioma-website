// Build step: restrict the animated preloader (progress bar + animation) to the homepage and
// make it light. Every design-tool bundle embeds the same gzip-compressed preloader script; in
// each page under the given directory (default: dist/) we:
//   - add a pathname guard (homepage only) and skip it for prefers-reduced-motion,
//   - swap the 1 MB assets/preloader.gif for the 120 KB assets/axioma-preloader.mp4 (same animation),
//   - shorten the minimum show time (1.5 s -> 0.9 s) and the hard ceiling (9 s -> 4 s).
// Usage: node scripts/patch-preloader.mjs [dir]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const dir = process.argv[2] || new URL('../dist', import.meta.url).pathname;
const MARKER = "window.__axPreload = true;";
const GUARD = "  // Homepage only (added by scripts/patch-preloader.mjs).\n"
  + "  if (!/^\\/(index(\\.html)?)?$/.test(location.pathname)) return;\n"
  + "  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;\n";
// [from, to] replacements inside the preloader script; each must match exactly once.
const EDITS = [
  ['const MIN_MS = 1500;', 'const MIN_MS = 900;'],
  [`  const img = document.createElement('img');
  img.src = 'assets/preloader.gif';
  img.alt = '';
  img.style.cssText = 'display:block;width:min(300px,52vw);height:auto;image-rendering:auto';`,
   `  const img = document.createElement('video');
  img.muted = true; img.loop = true; img.autoplay = true; img.playsInline = true;
  img.setAttribute('muted', ''); img.setAttribute('playsinline', '');
  img.src = '/assets/axioma-preloader.mp4';
  img.style.cssText = 'display:block;width:min(300px,52vw);height:auto;aspect-ratio:1/1;background:#000';`],
  ['setTimeout(finish, 9000);', 'setTimeout(finish, 4000);'],
];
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
    let next = src.replace(MARKER, `${MARKER}\n${GUARD}`);
    for (const [from, to] of EDITS) {
      if (next.split(from).length !== 2) throw new Error(`${file}: preloader markup changed (${from.slice(0, 40)}); aborting`);
      next = next.replace(from, () => to);
    }
    entry.data = zlib.gzipSync(Buffer.from(next, 'utf8'), { level: 9 }).toString('base64');
    changed = true;
  }
  if (!changed) continue;
  fs.writeFileSync(full, html.replace(manifestRe, (_, open, body, close) =>
    `${open}${body.slice(0, body.indexOf(raw))}${encode(manifest)}${body.slice(body.indexOf(raw) + raw.length)}${close}`));
  patched += 1;
}
console.log(`preloader limited to homepage and lightened in ${patched} page(s)`);
