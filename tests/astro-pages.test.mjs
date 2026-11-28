// Run: node --test tests/astro-pages.test.mjs
// Checks the main pages built by Astro (site/dist). Builds them first if site/dist is missing.
import assert from 'node:assert/strict';
import test from 'node:test';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const site = fileURLToPath(new URL('../site/', import.meta.url));
const dist = path.join(site, 'dist');
if (!fs.existsSync(path.join(dist, 'index.html'))) execSync('npx astro build', { cwd: site, stdio: 'ignore' });

const PAGES = ['index', 'about', 'name', 'compliance', 'risk-management', 'audit', 'fintech', 'solutions',
  'case-studies', 'case-artificial-intelligence', 'courses', 'faq', 'contact', 'privacy-statement',
  'understanding-global-trade-shifts-insights-for-arubas-economy'];
const read = (f) => fs.readFileSync(path.join(dist, f), 'utf8');
const text = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('every main page is readable HTML with its own metadata', () => {
  for (const p of PAGES) {
    const html = read(`${p}.html`);
    assert.match(html, /<html lang="en">/, p);
    assert.match(html, /<meta name="description" content="[^"]{40,}"/, p);
    assert.match(html, /<link rel="canonical" href="https:\/\/axioma-corp\.com\//, p);
    assert.match(html, new RegExp(`<meta property="og:image" content="https://axioma-corp.com/og/${p}.png"`), p);
    assert.match(html, /<h1\b/, p);
    assert.ok(text(html).length > 800, `${p}: too little visible text`);
    assert.doesNotMatch(html, /__bundler|requires JavaScript to display|unpkg\.com|wp-content\/uploads|\.dc\.html/, p);
    assert.ok(fs.statSync(path.join(dist, 'og', `${p}.png`)).size > 20000, `${p}: share image`);
  }
});

test('no inline executable scripts (the CSP allows only same-origin script files)', () => {
  for (const p of PAGES) {
    for (const tag of read(`${p}.html`).match(/<script\b[^>]*>/g) || []) {
      assert.ok(/\ssrc=|type="application\/ld\+json"/.test(tag), `${p}: ${tag}`);
    }
  }
});

test('structured data parses and names the organization', () => {
  const blocks = [...read('index.html').matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const org = blocks.find((b) => b['@type'] === 'ProfessionalService');
  assert.equal(org.email, 'info@axioma-corp.com');
  assert.ok(org.areaServed.length === 4);
  const faq = [...read('faq.html').matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])).find((b) => b['@type'] === 'FAQPage');
  assert.ok(faq.mainEntity.length >= 5 && faq.mainEntity.every((q) => q.acceptedAnswer.text.length > 20));
});

test('FAQ answers are all in the HTML, closed ones hidden', () => {
  const html = read('faq.html');
  const answers = html.match(/data-if="f.isOpen"/g) || [];
  assert.ok(answers.length >= 5);
  assert.equal((html.match(/data-if="f.isOpen" hidden/g) || []).length, answers.length - 1);
});

test('contact form has named fields and posts through page-contact.js', () => {
  const html = read('contact.html');
  for (const n of ['name', 'organization', 'email', 'phone', 'service', 'island', 'message', 'company_url']) {
    assert.match(html, new RegExp(`name="${n}"`), n);
  }
  assert.match(html, /<form data-contact="form"/);
  assert.match(html, /src="\/assets\/site\/js\/page-contact\.js"/);
  assert.ok(fs.readFileSync(path.join(site, 'public/assets/site/js/page-contact.js'), 'utf8').includes("fetch('/api/contact'"));
});

test('booking buttons fall back to their old targets until a Bookings link is set', () => {
  assert.match(read('index.html'), /<a href="#contact"[^>]*data-booking/);
  assert.match(read('audit.html'), /<a href="mailto:info@axioma-corp\.com"[^>]*data-booking/);
  assert.equal((read('solutions.html').match(/data-booking/g) || []).length, 2);
});

test('no links to pages that do not exist', () => {
  for (const p of PAGES) {
    const html = read(`${p}.html`);
    assert.doesNotMatch(html, /href="\/cookie-notice\/?"/, p);
    for (const [, href] of html.matchAll(/href="\/([a-z0-9-]+)"/g)) {
      const ok = fs.existsSync(path.join(dist, `${href}.html`)) || fs.existsSync(path.join(site, '..', href));
      assert.ok(ok, `${p}: /${href}`);
    }
  }
  assert.match(read('index.html'), /href="\/understanding-global-trade-shifts-insights-for-arubas-economy"/);
  // The 2026 masterclass has been held: no sign-up link to it. REGISTER NOW now opens the 2027 form.
  assert.doesNotMatch(read('courses.html'), /UPCOMING/);
  assert.doesNotMatch(read('courses.html'), /href="\/ai-compliance-masterclass-2026\/[^"]*"[^>]*>[^<]*REGISTER/);
  assert.match(read('courses.html'), /href="#academy-register"[^>]*>REGISTER NOW →/);
});
