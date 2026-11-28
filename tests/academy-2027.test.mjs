// Run: node --test tests/academy-2027.test.mjs
// Checks the 2027 Academy data and how /courses shows it. Builds site/dist first if it is missing.
import assert from 'node:assert/strict';
import test from 'node:test';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const site = fileURLToPath(new URL('../site/', import.meta.url));
const dist = path.join(site, 'dist');
if (!fs.existsSync(path.join(dist, 'courses.html'))) execSync('npx astro build', { cwd: site, stdio: 'ignore' });

const data = JSON.parse(fs.readFileSync(path.join(site, 'src/data/academy-2027.json'), 'utf8'));
const html = fs.readFileSync(path.join(dist, 'courses.html'), 'utf8');
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const shown = data.courses.filter((c) => c.status === 'draft');

test('the data matches the programme brief: 15 records, stable ids, no IFRS module', () => {
  assert.equal(data.courses.length, 15);
  const ids = data.courses.map((c) => c.id);
  assert.equal(new Set(ids).size, 15);
  assert.deepEqual(ids.filter((i) => i.startsWith('IA-')).sort(), ['IA-01', 'IA-02', 'IA-03', 'IA-04', 'IA-05', 'IA-06', 'IA-07', 'IA-08']);
  assert.ok(!ids.includes('MC-05'), 'MC-05 is retired');
  assert.doesNotMatch(JSON.stringify(data.courses), /IFRS/);
  for (const c of data.courses) assert.equal(c.slug, `2027-${c.id.toLowerCase()}`, c.id);
});

test('every date is a Thursday or Friday in an allowed month, and the weekday label is right', () => {
  for (const c of data.courses) {
    const d = new Date(`${c.date}T12:00:00Z`);
    assert.equal(WD[d.getUTCDay()], c.weekday, c.id);
    assert.ok(['Thu', 'Fri'].includes(c.weekday), c.id);
    assert.ok(![0, 6, 7, 11].includes(d.getUTCMonth()), `${c.id}: no public courses in Jan, Jul, Aug or Dec`);
    assert.ok(c.regular > c.earlyBird, c.id);
  }
  assert.ok(!data.courses.some((c) => c.date === '2027-06-18'), '18 June is a private reserve date');
});

test('no internal notes are stored or published', () => {
  const raw = fs.readFileSync(path.join(site, 'src/data/academy-2027.json'), 'utf8');
  assert.doesNotMatch(raw, /"(target|marketing|internal|materials)[^"]*"\s*:/i);
  assert.doesNotMatch(html, /marketing target|INTEGRTY|reserve date|IFRS|casinos/i);
});

test('/courses lists the approved-for-draft sessions in date order and hides the partner event', () => {
  const order = [...html.matchAll(/<li class="acad-item" data-track="(ia|mc)" id="(2027-[a-z]{2}-\d\d)"/g)].map((m) => m[2]);
  assert.deepEqual(order, shown.toSorted((a, b) => a.date.localeCompare(b.date)).map((c) => c.slug));
  assert.equal(order.length, 14);
  assert.ok(!order.includes('2027-mc-06'));
  assert.doesNotMatch(html, /Cryptocurrency, Stablecoins/);
  assert.match(html, /Eight progressive Internal Audit Academy modules and six specialist masterclasses/);
  for (const c of shown) assert.ok(html.includes(`datetime="${c.date}T14:00-04:00"`), c.id);
});

test('fees and the Academy package are shown excluding tax', () => {
  assert.match(html, /AWG 350<\/span>/);
  assert.match(html, /AWG 2,500 early bird · AWG 2,700 regular/);
  assert.match(html, /exclude 7% BBO\/BAZV\/BAVP/);
  assert.match(html, /id="academy-terms"/);
  assert.match(html, /at least 3 business days before the session, quoting your registration reference\. Timely cancellations are refunded in full/);
  assert.match(html, /cancelled by AXIOMA, fees paid for it will be refunded in full/);
  assert.doesNotMatch(html, /fees are provisional|proposed fee|provisional fee/i, 'the fees are final');
  assert.equal((html.match(/To be determined and shared/g) || []).length, shown.length + 1, 'location on the summary and on every session');
  assert.match(html, /src="\/assets\/site\/js\/page-courses-v2\.js"/);
});

test('/courses has the online registration form for every listed session and the package', () => {
  assert.match(html, /<form id="acad-form" class="acad-form" action="\/api\/academy\/register" method="post"/);
  assert.doesNotMatch(html, /\/api\/masterclass\/register|PAY NOW|checkout/i);
  const options = [...html.matchAll(/<option value="((?:IA|MC)-\d\d|PKG)"/g)].map((m) => m[1]);
  assert.deepEqual(options, [...shown.toSorted((a, b) => a.date.localeCompare(b.date)).map((c) => c.id), 'PKG']);
  assert.ok(!options.includes('MC-06'));
  for (const c of shown) assert.ok(html.includes(`data-acad-pick="${c.id}"`), `register button for ${c.id}`);
  assert.match(html, /data-acad-pick="PKG"/);
  assert.match(html, /Registration is open/);
  assert.match(html, /id="academy-privacy"/);
  assert.match(html, /ACAD27-PN-2026-11-28/);
  assert.doesNotMatch(html, /7700000100312347|RBC Royal Bank|Persoonsnummer\)?:? ?10032532/, 'bank details only in the email');
  assert.doesNotMatch(html, /Opens soon|Registration opens soon/);
});
