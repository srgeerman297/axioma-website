// Run: node --test tests/intelligence.test.mjs
// AXIOMA Intelligence sign-up: validation, invitation tokens, the public endpoints (against a real
// SQLite copy of the D1 schema), double opt-in, unsubscribe, retention and the back-office export.
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  INTELLIGENCE, confirmEmail, makeInviteToken, readInviteToken, validateSignup, welcomeEmail,
} from '../src/intelligence/core.js';
import { purgeExpired } from '../src/intelligence/store.js';

const root = fileURLToPath(new URL('..', import.meta.url));
async function loadFunction(rel) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8')
    .replace(/from '(?:\.\.\/)+(src\/[^']+)'/g, (_, r) => `from '${pathToFileURL(path.join(root, r)).href}'`);
  const copy = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'axioma-intel-')), 'fn.mjs');
  fs.writeFileSync(copy, src);
  return import(pathToFileURL(copy).href);
}
const subscribe = await loadFunction('functions/api/intelligence/subscribe.js');
const confirm = await loadFunction('functions/api/intelligence/confirm.js');
const unsubscribe = await loadFunction('functions/api/intelligence/unsubscribe.js');
const invite = await loadFunction('functions/api/intelligence/invite.js');
const admin = await loadFunction('functions/api/masterclass/admin/[[path]].js');

function d1() {
  const sql = new DatabaseSync(':memory:');
  for (const f of ['0001_masterclass_registrations.sql', '0002_intelligence_subscribers.sql']) {
    sql.exec(fs.readFileSync(path.join(root, 'migrations', f), 'utf8'));
  }
  const stmt = (q, args = []) => ({
    q, args,
    bind: (...a) => stmt(q, a),
    first: async () => sql.prepare(q).get(...args) ?? null,
    all: async () => ({ results: sql.prepare(q).all(...args) }),
    run: async () => sql.prepare(q).run(...args),
  });
  return {
    sql,
    prepare: (q) => stmt(q),
    batch: async (list) => {
      sql.exec('BEGIN');
      try { for (const s of list) sql.prepare(s.q).run(...s.args); sql.exec('COMMIT'); } catch (e) { sql.exec('ROLLBACK'); throw e; }
    },
  };
}

const ORIGIN = 'https://axioma-corp.com';
const SECRET = 'x'.repeat(40);
function mailer() {
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('login.microsoftonline.com')) return new Response(JSON.stringify({ access_token: 't' }));
    if (String(url).includes('graph.microsoft.com')) { sent.push(JSON.parse(init.body).message); return new Response(null, { status: 202 }); }
    return realFetch(url, init);
  };
  return { sent, restore: () => { globalThis.fetch = realFetch; } };
}
const envFor = (db) => ({ MASTERCLASS_DB: db, NEWSLETTER_SECRET: SECRET, GRAPH_TENANT_ID: 't', GRAPH_CLIENT_ID: 'c', GRAPH_CLIENT_SECRET: 's' });
const req = (p, body, { origin = ORIGIN, method = 'POST' } = {}) => new Request(`${ORIGIN}${p}`, {
  method, headers: { origin, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9' },
  body: method === 'POST' ? JSON.stringify(body) : undefined,
});
const form = (extra = {}) => ({
  first_name: 'Maria', last_name: 'Croes', email: 'Maria@Example.com', organisation: 'Bank', consent: true,
  started_at: Date.now() - 10_000, ...extra,
});
const tokenFrom = (msg, key) => decodeURIComponent(msg.body.content.match(new RegExp(`[?&]${key}=([A-Za-z0-9_%-]+)`))[1]);

test('validation needs a first name, a valid email and the consent tick', () => {
  assert.equal(validateSignup(form()).ok, true);
  assert.equal(validateSignup(form()).data.email_norm, 'maria@example.com');
  assert.equal(validateSignup(form({ first_name: ' ' })).ok, false);
  assert.equal(validateSignup(form({ email: 'nope' })).ok, false);
  assert.equal(validateSignup(form({ consent: false })).ok, false);
  assert.equal(validateSignup(form({ first_name: 'TEST Ana' })).data.is_test, 1);
  assert.equal(validateSignup(form({ first_name: "Zoë-Ann O'Neil" })).ok, true);
  for (const bad of ['Visit cheap.example', 'http://x', 'a@b', 'Win 1000', 'x/y']) {
    assert.equal(validateSignup(form({ first_name: bad })).ok, false, bad);
  }
});

test('a stranger typing an unsubscribed address cannot undo the opt-out; only the owner confirming can', async () => {
  const db = d1(); const m = mailer();
  try {
    await subscribe.onRequestPost({ request: req('/api/intelligence/subscribe', form()), env: envFor(db) });
    await confirm.onRequestPost({ request: req('/api/intelligence/confirm', { t: tokenFrom(m.sent[0], 't') }), env: envFor(db) });
    await unsubscribe.onRequestPost({ request: new Request(`${ORIGIN}/api/intelligence/unsubscribe?u=${tokenFrom(m.sent[1], 'u')}`, { method: 'POST' }), env: envFor(db) });
    db.sql.prepare("UPDATE intelligence_subscribers SET confirm_sent_at = '2020-01-01T00:00:00Z'").run();
    const before = db.sql.prepare('SELECT * FROM intelligence_subscribers').get();

    await subscribe.onRequestPost({ request: req('/api/intelligence/subscribe', form({ first_name: 'Someone' })), env: envFor(db) });
    let row = db.sql.prepare('SELECT * FROM intelligence_subscribers').get();
    assert.equal(row.status, 'unsubscribed');
    assert.equal(row.unsubscribed_at, before.unsubscribed_at);
    assert.equal(row.first_name, 'Maria');
    assert.equal(row.consent_at, before.consent_at);

    const again = await subscribe.onRequestPost({ request: req('/api/intelligence/subscribe', form()), env: envFor(db) });
    assert.equal((await again.json()).state, 'check_email');
    assert.equal(m.sent.length, 3, 'resend cooldown applies to unsubscribed rows too');

    const ok = await confirm.onRequestPost({ request: req('/api/intelligence/confirm', { t: tokenFrom(m.sent[2], 't') }), env: envFor(db) });
    assert.equal((await ok.json()).state, 'subscribed');
    row = db.sql.prepare('SELECT * FROM intelligence_subscribers').get();
    assert.equal(row.status, 'subscribed');
    assert.equal(row.unsubscribed_at, null);
    assert.notEqual(row.consent_at, before.consent_at, 'fresh consent record at confirmation');

    const old = await confirm.onRequestPost({ request: req('/api/intelligence/confirm', { t: tokenFrom(m.sent[0], 't') }), env: envFor(db) });
    assert.equal(old.status, 404, 'old links stop working');
  } finally { m.restore(); }
});

test('invitation tokens round-trip, hide the address and reject tampering, other keys and expiry', async () => {
  const t = await makeInviteToken(SECRET, { email: 'ana@bank.aw', first_name: 'Ana' });
  assert.ok(!t.includes('ana') && !Buffer.from(t, 'base64url').toString().includes('ana@'));
  assert.deepEqual(await readInviteToken(SECRET, t), { email: 'ana@bank.aw', first_name: 'Ana' });
  assert.equal(await readInviteToken('y'.repeat(40), t), null);
  assert.equal(await readInviteToken(SECRET, `${t.slice(0, -2)}AA`), null);
  assert.equal(await readInviteToken(undefined, t), null);
  const old = await makeInviteToken(SECRET, { email: 'ana@bank.aw' }, Date.now() - (INTELLIGENCE.inviteDays + 1) * 864e5);
  assert.equal(await readInviteToken(SECRET, old), null);
});

test('emails carry the right link, the unsubscribe link and the AXIOMA contact lines in order', () => {
  const c = confirmEmail('https://axioma-corp.com/intelligence/confirm/?t=abc');
  assert.match(c.html, /intelligence\/confirm\/\?t=abc/);
  assert.match(c.text, /^Hello,/, 'the unverified email carries nothing the visitor typed');
  const w = welcomeEmail({ first_name: 'Ana' }, 'https://axioma-corp.com/intelligence/unsubscribe/?u=xyz');
  assert.match(w.text, /11 January 2027/);
  assert.match(w.html, /unsubscribe\/\?u=xyz/);
  assert.match(w.html, /www\.axioma-corp\.com<\/a><br><a href="mailto:info@axioma-corp\.com"/);
});

test('website sign-up is pending until the emailed link is confirmed, then welcome; unsubscribe works', async () => {
  const db = d1(); const m = mailer();
  try {
    const r = await subscribe.onRequestPost({ request: req('/api/intelligence/subscribe', form()), env: envFor(db) });
    assert.deepEqual(await r.json(), { ok: true, state: 'check_email' });
    let row = db.sql.prepare('SELECT * FROM intelligence_subscribers').get();
    assert.equal(row.status, 'pending');
    assert.equal(row.source, 'website');
    assert.equal(row.consent_text, INTELLIGENCE.consentText);
    assert.ok(row.confirm_sent_at);
    assert.equal(m.sent.length, 1);
    assert.equal(m.sent[0].toRecipients[0].emailAddress.address, 'Maria@Example.com');
    const t = tokenFrom(m.sent[0], 't');
    assert.notEqual(row.confirm_token_hash, t, 'only a hash of the token is stored');

    const bad = await confirm.onRequestPost({ request: req('/api/intelligence/confirm', { t: 'A'.repeat(22) }), env: envFor(db) });
    assert.equal(bad.status, 404);
    const ok = await confirm.onRequestPost({ request: req('/api/intelligence/confirm', { t }), env: envFor(db) });
    assert.equal((await ok.json()).state, 'subscribed');
    row = db.sql.prepare('SELECT * FROM intelligence_subscribers').get();
    assert.equal(row.status, 'subscribed');
    assert.ok(row.confirmed_at);
    assert.equal(m.sent.length, 2, 'welcome email');
    const again = await confirm.onRequestPost({ request: req('/api/intelligence/confirm', { t }), env: envFor(db) });
    assert.equal((await again.json()).state, 'already');

    // A stranger re-submitting the address learns nothing and triggers no email.
    const dup = await subscribe.onRequestPost({ request: req('/api/intelligence/subscribe', form()), env: envFor(db) });
    assert.equal((await dup.json()).state, 'check_email');
    assert.equal(m.sent.length, 2);

    const u = tokenFrom(m.sent[1], 'u');
    const un = await unsubscribe.onRequestPost({ request: new Request(`${ORIGIN}/api/intelligence/unsubscribe?u=${u}`, { method: 'POST', body: 'List-Unsubscribe=One-Click', headers: { 'content-type': 'application/x-www-form-urlencoded' } }), env: envFor(db) });
    assert.equal((await un.json()).state, 'unsubscribed');
    row = db.sql.prepare('SELECT * FROM intelligence_subscribers').get();
    assert.equal(row.status, 'unsubscribed');
    assert.equal(row.organisation, null, 'only the address and consent record are kept');
    const actions = db.sql.prepare('SELECT action FROM audit_log ORDER BY id').all().map((a) => a.action);
    assert.deepEqual(actions, ['intelligence_signup_pending', 'intelligence_confirmed', 'intelligence_unsubscribed']);
  } finally { m.restore(); }
});

test('expired confirmation links are refused', async () => {
  const db = d1(); const m = mailer();
  try {
    await subscribe.onRequestPost({ request: req('/api/intelligence/subscribe', form()), env: envFor(db) });
    db.sql.prepare("UPDATE intelligence_subscribers SET confirm_expires_at = '2020-01-01T00:00:00Z'").run();
    const r = await confirm.onRequestPost({ request: req('/api/intelligence/confirm', { t: tokenFrom(m.sent[0], 't') }), env: envFor(db) });
    assert.equal(r.status, 410);
  } finally { m.restore(); }
});

test('a personal invitation subscribes at once, but only for the invited address', async () => {
  const db = d1(); const m = mailer();
  try {
    const t = await makeInviteToken(SECRET, { email: 'maria@example.com', first_name: 'Maria' });
    const g = await invite.onRequestGet({ request: new Request(`${ORIGIN}/api/intelligence/invite?t=${t}`), env: envFor(db) });
    assert.deepEqual(await g.json(), { ok: true, email: 'maria@example.com', first_name: 'Maria' });

    const other = await subscribe.onRequestPost({ request: req('/api/intelligence/subscribe', form({ email: 'someone@else.com', invite: t })), env: envFor(db) });
    assert.equal((await other.json()).state, 'check_email', 'a different address still needs double opt-in');

    const r = await subscribe.onRequestPost({ request: req('/api/intelligence/subscribe', form({ invite: t })), env: envFor(db) });
    assert.equal((await r.json()).state, 'subscribed');
    const row = db.sql.prepare("SELECT * FROM intelligence_subscribers WHERE email_norm = 'maria@example.com'").get();
    assert.equal(row.status, 'subscribed');
    assert.equal(row.source, 'invitation');
    assert.match(m.sent.at(-1).subject, /You are subscribed/);
    const again = await subscribe.onRequestPost({ request: req('/api/intelligence/subscribe', form({ invite: t })), env: envFor(db) });
    assert.equal((await again.json()).state, 'already');
  } finally { m.restore(); }
});

test('cross-site posts, bots and missing consent are refused without storing anything', async () => {
  const db = d1(); const m = mailer();
  try {
    const x = await subscribe.onRequestPost({ request: req('/api/intelligence/subscribe', form(), { origin: 'https://evil.example' }), env: envFor(db) });
    assert.equal(x.status, 403);
    const bot = await subscribe.onRequestPost({ request: req('/api/intelligence/subscribe', form({ website: 'spam' })), env: envFor(db) });
    assert.equal((await bot.json()).ok, true);
    const fast = await subscribe.onRequestPost({ request: req('/api/intelligence/subscribe', form({ started_at: Date.now() })), env: envFor(db) });
    assert.equal((await fast.json()).ok, true);
    const noConsent = await subscribe.onRequestPost({ request: req('/api/intelligence/subscribe', form({ consent: false })), env: envFor(db) });
    assert.equal(noConsent.status, 422);
    assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM intelligence_subscribers').get().n, 0);
    assert.equal(m.sent.length, 0);
  } finally { m.restore(); }
});

test('retention: old unconfirmed sign-ups and two-year-old unsubscribes are deleted', async () => {
  const db = d1(); const m = mailer();
  try {
    await subscribe.onRequestPost({ request: req('/api/intelligence/subscribe', form()), env: envFor(db) });
    await subscribe.onRequestPost({ request: req('/api/intelligence/subscribe', form({ email: 'keep@example.com' })), env: envFor(db) });
    db.sql.prepare("UPDATE intelligence_subscribers SET created_at = '2020-01-01T00:00:00Z' WHERE email_norm = 'maria@example.com'").run();
    await purgeExpired(db);
    assert.deepEqual(db.sql.prepare('SELECT email_norm FROM intelligence_subscribers').all().map((r) => r.email_norm), ['keep@example.com']);
  } finally { m.restore(); }
});

test('back office exports confirmed subscribers only, with unsubscribe links, behind the admin token', async () => {
  const db = d1(); const m = mailer();
  try {
    await subscribe.onRequestPost({ request: req('/api/intelligence/subscribe', form({ email: 'pending@example.com' })), env: envFor(db) });
    const t = await makeInviteToken(SECRET, { email: 'maria@example.com' });
    await subscribe.onRequestPost({ request: req('/api/intelligence/subscribe', form({ invite: t })), env: envFor(db) });
    const env = { ...envFor(db), ADMIN_TOKEN: 'secret-admin' };
    const call = (p, auth = 'secret-admin') => admin.onRequest({
      request: new Request(`${ORIGIN}/api/masterclass/admin/${p}`, { headers: { authorization: `Bearer ${auth}`, 'cf-connecting-ip': '198.51.100.1' } }),
      env, params: { path: p.split('?')[0].split('/') },
    });
    assert.equal((await call('intelligence/export.csv', 'wrong')).status, 401);
    const csv = await (await call('intelligence/export.csv')).text();
    const lines = csv.replace(/^﻿/, '').split('\r\n');
    assert.equal(lines.length, 2);
    assert.match(lines[1], /maria@example\.com/i);
    assert.match(lines[1], /\/intelligence\/unsubscribe\/\?u=/);
    assert.ok(!csv.includes('pending@example.com'));
    const sum = await (await call('intelligence/summary')).json();
    assert.equal(sum.subscribed, 1);
    assert.equal(sum.pending, 1);
  } finally { m.restore(); }
});

test('the page has no inline scripts and links the privacy section', () => {
  const html = fs.readFileSync(path.join(root, 'intelligence/index.html'), 'utf8');
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '')));
  assert.match(html, /privacy-statement#s11/);
  const priv = fs.readFileSync(path.join(root, 'site/src/pages/privacy-statement.astro'), 'utf8');
  assert.match(priv, /id="s11"[\s\S]*AXIOMA Intelligence newsletter/);
});
