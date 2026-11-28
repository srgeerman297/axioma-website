// Visual check: screenshots every main page on two sites (default: live axioma-corp.com vs a local
// build served on :8792) at desktop and phone width, and reports how many pixels differ.
// Motion is switched off on both sides (reduced motion + no CSS animation) so frames are comparable.
// Uses the installed Google Chrome, headless. Output: site/tools/compare-out/ (git-ignored).
// Usage: node tools/compare-screens.mjs [oldBase] [newBase]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

const OLD = process.argv[2] || 'https://axioma-corp.com';
const NEW = process.argv[3] || 'http://127.0.0.1:8792';
const OUT = fileURLToPath(new URL('./compare-out/', import.meta.url));
const PAGES = ['/', '/about', '/name', '/compliance', '/risk-management', '/audit', '/fintech', '/solutions',
  '/case-studies', '/case-artificial-intelligence', '/courses', '/faq', '/contact', '/privacy-statement'];
const VIEWS = [{ name: 'desktop', width: 1440, height: 900 }, { name: 'phone', width: 390, height: 844, isMobile: true }];
const FREEZE = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' +
  '#ax-preload,whatsapp-chat,canvas{visibility:hidden!important}';

fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });

async function shot(ctx, url) {
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(2500); // the old bundle pages unpack themselves after load
  await page.addStyleTag({ content: FREEZE });
  await page.evaluate(async () => {
    // Load lazy images now (a full-page screenshot does not scroll), then return to the top.
    document.querySelectorAll('img[loading="lazy"]').forEach((i) => { i.loading = 'eager'; });
    for (let y = 0, i = 0; y < document.body.scrollHeight && i < 60; y += 700, i++) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); }
    window.scrollTo(0, 0);
  });
  await page.evaluate(() => Promise.all([...document.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; })))));
  await page.waitForTimeout(1000);
  const buf = await page.screenshot({ fullPage: true });
  await page.close();
  return PNG.sync.read(buf);
}

function crop(png, w, h) {
  if (png.width === w && png.height === h) return png;
  const out = new PNG({ width: w, height: h });
  PNG.bitblt(png, out, 0, 0, w, h, 0, 0);
  return out;
}

const rows = [];
for (const view of VIEWS) {
  const ctx = await browser.newContext({ viewport: { width: view.width, height: view.height }, isMobile: !!view.isMobile, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  for (const p of PAGES) {
    const [a, b] = [await shot(ctx, OLD + p), await shot(ctx, NEW + p)];
    const w = Math.min(a.width, b.width);
    const h = Math.min(a.height, b.height);
    const diff = new PNG({ width: w, height: h });
    const n = pixelmatch(crop(a, w, h).data, crop(b, w, h).data, diff.data, w, h, { threshold: 0.12 });
    const slug = `${view.name}-${p === '/' ? 'index' : p.slice(1)}`;
    fs.writeFileSync(path.join(OUT, `${slug}-old.png`), PNG.sync.write(a));
    fs.writeFileSync(path.join(OUT, `${slug}-new.png`), PNG.sync.write(b));
    fs.writeFileSync(path.join(OUT, `${slug}-diff.png`), PNG.sync.write(diff));
    console.log(view.name, p, a.height, b.height);
    rows.push({ page: p, view: view.name, heightOld: a.height, heightNew: b.height, diffPct: +(100 * n / (w * h)).toFixed(2) });
  }
  await ctx.close();
}
await browser.close();
console.table(rows);
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(rows, null, 2));
