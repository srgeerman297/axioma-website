// Run: node --test tests/registration-closed.test.mjs
// The masterclass has been held: public registration must be refused before anything is stored.
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { REGISTRATION_OPEN } from '../src/masterclass/config.js';

const root = fileURLToPath(new URL('..', import.meta.url));
// Same .mjs-copy approach as tests/contact.test.mjs (Node won't import functions/*.js directly).
const src = fs.readFileSync(path.join(root, 'functions/api/masterclass/register.js'), 'utf8')
  .replace(/from '\.\.\/\.\.\/\.\.\/(src\/[^']+)'/g, (_, rel) => `from '${pathToFileURL(path.join(root, rel)).href}'`);
const copy = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'axioma-reg-')), 'register.mjs');
fs.writeFileSync(copy, src);
const { onRequestPost } = await import(pathToFileURL(copy).href);

test('registration is closed and refuses without touching the database', async () => {
  assert.equal(REGISTRATION_OPEN, false);
  const db = new Proxy({}, { get() { throw new Error('database must not be used'); } });
  const request = new Request('https://axioma-corp.com/api/masterclass/register', {
    method: 'POST', headers: { origin: 'https://axioma-corp.com', 'content-type': 'application/json' }, body: '{}',
  });
  const res = await onRequestPost({ request, env: { MASTERCLASS_DB: db }, waitUntil() {} });
  assert.equal(res.status, 410);
  const body = await res.json();
  assert.equal(body.closed, true);
  assert.match(body.error, /info@axioma-corp\.com/);
});
