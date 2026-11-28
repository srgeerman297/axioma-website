// Build step: serve every image, PDF and library from axioma-corp.com itself, and label images.
//   - https://axioma-corp.com/wp-content/uploads/YYYY/MM/<name>.<png|jpg|webp> -> /assets/img/<name>.webp
//     (resized WebP copies made from the old WordPress files; the 60 MB hero PNGs are ~150-220 KB)
//   - .../wp-content/uploads/YYYY/MM/<name>.pdf -> /assets/docs/<name>.pdf
//   - three.js from unpkg.com -> /assets/vendor/three-0.160.0.min.js (same bytes; SRI hash unchanged)
//   - leadership photos get an accessible name; decorative stock image slots are hidden from
//     screen readers; team portraits get alt text from the person's name.
// Applies to design-tool bundle pages (template JSON) and to plain section pages.
// Idempotent; aborts if a referenced file is missing from assets/ or the template encoding changed.
// Usage: node scripts/patch-assets.mjs [dir]
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2] || new URL('../dist', import.meta.url).pathname;
const templateRe = /(<script type="__bundler\/template"[^>]*>)([\s\S]*?)(<\/script>)/;
const encode = (s) => JSON.stringify(s).replace(/<\//g, '<\\u002F');
const OLD_URL = /https:\/\/(?:www\.)?axioma-corp\.com\/wp-content\/uploads\/\d{4}\/\d{2}\/([A-Za-z0-9._-]+?)\.(png|jpe?g|webp|pdf)/g;

const THREE_OLD = 's.src="https://unpkg.com/three@0.160.0/build/three.min.js"';
const THREE_NEW = 's.src="/assets/vendor/three-0.160.0.min.js"';
const LEADERSHIP = 'role="img" aria-label="Stephen Geerman and Jean-Pierre Kelly, AXIOMA leadership"';
const LABELS = [
  ['<image-slot style="filter:grayscale(1) contrast(1.12) brightness(0.92)" id="axioma-hero"',
   `<image-slot ${LEADERSHIP} style="filter:grayscale(1) contrast(1.12) brightness(0.92)" id="axioma-hero"`],
  ['<image-slot style="filter:grayscale(1) contrast(1.12) brightness(0.92)" id="about-hero"',
   `<image-slot ${LEADERSHIP} style="filter:grayscale(1) contrast(1.12) brightness(0.92)" id="about-hero"`],
  ['<img src="{{ t.photo }}" alt=""', '<img src="{{ t.photo }}" alt="{{ t.name }}"'],
];

// Local copies saved under a different name. A file that once got stuck in Cloudflare's cache
// (see CLAUDE.md) must be shipped under a new name rather than overwritten.
const RENAMED = { 'CMP_9412_websize-topaz-enhance-2.7x-faceai-sharpen': 'axioma-leadership-home' };

function localPath(name, ext) {
  const local = RENAMED[name] || name;
  const rel = ext === 'pdf' ? `/assets/docs/${local}.pdf` : `/assets/img/${local}.webp`;
  if (!fs.existsSync(path.join(dir, rel))) throw new Error(`missing ${rel}: convert the old WordPress file into assets/ first`);
  return rel;
}

function fixText(s) {
  let out = s.replace(OLD_URL, (_, name, ext) => localPath(name, ext.toLowerCase()));
  out = out.split(THREE_OLD).join(THREE_NEW);
  for (const [from, to] of LABELS) out = out.split(from).join(to);
  // Remaining stock-photo slots are decorative.
  out = out.replace(/<image-slot (?!role=|aria-hidden=)/g, '<image-slot aria-hidden="true" ');
  return out;
}

function htmlFiles(root) {
  const top = fs.readdirSync(root).filter((f) => f.endsWith('.html')).map((f) => path.join(root, f));
  const nested = fs.readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== 'assets')
    .map((d) => path.join(root, d.name, 'index.html'))
    .filter((f) => fs.existsSync(f));
  return [...top, ...nested];
}

let patched = 0;
for (const full of htmlFiles(dir)) {
  const html = fs.readFileSync(full, 'utf8');
  const m = html.match(templateRe);
  let next;
  if (m) {
    const raw = m[2].trim();
    const tpl = JSON.parse(raw);
    if (encode(tpl) !== raw) throw new Error(`${full}: template encoding changed; aborting`);
    const fixed = fixText(tpl);
    if (fixed === tpl) continue;
    next = html.replace(templateRe, (_, open, body, close) =>
      `${open}${body.slice(0, body.indexOf(raw))}${encode(fixed)}${body.slice(body.indexOf(raw) + raw.length)}${close}`);
  } else {
    next = html.replace(OLD_URL, (_, name, ext) => localPath(name, ext.toLowerCase()));
    if (next === html) continue;
  }
  if (/wp-content\/uploads|unpkg\.com/.test(next.replace(/<script type="__bundler\/ext_resources"[\s\S]*?<\/script>/, ''))) {
    throw new Error(`${full}: an old-host or CDN reference is left over; extend patch-assets.mjs`);
  }
  fs.writeFileSync(full, next);
  patched += 1;
}
console.log(`images, PDFs and three.js served locally in ${patched} page(s)`);
