// POST /api/academy/register — Academy 2027 registration intake (one session, or the full Academy).
// Same order of operations and storage as /api/masterclass/register: same-origin → rate limit →
// anti-bot → validate → session open? → idempotency/duplicate → persist → email (best effort).
// Each session is stored under its own event_code (ACAD27-IA-01 …), so it never touches 2026 records.
import { PRICING, withTax } from '../../../src/masterclass/config.js';
import { validateRegistration } from '../../../src/masterclass/validate.js';
import {
  findActiveByEmail, findByIdempotencyKey, insertRegistration, newReference,
  nowIso, paidEarlyBirdSeats, rateLimited, sha256Hex, updateRegistration,
} from '../../../src/masterclass/store.js';
import { sendMail } from '../../../src/masterclass/email.js';
import { ACADEMY, ACADEMY_REGISTRATION_OPEN, findOffer, isOpen, quoteRate } from '../../../src/academy/config.js';
import { academyAcknowledgment, academyAdminNotification } from '../../../src/academy/email.js';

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
  for (const [k, v] of form.entries()) out[k] = k in out ? [].concat(out[k], v) : v;
  return out;
}

function successPayload(r, offer, extra = {}) {
  return {
    ok: true,
    reference: r.registration_id,
    session: offer.id,
    session_title: offer.title,
    session_date: offer.dateLabel,
    registration_status: r.registration_status,
    attendee_count: r.attendee_count,
    applied_rate: r.applied_rate,
    quoted_total: r.quoted_total,
    quoted_total_incl_tax: withTax(r.quoted_total),
    tax_label: PRICING.taxLabel,
    currency: r.currency,
    early_bird_provisional: r.discount_reason === 'early_bird_provisional',
    early_bird_deadline: offer.earlyBirdDeadlineLabel,
    payment_deadline: offer.deadlineLabel,
    ...extra,
  };
}

async function sendRegistrationEmails(env, db, rec) {
  const [ackStatus, adminStatus] = await Promise.all([
    sendMail(env, { to: rec.email, ...academyAcknowledgment(rec) }),
    sendMail(env, { to: env.ADMIN_NOTIFY_TO || ACADEMY.contactEmail, ...academyAdminNotification(rec), replyTo: rec.email }),
  ]);
  await updateRegistration(db, rec.registration_id,
    { ack_email_status: ackStatus, admin_email_status: adminStatus },
    'system', 'emails_dispatched', { ack: ackStatus, admin: adminStatus });
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!ACADEMY_REGISTRATION_OPEN) {
    return json({ ok: false, closed: true, error: 'Online registration is not open. Please email info@axioma-corp.com.' }, 410);
  }
  const db = env.MASTERCLASS_DB;
  if (!db) return json({ ok: false, error: 'Registration is temporarily unavailable. Please email info@axioma-corp.com.' }, 503);

  const origin = request.headers.get('origin');
  if (!origin || new URL(origin).host !== new URL(request.url).host) {
    return json({ ok: false, error: 'Invalid request origin.' }, 403);
  }

  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const ipKey = await sha256Hex(`${env.RATE_LIMIT_SALT || 'ACAD27'}:${ip}`);
  if (await rateLimited(db, `acad:${ipKey}`, RATE)) {
    return json({ ok: false, error: 'Too many attempts. Please wait a few minutes and try again.' }, 429);
  }

  let body;
  try { body = await readBody(request); } catch {
    return json({ ok: false, error: 'Could not read the form. Please try again.' }, 400);
  }

  // Honeypot: bots fill hidden fields. Pretend success, store nothing.
  if (body.website) return json({ ok: true, reference: 'AX27-RECEIVED', registration_status: 'payment_pending' });
  const startedAt = Number(body.form_started_at);
  if (!Number.isFinite(startedAt) || Date.now() - startedAt < MIN_FILL_MS) {
    return json({ ok: false, error: 'Please take a moment to review the form, then submit again.' }, 400);
  }

  const offer = findOffer(typeof body.session === 'string' ? body.session : '');
  const now = new Date();
  const v = validateRegistration(body);
  const errors = v.ok ? {} : { ...v.errors };
  if (!offer) errors.session = 'Please choose a course from the list.';
  else if (!isOpen(offer, now)) {
    errors.session = `Online registration for this course closed on ${offer.deadlineLabel}. Please email info@axioma-corp.com.`;
  }
  if (Object.keys(errors).length) return json({ ok: false, errors }, 422);
  const d = v.data;

  // A key reused for another course (browser back, new choice) must not collide.
  const rawKey = typeof body.idempotency_key === 'string' ? body.idempotency_key.slice(0, 64) : '';
  const idempotencyKey = rawKey ? `${offer.id}:${rawKey}` : '';
  const replay = await findByIdempotencyKey(db, idempotencyKey);
  if (replay) return json(successPayload(replay, offer, { replay: true }));

  const existing = await findActiveByEmail(db, d.email_norm, offer.code);
  if (existing) {
    // Do not reveal the existing reference to whoever typed the address;
    // re-send the acknowledgment to the address owner instead.
    waitUntil(sendMail(env, { to: existing.email, ...academyAcknowledgment(existing) }));
    return json({
      ok: true, duplicate: true, session: offer.id,
      message: 'A registration for this course and email address already exists. We have re-sent the acknowledgment, with its reference, to that address. To change participants or details, email info@axioma-corp.com.',
    });
  }

  const { rate, reason } = quoteRate(offer, { now, paidEarlyBirdCount: await paidEarlyBirdSeats(db, offer.code) });
  const ts = nowIso();
  const rec = {
    registration_id: newReference(ACADEMY.referencePrefix),
    created_at: ts,
    event_code: offer.code,
    ...d,
    topic_interest: '',
    shufti_opt_in: 0,
    applied_rate: rate,
    currency: 'AWG',
    quoted_total: rate * d.attendee_count,
    discount_reason: reason,
    payment_status: 'pending',
    registration_status: 'payment_pending',
    terms_accepted: 1,
    consent_timestamp: ts,
    privacy_notice_version: ACADEMY.privacyNoticeVersion,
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
      if (again) return json(successPayload(again, offer, { replay: true }));
    }
    return json({ ok: false, error: 'We could not save your registration. Please try again or email info@axioma-corp.com.' }, 500);
  }

  waitUntil(sendRegistrationEmails(env, db, rec).catch(() => {}));
  return json(successPayload(rec, offer), 201);
}
