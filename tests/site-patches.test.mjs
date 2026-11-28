// Run: node --test tests/site-patches.test.mjs
// Runs the build-time patch scripts on a temporary copy of the site and checks the result.
import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'axioma-site-'));
for (const f of fs.readdirSync(root).filter((f) => f.endsWith('.html'))) fs.copyFileSync(path.join(root, f), path.join(tmp, f));
for (const d of ['press', 'managed-finance', 'risk-intelligence', 'biometric-intelligence', 'ai-compliance-masterclass-2026']) {
  fs.cpSync(path.join(root, d), path.join(tmp, d), { recursive: true, filter: (s) => !/\.(mp4|jpg)$/.test(s) });
}
fs.mkdirSync(path.join(tmp, 'assets'));
for (const d of ['img', 'docs']) fs.cpSync(path.join(root, 'assets', d), path.join(tmp, 'assets', d), { recursive: true });

const PATCHES = ['preloader', 'footer', 'risk-intelligence', 'biometric-intelligence', 'assets', 'nav', 'contact-form'];
const run = () => PATCHES.map((p) => execFileSync('node', [path.join(root, 'scripts', `patch-${p}.mjs`), tmp]).toString());
const read = (f) => fs.readFileSync(path.join(tmp, f), 'utf8');
const template = (f) => JSON.parse(read(f).match(/<script type="__bundler\/template"[^>]*>([\s\S]*?)<\/script>/)[1].trim());

run();

test('no page loads anything from the old WordPress host or unpkg', () => {
  const pages = [...fs.readdirSync(tmp).filter((f) => f.endsWith('.html')), 'press/index.html', 'managed-finance/index.html'];
  for (const f of pages) {
    const html = read(f).replace(/<script type="__bundler\/ext_resources"[\s\S]*?<\/script>/, '');
    assert.doesNotMatch(html, /wp-content\/uploads|unpkg\.com/, f);
  }
  assert.ok(template('index.html').includes('s.src="/assets/vendor/three-0.160.0.min.js"'));
  assert.ok(template('index.html').includes('src="/assets/img/axioma-leadership-home.webp"'));
});

test('LOGIN link is gone and leadership photo is labelled', () => {
  assert.ok(!template('index.html').includes('axioma-login'));
  assert.ok(template('index.html').includes('aria-label="Stephen Geerman and Jean-Pierre Kelly, AXIOMA leadership"'));
  assert.ok(template('about.html').includes('alt="{{ t.name }}"'));
});

test('contact form posts to /api/contact with service and island fields', () => {
  const t = template('contact.html');
  assert.ok(t.includes('fetch("/api/contact"'));
  assert.ok(t.includes('sc-camel-on-change="{{ onService }}"') && t.includes('sc-camel-on-change="{{ onIsland }}"'));
  assert.ok(t.includes('{{ mailtoHref }}'));
  assert.doesNotMatch(t, /formsubmit|web3forms|access_key/);
});

test('patches are idempotent', () => {
  const before = fs.readdirSync(tmp).filter((f) => f.endsWith('.html')).map(read);
  const out = run().join('');
  assert.match(out, /in 0 page\(s\)/);
  assert.deepEqual(fs.readdirSync(tmp).filter((f) => f.endsWith('.html')).map(read), before);
});
