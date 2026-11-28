// Run: node --test tests/academy-registration.test.mjs
// Academy 2027 online registration: pricing and deadlines per session, emails, the public endpoint
// (against a real SQLite copy of the D1 schema) and the back office's per-session rules.
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  ACADEMY, ACADEMY_REGISTRATION_OPEN, OFFERS, PACKAGE, SESSIONS, businessDaysBefore,
  findOffer, isOpen, quoteRate, settleRate,
} from '../src/academy/config.js';
import { academyAcknowledgment, academyAdminNotification, academyPaidConfirmation } from '../src/academy/email.js';
import { EVENT } from '../src/masterclass/config.js';

const root = fileURLToPath(new URL('..', import.meta.url));

// Node will not import functions/*.js directly (same approach as tests/contact.test.mjs).
async function loadFunction(rel) {
  const src = fs.readFileSync(path.join(root, rel), 'utf8')
    .replace(/from '(?:\.\.\/)+(src\/[^']+)'/g, (_, r) => `from '${pathToFileURL(path.join(root, r)).href}'`);
  const copy = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'axioma-acad-')), 'fn.mjs');
  fs.writeFileSync(copy, src);
  return import(pathToFileURL(copy).href);
}
const { onRequestPost } = await loadFunction('functions/api/academy/register.js');
const admin = await loadFunction('functions/api/masterclass/admin/[[path]].js');

// Minimal D1 shim over node:sqlite with the real migration applied.
function d1() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(fs.readFileSync(path.join(root, 'migrations/0001_masterclass_registrations.sql'), 'utf8'));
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
function post(db, body, { origin = ORIGIN } = {}) {
  const request = new Request(`${ORIGIN}/api/academy/register`, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.7' },
    body: JSON.stringify(body),
  });
  return onRequestPost({ request, env: { MASTERCLASS_DB: db }, waitUntil() {} });
}
const valid = (extra = {}) => ({
  session: 'IA-01', full_name: 'TEST Maria Croes', email: 'maria@example.com', attendee_count: '1',
  terms_accepted: '1', form_started_at: String(Date.now() - 10_000), idempotency_key: crypto.randomUUID(), ...extra,
});

test('registration is open, and only published sessions plus the package can be booked', () => {
  assert.equal(ACADEMY_REGISTRATION_OPEN, true);
  assert.equal(SESSIONS.length, 14);
  assert.equal(OFFERS.length, 15);
  assert.equal(findOffer('MC-06'), null, 'crypto masterclass stays hidden until partner approval');
  assert.equal(findOffer('MC-05'), null);
  assert.deepEqual(PACKAGE.modules, ['IA-01', 'IA-02', 'IA-03', 'IA-04', 'IA-05', 'IA-06', 'IA-07', 'IA-08']);
  assert.equal(PACKAGE.earlyBird, 2500);
  assert.equal(PACKAGE.regular, 2700);
  for (const o of OFFERS) assert.ok(o.code.startsWith('ACAD27-') && o.code !== EVENT.code, o.id);
});

test('deadlines: early bird ends 14 days before; payment, cancellation and sign-up close 3 business days before', () => {
  const ia1 = findOffer('IA-01'); // Thursday 18 February 2027
  assert.equal(ia1.earlyBirdDeadlineIso, '2027-02-04T23:59:59-04:00');
  assert.equal(ia1.deadlineIso, '2027-02-15T23:59:59-04:00');
  assert.equal(ia1.deadlineLabel, 'Monday 15 February 2027');
  assert.equal(findOffer('MC-01').deadlineLabel, 'Tuesday 23 February 2027'); // Friday session
  assert.equal(businessDaysBefore('2027-03-01', 3), '2027-02-24'); // Monday → previous Wednesday
  assert.equal(isOpen(ia1, new Date('2027-02-15T23:59:00-04:00')), true);
  assert.equal(isOpen(ia1, new Date('2027-02-16T00:00:01-04:00')), false);
  assert.equal(PACKAGE.deadlineIso, ia1.deadlineIso, 'the package follows IA-01');
});

test('early bird: first 10 paid seats per session, paid in time; groups that do not fit pay regular', () => {
  const mc3 = findOffer('MC-03'); // 395 / 450
  const early = new Date('2027-03-20T12:00:00-04:00');
  const late = new Date('2027-04-03T00:00:01-04:00');
  assert.deepEqual(quoteRate(mc3, { now: early, paidEarlyBirdCount: 0 }), { rate: 395, reason: 'early_bird_provisional' });
  assert.deepEqual(quoteRate(mc3, { now: early, paidEarlyBirdCount: 10 }), { rate: 450, reason: 'none' });
  assert.deepEqual(quoteRate(mc3, { now: late, paidEarlyBirdCount: 0 }), { rate: 450, reason: 'none' });
  assert.equal(settleRate(mc3, { paymentReceivedAt: early, attendeeCount: 1, paidEarlyBirdSeats: 9 }).rate, 395);
  assert.equal(settleRate(mc3, { paymentReceivedAt: early, attendeeCount: 1, paidEarlyBirdSeats: 10 }).rate, 450);
  assert.equal(settleRate(mc3, { paymentReceivedAt: early, attendeeCount: 3, paidEarlyBirdSeats: 8 }).rate, 450);
  assert.equal(settleRate(mc3, { paymentReceivedAt: late, attendeeCount: 1, paidEarlyBirdSeats: 0 }).rate, 450);
});

const sample = {
  registration_id: 'AX27-TEST01', event_code: 'ACAD27-IA-01', full_name: 'Maria Croes', email: 'maria@example.com',
  attendee_count: 2, applied_rate: 350, quoted_total: 700, discount_reason: 'early_bird_provisional',
  participant_names: 'Jan Kock', billing_required: 0, is_test: 0,
};

test('acknowledgment carries the session, location to be determined, bank details and the 2027 terms', () => {
  const { subject, html, text } = academyAcknowledgment(sample);
  assert.match(subject, /IA-01/);
  for (const body of [html, text]) {
    assert.match(body, /Thursday 18 February 2027/);
    assert.match(body, /To be determined and shared/);
    assert.match(body, /AWG 700\.00 excl\. 7% BBO\/BAZV\/BAVP · AWG 749\.00 incl\. taxes/);
    assert.match(body, /7700000100312347/);
    assert.match(body, /by Monday 15 February 2027/);
    assert.match(body, /Timely cancellations are refunded in full; later cancellations are not refunded/);
    assert.match(body, /first 10 paid seats, for payments received by Thursday 4 February 2027/);
    assert.doesNotMatch(body, /Meeting Room|Dakota|19 November 2026|AI in Compliance/);
  }
  const pkg = academyAcknowledgment({ ...sample, event_code: 'ACAD27-PKG', applied_rate: 2500, quoted_total: 2500, attendee_count: 1 });
  assert.match(pkg.text, /IA-08 · Thursday 4 November 2027/);
  assert.match(academyAdminNotification(sample).subject, /IA-01 — AX27-TEST01/);
  assert.match(academyPaidConfirmation(sample).text, /To be determined and shared/);
});

test('the endpoint stores a registration for the chosen session and quotes the early-bird fee', async (t) => {
  const db = d1();
  const res = await post(db, valid({ attendee_count: '2', participant_names: 'Jan Kock' }));
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.match(body.reference, /^AX27-[A-Z2-9]{6}$/);
  assert.equal(body.session, 'IA-01');
  assert.equal(body.payment_deadline, 'Monday 15 February 2027');
  const row = db.sql.prepare('SELECT * FROM registrations').get();
  assert.equal(row.event_code, 'ACAD27-IA-01');
  assert.equal(row.privacy_notice_version, ACADEMY.privacyNoticeVersion);
  assert.equal(row.is_test, 1, 'names starting with TEST are test records');
  assert.equal(row.registration_status, 'payment_pending');
  const now = Date.now();
  if (now <= Date.parse(findOffer('IA-01').earlyBirdDeadlineIso)) {
    assert.equal(row.applied_rate, 350); assert.equal(row.quoted_total, 700);
  } else t.diagnostic('past the IA-01 early-bird date: regular rate expected');

  const replay = await post(db, { ...valid({ email: 'jan@example.com' }), idempotency_key: 'k1' });
  assert.equal(replay.status, 201);
  const same = await post(db, { ...valid({ email: 'other@example.com' }), idempotency_key: 'k1' });
  assert.equal((await same.json()).replay, true, 'the same submission is not stored twice');
});

test('the same person may book several sessions, but not the same session twice', async () => {
  const db = d1();
  assert.equal((await post(db, valid())).status, 201);
  assert.equal((await post(db, valid({ session: 'MC-01' }))).status, 201);
  const dup = await (await post(db, valid())).json();
  assert.equal(dup.duplicate, true);
  assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM registrations').get().n, 2);
});

test('the endpoint refuses hidden, unknown and incomplete requests without storing them', async () => {
  const db = d1();
  const hidden = await post(db, valid({ session: 'MC-06' }));
  assert.equal(hidden.status, 422);
  assert.match((await hidden.json()).errors.session, /choose a course/);
  const missing = await (await post(db, valid({ full_name: '', terms_accepted: '' }))).json();
  assert.ok(missing.errors.full_name && missing.errors.terms_accepted);
  assert.equal((await post(db, valid(), { origin: 'https://evil.example' })).status, 403);
  assert.equal((await post(db, valid({ form_started_at: String(Date.now()) }))).status, 400);
  const bot = await (await post(db, valid({ website: 'spam' }))).json();
  assert.equal(bot.reference, 'AX27-RECEIVED');
  assert.equal(db.sql.prepare('SELECT COUNT(*) AS n FROM registrations').get().n, 0);
});

function adminCall(db, method, p, body) {
  const url = new URL(`${ORIGIN}/api/masterclass/admin/${p}`);
  const request = new Request(url, {
    method, headers: { authorization: 'Bearer t0ken', 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return admin.onRequest({ request, env: { MASTERCLASS_DB: db, ADMIN_TOKEN: 't0ken' }, params: { path: url.pathname.split('/').slice(4) } });
}

test('back office: lists per session and settles payment with the session rules', async () => {
  const db = d1();
  const { reference } = await (await post(db, valid({ session: 'MC-03', full_name: 'Ana Real', email: 'ana@example.com' }))).json();
  const events = await (await adminCall(db, 'GET', 'events')).json();
  assert.equal(events.events[0].code, EVENT.code);
  assert.equal(events.events.length, 16);
  assert.equal((await (await adminCall(db, 'GET', 'registrations')).json()).count, 0, 'default view stays the 2026 masterclass');
  const list = await (await adminCall(db, 'GET', 'registrations?event=ACAD27-MC-03')).json();
  assert.equal(list.count, 1);
  assert.equal((await adminCall(db, 'GET', 'registrations?event=NOPE')).status, 404);

  const paid = await (await adminCall(db, 'POST', `registrations/${reference}/payment`, { payment_received_at: '2027-03-20T12:00:00-04:00' })).json();
  assert.equal(paid.registration.applied_rate, 395);
  assert.equal(paid.registration.discount_reason, 'early_bird');
  assert.equal(paid.amount_due_incl_tax, 422.65);
  const sum = await (await adminCall(db, 'GET', 'summary?event=ACAD27-MC-03')).json();
  assert.equal(sum.paidEarlyBirdSeats, 1);
  assert.equal(sum.earlyBirdLimit, 10);
});
