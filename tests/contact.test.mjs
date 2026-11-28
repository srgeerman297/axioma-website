// Run: node --test tests/contact.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { enquiryEmail, ISLANDS, SERVICES, validateEnquiry } from '../src/contact/enquiry.js';

// Node will not load functions/*.js as ES modules here (no package.json "type"), so load a .mjs
// copy with its relative imports pointed at the real files.
const root = fileURLToPath(new URL('..', import.meta.url));
const fnSrc = fs.readFileSync(path.join(root, 'functions/api/contact.js'), 'utf8')
  .replace(/from '\.\.\/\.\.\/(src\/[^']+)'/g, (_, rel) => `from '${pathToFileURL(path.join(root, rel)).href}'`);
const fnCopy = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'axioma-fn-')), 'contact.mjs');
fs.writeFileSync(fnCopy, fnSrc);
const { onRequestPost } = await import(pathToFileURL(fnCopy).href);

const good = { name: '  Ana  Croes ', organization: 'Bank', email: 'Ana@Example.com', phone: '+297 1', service: 'Compliance / AML', island: 'Aruba', message: 'Need help with AML.' };

test('accepts a complete enquiry and normalises it', () => {
  const v = validateEnquiry(good);
  assert.equal(v.ok, true);
  assert.equal(v.data.name, 'Ana Croes');
  assert.equal(v.data.email, 'ana@example.com');
  assert.equal(v.data.service, 'Compliance / AML');
});

test('rejects missing name/message and bad email', () => {
  assert.equal(validateEnquiry({ ...good, name: ' ' }).ok, false);
  assert.equal(validateEnquiry({ ...good, message: '' }).ok, false);
  assert.match(validateEnquiry({ ...good, email: 'nope' }).error, /valid email/);
  assert.equal(validateEnquiry(null).ok, false);
});

test('drops service and island values that are not on the lists', () => {
  const v = validateEnquiry({ ...good, service: '<script>', island: 'Mars' });
  assert.equal(v.data.service, '');
  assert.equal(v.data.island, '');
  assert.ok(SERVICES.length > 5 && ISLANDS.includes('Curaçao'));
});

test('email escapes HTML and caps length', () => {
  const v = validateEnquiry({ ...good, name: '<b>x</b>', message: '<img src=x onerror=alert(1)>' + 'a'.repeat(5000) });
  const mail = enquiryEmail(v.data);
  assert.ok(!mail.html.includes('<img src=x'));
  assert.ok(mail.html.includes('&lt;img'));
  assert.ok(v.data.message.length <= 4000);
  assert.match(mail.subject, /^Website enquiry: Compliance \/ AML/);
});

const req = (body, origin = 'https://axioma-corp.com') => new Request('https://axioma-corp.com/api/contact', {
  method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body),
});

test('endpoint refuses other origins', async () => {
  const res = await onRequestPost({ request: req(good, 'https://evil.example'), env: {} });
  assert.equal(res.status, 403);
});

test('endpoint quietly accepts bots (honeypot or too fast) without sending', async () => {
  const sent = [];
  globalThis.fetch = async (...a) => { sent.push(a); return new Response('{}', { status: 500 }); };
  let res = await onRequestPost({ request: req({ ...good, company_url: 'x', started_at: Date.now() - 10000 }), env: {} });
  assert.equal((await res.json()).ok, true);
  res = await onRequestPost({ request: req({ ...good, started_at: Date.now() }), env: {} });
  assert.equal((await res.json()).ok, true);
  assert.equal(sent.length, 0);
});

test('endpoint reports invalid input and an unconfigured mailer', async () => {
  let res = await onRequestPost({ request: req({ ...good, email: 'x', started_at: Date.now() - 10000 }), env: {} });
  assert.equal(res.status, 422);
  res = await onRequestPost({ request: req({ ...good, started_at: Date.now() - 10000 }), env: {} });
  assert.equal(res.status, 502);
  assert.match((await res.json()).error, /info@axioma-corp\.com/);
});
