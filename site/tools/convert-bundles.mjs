// One-off converter: design-tool bundle pages -> Astro pages with the same look.
//
// Input: the site as it is live, i.e. `dist/` after `BASE_REF=12c2d00 scripts/build-dist.sh`
// (all build patches already applied). Output, inside site/:
//   src/pages/<page>.astro            static markup, one per main page
//   src/styles/page-<hash>.css        the page-level <style> blocks (4 variants)
//   src/styles/hover.css              style-hover="..." turned into :hover classes
//   public/assets/site/js/*.js        the shared effect scripts (preloader, WhatsApp, cursor, HUD/menu, tilt, parallax)
//   public/assets/site/img/axioma-wordmark.webp
//   public/embed/coverage.html (+ fonts, script)  the homepage coverage map
//
// How a template is rendered: the page's Component class is evaluated with a stub DCLogic to
// get renderVals(); <sc-for>, <sc-if> and {{ path }} are then expanded the way the design-tool
// runtime does it (text is escaped, as React would). After this conversion the .astro files
// are the source of truth; re-running the converter overwrites hand edits.
// Usage: node tools/convert-bundles.mjs [distDir]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SITE = fileURLToPath(new URL('..', import.meta.url));
const DIST = path.resolve(process.argv[2] || path.join(SITE, '..', 'dist'));
const PAGES = ['index', 'about', 'name', 'compliance', 'risk-management', 'audit', 'fintech', 'solutions',
  'case-studies', 'case-artificial-intelligence', 'courses', 'faq', 'contact', 'privacy-statement'];
const INTERACTIVE = new Set(['contact', 'faq']);

// Old design-tool file names used in links -> clean URLs.
const LINKS = {
  'Axioma Home.dc.html': '/', 'Axioma About.dc.html': '/about', 'Axioma Name.dc.html': '/name',
  'Axioma Compliance.dc.html': '/compliance', 'Axioma Risk Management.dc.html': '/risk-management',
  'Axioma Audit.dc.html': '/audit', 'Axioma Fintech.dc.html': '/fintech', 'Axioma Solutions.dc.html': '/solutions',
  'Axioma Courses.dc.html': '/courses', 'Axioma Case Studies.dc.html': '/case-studies',
  'Axioma Case Study AI.dc.html': '/case-artificial-intelligence', 'Axioma FAQ.dc.html': '/faq',
  'Axioma Contact.dc.html': '/contact', 'Axioma Privacy.dc.html': '/privacy-statement',
};

// Shared effect scripts, recognised by their opening guard.
const SCRIPTS = [
  ['preloader', 'window.__axPreload'], ['whatsapp-chat', "customElements.get('whatsapp-chat')"],
  ['sensor-cursor', 'window.__axSensorCursor'], ['hud', 'window.__axHud'],
  ['tilt', 'window.__axTilt'], ['parallax', 'window.__axPar'],
];
const DROP_SCRIPTS = ['GENERATED from dc-runtime', 'omelette starter scaffold'];

const out = (rel) => { const p = path.join(SITE, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); return p; };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) => esc(s).replace(/"/g, '&quot;');
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 7);

function readBundle(file) {
  const html = fs.readFileSync(file, 'utf8');
  const manifest = JSON.parse(html.match(/<script type="__bundler\/manifest"[^>]*>([\s\S]*?)<\/script>/)[1].trim());
  const template = JSON.parse(html.match(/<script type="__bundler\/template"[^>]*>([\s\S]*?)<\/script>/)[1].trim());
  const res = {};
  for (const [id, v] of Object.entries(manifest)) {
    const buf = Buffer.from(v.data, 'base64');
    res[id] = { mime: v.mime, bytes: v.compressed ? zlib.gunzipSync(buf) : buf };
  }
  return { template, res };
}

// ---- component values ----
function componentValues(tpl) {
  const m = tpl.match(/<script type="text\/x-dc" data-dc-script=""(?: data-props="([^"]*)")?>([\s\S]*?)<\/script>/);
  if (!m) return {};
  const props = {};
  if (m[1]) {
    const spec = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
    for (const [k, v] of Object.entries(spec)) props[k] = v.default;
  }
  class DCLogic { constructor() { this.props = props; this.state = {}; } setState() {} }
  const Component = new Function('DCLogic', `${m[2]}\nreturn Component;`)(DCLogic);
  const c = new Component();
  c.props = props;
  return c.renderVals();
}

// ---- template rendering ----
const get = (scope, p) => p.split('.').reduce((o, k) => (o == null ? undefined : o[k]), scope);
const exprOf = (attrs, name) => (attrs.match(new RegExp(`${name}="\\{\\{\\s*([\\w.]+)\\s*\\}\\}"`)) || [])[1];

function findClose(str, tag, from) {
  const re = new RegExp(`<${tag}\\b[^>]*>|</${tag}>`, 'g');
  re.lastIndex = from;
  let depth = 1, m;
  while ((m = re.exec(str))) {
    depth += m[0].startsWith('</') ? -1 : 1;
    if (depth === 0) return { start: m.index, end: re.lastIndex };
  }
  throw new Error(`unclosed <${tag}>`);
}

function markFirst(html, attrs) {
  return html.replace(/<([a-zA-Z][\w-]*)/, (t) => `${t} ${attrs}`);
}

function renderBlock(str, scope, ctx) {
  let outStr = '';
  let i = 0;
  const open = /<sc-(for|if)\b([^>]*)>/g;
  let m;
  while ((m = open.exec(str))) {
    outStr += renderText(str.slice(i, m.index), scope, ctx);
    const tag = `sc-${m[1]}`;
    const close = findClose(str, tag, open.lastIndex);
    const inner = str.slice(open.lastIndex, close.start);
    if (m[1] === 'for') {
      const list = get(scope, exprOf(m[2], 'list')) || [];
      const as = (m[2].match(/as="(\w+)"/) || [])[1] || 'item';
      list.forEach((item, idx) => { outStr += renderBlock(inner, { ...scope, [as]: item, [`${as}Index`]: idx }, ctx); });
    } else {
      const p = exprOf(m[2], 'value');
      const on = !!get(scope, p);
      const body = renderBlock(inner, scope, ctx).trim();
      if (ctx.interactive) outStr += markFirst(body, `data-if="${p}"${on ? '' : ' hidden'}`);
      else if (on) outStr += body;
    }
    i = close.end;
    open.lastIndex = close.end;
  }
  return outStr + renderText(str.slice(i), scope, ctx);
}

function renderText(str, scope, ctx) {
  // Attributes that are exactly one binding: booleans, event handlers, values.
  let s = str.replace(/\s([\w:-]+)="\{\{\s*([\w.]+)\s*\}\}"/g, (all, attr, p) => {
    const v = get(scope, p);
    if (attr.startsWith('sc-camel-on-')) return ` data-on-${attr.slice(12)}="${p}"`;
    if (typeof v === 'function') return '';
    if (v === false || v == null) return attr === 'value' || attr.startsWith('hint-') ? '' : '';
    if (v === true) return attr.startsWith('hint-') ? '' : ` ${attr}`;
    return ` ${attr}="${escAttr(v)}"`;
  });
  s = s.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (all, p) => {
    const v = get(scope, p);
    return v == null || typeof v === 'function' ? '' : esc(v);
  });
  s = s.replace(/\shint-placeholder-[\w-]+="[^"]*"/g, '');
  s = s.replace(/\sstyle-hover="([^"]*)"/g, (all, css) => {
    const cls = `hv-${hash(css)}`;
    ctx.hover.set(cls, css);
    return ` data-hover-class="${cls}"`;
  });
  return s;
}

// ---- post-processing of rendered markup ----
function postProcess(html, name, assets) {
  let s = html.replace(/<\/?x-dc>/g, '');
  // Merge data-hover-class into class="...".
  s = s.replace(/<([a-zA-Z][\w-]*)([^>]*?)\sdata-hover-class="([^"]+)"([^>]*)>/g, (all, tag, a, cls, b) => {
    const attrs = `${a}${b}`;
    if (/\sclass="/.test(attrs)) return `<${tag}${attrs.replace(/\sclass="([^"]*)"/, ` class="$1 ${cls}"`)}>`;
    return `<${tag}${attrs} class="${cls}">`;
  });
  // Images resolved at render time by the old runtime.
  s = s.replace(/<img([^>]*?)\sdata-src="([^"]*)"/g, '<img$1 src="$2"');
  s = s.replace(/<textarea([^>]*?)\svalue="[^"]*"/g, '<textarea$1');
  s = s.replace(/<select([^>]*?)\svalue="[^"]*"/g, '<select$1');
  // image-slot -> <img> with the same box (host: block, 100% x 100%, 3/2 fallback ratio).
  let slotIndex = 0;
  s = s.replace(/<image-slot\b([^>]*)><\/image-slot>/g, (all, attrs) => {
    const a = (n) => (attrs.match(new RegExp(`\\s${n}="([^"]*)"`)) || [])[1];
    const label = a('aria-label') || '';
    const fit = a('fit') || 'cover';
    const style = `display:block;width:100%;height:100%;aspect-ratio:3/2;object-fit:${fit};object-position:50% 50%;background:rgba(127,127,127,.08);${a('style') || ''}`;
    const eager = name === 'index' ? slotIndex === 0 : slotIndex === 0;
    slotIndex += 1;
    return `<img src="${a('src')}" alt="${label}" id="${a('id')}" style="${style}"${eager ? ' fetchpriority="high"' : ' loading="lazy" decoding="async"'}>`;
  });
  // Bundle resources referenced by id.
  s = s.replace(/src="([0-9a-f]{8}-[0-9a-f-]{27})"/g, (all, id) => {
    if (!assets[id]) throw new Error(`${name}: unknown resource ${id}`);
    return `src="${assets[id]}"`;
  });
  s = s.replace(/src="about:blank#[0-9a-f-]{36}"/g, 'src="/embed/coverage"'); // Pages serves .html without the extension
  // Links.
  s = s.replace(/href="\.\/(Axioma [^"#]+\.dc\.html)(#[^"]*)?"/g, (all, f, h = '') => {
    if (!LINKS[f]) throw new Error(`${name}: unknown link ${f}`);
    return `href="${LINKS[f] === '/' && h ? '/' : LINKS[f]}${h}"`;
  });
  s = s.replace(/href="https:\/\/axioma-corp\.com(\/[^"]*)"/g, 'href="$1"');
  // Lazy-load images below the header.
  let imgIndex = 0;
  s = s.replace(/<img\b(?![^>]*\b(?:loading|fetchpriority)=)([^>]*)>/g, (all, attrs) => {
    imgIndex += 1;
    return imgIndex <= 2 ? all : `<img${attrs} loading="lazy" decoding="async">`;
  });
  // Astro treats { } in text as expressions: escape them outside tags.
  s = s.split(/(<[^>]+>)/).map((part) => (part.startsWith('<') ? part : part.replace(/\{/g, '&#123;').replace(/\}/g, '&#125;'))).join('');
  return s.replace(/\n{3,}/g, '\n\n').trim();
}

// ---- head ----
function headMeta(helmet) {
  const meta = (attr, key) => (helmet.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`)) || [])[1];
  return {
    title: (helmet.match(/<title>([^<]*)<\/title>/) || [])[1],
    description: meta('name', 'description') || meta('property', 'og:description'),
    canonical: (helmet.match(/<link rel="canonical" href="([^"]*)"/) || [])[1],
    ogTitle: meta('property', 'og:title'),
  };
}

// ---- main ----
const hover = new Map();
const styleFiles = new Map();
const scriptFiles = new Map();
const pageInfo = {};
const wordmarkDone = { done: false };

for (const name of PAGES) {
  const file = path.join(DIST, `${name}.html`);
  const { template, res } = readBundle(file);
  const assets = {};
  for (const [id, r] of Object.entries(res)) {
    const head = r.bytes.subarray(0, 400).toString('utf8');
    if (r.mime === 'image/png') {
      const rel = 'public/assets/site/img/axioma-wordmark.webp';
      if (!wordmarkDone.done) {
        const tmp = path.join(SITE, '.wordmark.png');
        fs.writeFileSync(tmp, r.bytes);
        execFileSync('cwebp', ['-quiet', '-lossless', '-resize', '336', '0', '-metadata', 'none', tmp, '-o', out(rel)]);
        fs.rmSync(tmp);
        wordmarkDone.done = true;
      }
      assets[id] = '/assets/site/img/axioma-wordmark.webp';
    } else if (r.mime === 'text/html' && head.includes('Coverage')) {
      assets[id] = '/embed/coverage.html';
      writeCoverage(r.bytes.toString('utf8'));
    } else if (/javascript/.test(r.mime)) {
      const hit = SCRIPTS.find(([, sig]) => head.includes(sig));
      if (hit) {
        const rel = `public/assets/site/js/${hit[0]}.js`;
        const prev = scriptFiles.get(hit[0]);
        if (prev && prev !== hash(r.bytes)) throw new Error(`${name}: ${hit[0]} differs between pages`);
        scriptFiles.set(hit[0], hash(r.bytes));
        fs.writeFileSync(out(rel), r.bytes);
        assets[id] = `/assets/site/js/${hit[0]}.js`;
      } else if (!DROP_SCRIPTS.some((d) => head.includes(d)) && !head.includes('@license React')) {
        throw new Error(`${name}: unrecognised script ${id}: ${head.slice(0, 80)}`);
      }
    }
  }

  const helmet = template.match(/<helmet>([\s\S]*?)<\/helmet>/)[1];
  const css = (helmet.match(/<style>([\s\S]*?)<\/style>/g) || []).map((b) => b.replace(/<\/?style>/g, '')).join('\n').trim();
  const cssFile = `page-${hash(css)}.css`;
  styleFiles.set(cssFile, css);
  const scripts = [...helmet.matchAll(/<script src="([0-9a-f-]{36})"><\/script>/g)].map((m) => assets[m[1]]).filter(Boolean);
  const loadsThree = helmet.includes('three-0.160.0.min.js');

  const body = template.split('</helmet>')[1].split('</x-dc>')[0];
  const ctx = { hover, interactive: INTERACTIVE.has(name) };
  const markup = postProcess(renderBlock(body, componentValues(template), ctx), name, assets);
  const meta = headMeta(helmet);
  pageInfo[name] = { ...meta, cssFile, scripts, loadsThree };

  const scriptList = scripts.filter((s) => !s.endsWith('/preloader.js'));
  const astro = `---
// Converted from the design-tool bundle by tools/convert-bundles.mjs; edit freely from here on.
import Base from '../layouts/Base.astro';
import '../styles/${cssFile}';
import '../styles/hover.css';

const page = ${JSON.stringify({ slug: name, title: meta.title, description: meta.description, canonical: meta.canonical }, null, 2)};
const scripts = ${JSON.stringify(scriptList)};
---
<Base {...page} scripts={scripts}${name === 'index' ? ' preloader' : ''}${name === 'index' || INTERACTIVE.has(name) ? ` pageScript="/assets/site/js/page-${name}.js"` : ''}>
${markup}
</Base>
`;
  fs.writeFileSync(out(`src/pages/${name}.astro`), astro);
}

for (const [f, css] of styleFiles) fs.writeFileSync(out(`src/styles/${f}`), `${css}\n`);
fs.writeFileSync(out('src/styles/hover.css'),
  `/* Hover states (were style-hover="..." in the design-tool pages). !important beats the inline styles. */\n${
    [...hover].map(([cls, css]) => `.${cls}:hover { ${css.split(';').filter(Boolean).map((d) => `${d.trim()} !important`).join('; ')}; }`).join('\n')}\n`);
fs.writeFileSync(out('tools/convert-report.json'), JSON.stringify(pageInfo, null, 2));
console.log(`converted ${PAGES.length} pages; ${hover.size} hover classes; ${styleFiles.size} page stylesheets; scripts: ${[...scriptFiles.keys()].join(', ')}`);

// ---- coverage embed: plain HTML + fonts + one inline script ----
function writeCoverage(html) {
  const manifest = JSON.parse(html.match(/<script type="__bundler\/manifest"[^>]*>([\s\S]*?)<\/script>/)[1].trim());
  let tpl = JSON.parse(html.match(/<script type="__bundler\/template"[^>]*>([\s\S]*?)<\/script>/)[1].trim());
  for (const [id, v] of Object.entries(manifest)) {
    const buf = Buffer.from(v.data, 'base64');
    const bytes = v.compressed ? zlib.gunzipSync(buf) : buf;
    if (v.mime !== 'font/woff2') throw new Error(`coverage: unexpected ${v.mime}`);
    const rel = `/embed/fonts/${hash(bytes)}.woff2`;
    fs.writeFileSync(out(`public${rel}`), bytes);
    tpl = tpl.split(id).join(rel);
  }
  const scripts = [...tpl.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  scripts.forEach((m, i) => {
    fs.writeFileSync(out(`public/embed/coverage-${i}.js`), m[1]);
    tpl = tpl.replace(m[0], () => `<script src="/embed/coverage-${i}.js"></script>`);
  });
  tpl = tpl.replace(/<head>/, '<head>\n<meta name="robots" content="noindex">');
  fs.writeFileSync(out('public/embed/coverage.html'), tpl);
}
