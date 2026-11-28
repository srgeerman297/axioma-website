// Share image (1200 x 630 PNG) for a page, drawn with Satori and rendered with resvg.
// House rules: typed AXIOMA wordmark at 0.18em tracking with nothing over it; the services line is
// tracked type between thin blue rules (never filled boxes); info@ sits directly under the website.
import fs from 'node:fs';
import path from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

// Paths from the site/ folder: Astro bundles this module, so import.meta.url is not stable.
const file = (rel) => fs.readFileSync(path.join(process.cwd(), rel));
const FONTS = [
  { name: 'Archivo', data: file('node_modules/@fontsource/archivo/files/archivo-latin-400-normal.woff'), weight: 400, style: 'normal' },
  { name: 'Archivo', data: file('node_modules/@fontsource/archivo/files/archivo-latin-600-normal.woff'), weight: 600, style: 'normal' },
  { name: 'JetBrains Mono', data: file('node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff'), weight: 400, style: 'normal' },
  { name: 'JetBrains Mono', data: file('node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff'), weight: 500, style: 'normal' },
];
const MARK = `data:image/png;base64,${file('src/assets/axioma-mark.png').toString('base64')}`;

const C = { bg: '#06070A', text: '#EDEEF0', muted: '#B7BDC7', accent: '#4D8BFF', accent2: '#78AFFF', line: 'rgba(255,255,255,0.10)' };
const h = (type, style, ...children) => ({ type, props: { style: { display: 'flex', ...style }, children: children.flat() } });
const img = (src, style) => ({ type: 'img', props: { src, style } });

function rule(width) {
  return h('div', { width, height: 1, background: C.accent });
}

export function cardTree({ kicker, headline }) {
  const size = headline.length > 46 ? 60 : headline.length > 30 ? 68 : 78;
  return h('div', {
    // Satori adds padding to width/height, so the box is sized without it.
    width: 1200 - 144, height: 630 - 112, flexDirection: 'column', justifyContent: 'space-between',
    background: C.bg, color: C.text, padding: '56px 72px', fontFamily: 'Archivo',
    backgroundImage: 'linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(180deg, #0B2258 0%, #080D1C 55%, #06070A 100%)',
    backgroundSize: '100px 100%, 100% 100%',
  },
  // Brand row: mark + typed wordmark, islands on the right.
  h('div', { alignItems: 'center', justifyContent: 'space-between' },
    h('div', { alignItems: 'center', gap: 18 },
      img(MARK, { width: 46, height: 46 }),
      h('div', { fontSize: 30, fontWeight: 600, letterSpacing: '0.18em', color: C.text }, 'AXIOMA')),
    h('div', { fontFamily: 'JetBrains Mono', fontSize: 13, letterSpacing: '0.12em', color: C.muted }, 'ARUBA · CURAÇAO · SINT MAARTEN · SURINAME')),
  // Kicker + headline.
  h('div', { flexDirection: 'column', gap: 22 },
    h('div', { fontFamily: 'JetBrains Mono', fontSize: 18, letterSpacing: '0.22em', color: C.accent }, kicker.toUpperCase()),
    h('div', { fontSize: size, fontWeight: 600, lineHeight: 1.02, letterSpacing: '-0.02em', maxWidth: 1000 }, headline)),
  // Services line between thin rules; website with info@ directly under it.
  h('div', { alignItems: 'flex-end', justifyContent: 'space-between' },
    h('div', { alignItems: 'center', gap: 18 },
      rule(44),
      h('div', { fontFamily: 'JetBrains Mono', fontWeight: 500, fontSize: 17, letterSpacing: '0.24em', color: C.text }, 'RISK · COMPLIANCE · AUDIT · FINTECH'),
      rule(44)),
    h('div', { flexDirection: 'column', alignItems: 'flex-end', gap: 6, fontFamily: 'JetBrains Mono', fontSize: 17, letterSpacing: '0.08em' },
      h('div', { color: C.text }, 'www.axioma-corp.com'),
      h('div', { color: C.accent2 }, 'info@axioma-corp.com'))));
}

export async function renderCard(card) {
  const svg = await satori(cardTree(card), { width: 1200, height: 630, fonts: FONTS });
  return new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
}
