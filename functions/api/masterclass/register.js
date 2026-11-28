// POST /api/masterclass/register — public registration intake.
// Order of operations: same-origin → rate limit → anti-bot → validate →
// idempotency/duplicate → persist (system of record) → email (best effort).
import { EVENT, PRICING, REGISTRATION_OPEN, quoteRate, withTax } from '../../../src/masterclass/config.js';
import { validateRegistration } from '../../../src/masterclass/validate.js';
import {
  findActiveByEmail, findByIdempotencyKey, insertRegistration, newReference,
  nowIso, paidEarlyBirdSeats, paidSeats, rateLimited, sha256Hex, updateRegistration,
} from '../../../src/masterclass/store.js';
import { adminNotification, registrantAcknowledgment, sendMail } from '../../../src/masterclass/email.js';

const MIN_FILL_MS = 3000;
const RATE = { limit: 8, windowSec: 600 };

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
});

async function readBody(request) {
  const type = request.headers.get('content-type') || '';
  if (type.includes('application/json')) return request.json();
  const form = await request.formData();
  const out = {};
  for (const [k, v] of form.entries()) {
    out[k] = k in out ? [].concat(out[k], v) : v;
  }
  return out;
}

function successPayload(r, extra = {}) {
  return {
    ok: true,
    reference: r.registration_id,
    registration_status: r.registration_status,
    attendee_count: r.attendee_count,
    applied_rate: r.applied_rate,
    quoted_total: r.quoted_total,
    quoted_total_incl_tax: withTax(r.quoted_total),
    tax_label: PRICING.taxLabel,
    currency: r.currency,
    early_bird_provisional: r.discount_reason === 'early_bird_provisional',
    ...extra,
  };
}

async function sendRegistrationEmails(env, db, rec) {
  const ack = registrantAcknowledgment(rec);
  const adm = adminNotification(rec);
  const [ackStatus, adminStatus] = await Promise.all([
    sendMail(env, { to: rec.email, ...ack }),
    sendMail(env, { to: env.ADMIN_NOTIFY_TO || EVENT.contactEmail, ...adm, replyTo: rec.email }),
  ]);
  await updateRegistration(db, rec.registration_id,
    { ack_email_status: ackStatus, admin_email_status: adminStatus },
    'system', 'emails_dispatched', { ack: ackStatus, admin: adminStatus });
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!REGISTRATION_OPEN) {
    return json({ ok: false, closed: true, error: 'Registration has closed: the AI in Compliance masterclass took place on 19 November 2026. For an in-house session, email info@axioma-corp.com.' }, 410);
  }
  const db = env.MASTERCLASS_DB;
  if (!db) return json({ ok: false, error: 'Registration is temporarily unavailable. Please email info@axioma-corp.com.' }, 503);

  const origin = request.headers.get('origin');
  if (!origin || new URL(origin).host !== new URL(request.url).host) {
    return json({ ok: false, error: 'Invalid request origin.' }, 403);
  }

  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const ipKey = await sha256Hex(`${env.RATE_LIMIT_SALT || EVENT.code}:${ip}`);
  if (await rateLimited(db, `reg:${ipKey}`, RATE)) {
    return json({ ok: false, error: 'Too many attempts. Please wait a few minutes and try again.' }, 429);
  }

  let body;
  try { body = await readBody(request); } catch {
    return json({ ok: false, error: 'Could not read the form. Please try again.' }, 400);
  }

  // Honeypot: bots fill hidden fields. Pretend success, store nothing.
  if (body.website) return json({ ok: true, reference: 'AIC26-RECEIVED', registration_status: 'payment_pending' });
  const startedAt = Number(body.form_started_at);
  if (!Number.isFinite(startedAt) || Date.now() - startedAt < MIN_FILL_MS) {
    return json({ ok: false, error: 'Please take a moment to review the form, then submit again.' }, 400);
  }

  const idempotencyKey = typeof body.idempotency_key === 'string' ? body.idempotency_key.slice(0, 64) : '';
  const replay = await findByIdempotencyKey(db, idempotencyKey);
  if (replay) return json(successPayload(replay, { replay: true }));

  const v = validateRegistration(body);
  if (!v.ok) return json({ ok: false, errors: v.errors }, 422);
  const d = v.data;

  const existing = await findActiveByEmail(db, d.email_norm);
  if (existing) {
    // Do not reveal the existing reference to whoever typed the address;
    // re-send the acknowledgment to the address owner instead.
    waitUntil(sendMail(env, { to: existing.email, ...registrantAcknowledgment(existing) }));
    return json({
      ok: true, duplicate: true,
      message: 'A registration for this email address already exists. We have re-sent the acknowledgment, with its reference, to that address. To change participants or details, email info@axioma-corp.com.',
    });
  }

  const now = new Date();
  const { rate, reason } = quoteRate({ now, paidEarlyBirdCount: await paidEarlyBirdSeats(db) });
  const capacity = Number.parseInt(env.CAPACITY || '', 10);
  const full = Number.isInteger(capacity) && capacity > 0 && (await paidSeats(db)) >= capacity;

  const ts = nowIso();
  const rec = {
    registration_id: newReference(),
    created_at: ts,
    event_code: EVENT.code,
    ...d,
    applied_rate: rate,
    currency: 'AWG',
    quoted_total: rate * d.attendee_count,
    discount_reason: reason,
    payment_status: 'pending',
    registration_status: full ? 'waitlisted' : 'payment_pending',
    terms_accepted: 1,
    consent_timestamp: ts,
    privacy_notice_version: EVENT.privacyNoticeVersion,
    idempotency_key: idempotencyKey || null,
    ack_email_status: 'queued',
    admin_email_status: 'queued',
    is_test: /^TEST\b/i.test(d.full_name) ? 1 : 0,
    last_updated: ts,
  };

  try {
    await insertRegistration(db, rec);
  } catch (err) {
    if (String(err).includes('UNIQUE') && idempotencyKey) {
      const again = await findByIdempotencyKey(db, idempotencyKey);
      if (again) return json(successPayload(again, { replay: true }));
    }
    return json({ ok: false, error: 'We could not save your registration. Please try again or email info@axioma-corp.com.' }, 500);
  }

  waitUntil(sendRegistrationEmails(env, db, rec).catch(() => {}));
  return json(successPayload(rec), 201);
}
