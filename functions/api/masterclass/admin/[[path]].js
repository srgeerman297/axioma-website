// /api/masterclass/admin/* — back office. Requires `Authorization: Bearer <ADMIN_TOKEN>`.
// Routes:
//   GET  events                       (AI in Compliance 2026 + every Academy 2027 session)
//   GET  summary?event=
//   GET  registrations?event=&q=&status=&include_test=1
//   GET  export.csv?event=&status=&include_test=1
// `event` is an event_code (default: the 2026 masterclass, AIC-2026-11).
//   GET  registrations/:id            (includes audit trail)
//   POST registrations/:id/payment    {payment_received_at, invoice_reference?, amount_received?}
//   POST registrations/:id/status     {status, note?}   (payment_pending|waitlisted|cancelled|refunded)
//   POST registrations/:id/invoice    {invoice_reference}
//   POST registrations/:id/note       {note}
//   POST registrations/:id/send-confirmation
//   POST registrations/:id/send-shufti-followup
//   POST registrations/:id/resend-ack
//   DELETE registrations/:id          (TEST records only)
//   GET  intelligence/summary         (AXIOMA Intelligence subscribers by status)
//   GET  intelligence/export.csv?status=subscribed&include_test=1
import { EVENT, PRICING, REG_STATUSES, settleRate, withTax } from '../../../../src/masterclass/config.js';
import {
  ACADEMY, OFFERS, findOfferByCode, isAcademyCode, settleRate as settleAcademyRate,
} from '../../../../src/academy/config.js';
import { academyAcknowledgment, academyPaidConfirmation } from '../../../../src/academy/email.js';
import {
  getRegistration, listRegistrations, nowIso, paidEarlyBirdSeats, paidSeats,
  rateLimited, sha256Hex, summary, updateRegistration,
} from '../../../../src/masterclass/store.js';
import {
  paidConfirmation, registrantAcknowledgment, sendMail, shuftiFollowUp,
} from '../../../../src/masterclass/email.js';
import { listSubscribers, subscriberSummary } from '../../../../src/intelligence/store.js';
import { unsubscribeUrl } from '../../../../src/intelligence/core.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
});
const fail = (error, status = 400) => json({ ok: false, error }, status);

const EVENTS = [
  { code: EVENT.code, label: `${EVENT.name} · 19 Nov 2026`, earlyBirdLimit: PRICING.earlyBirdPaidLimit, earlyBirdDeadline: PRICING.earlyBirdDeadlineIso },
  ...OFFERS.map((o) => ({
    code: o.code,
    label: o.kind === 'package' ? `Academy 2027 · ${o.title}` : `Academy 2027 · ${o.id} · ${o.date} · ${o.title}`,
    earlyBirdLimit: ACADEMY.earlyBirdPaidLimit,
    earlyBirdDeadline: o.earlyBirdDeadlineIso,
  })),
];
const eventFor = (code) => EVENTS.find((e) => e.code === (code || EVENT.code)) || null;

const ackFor = (r) => (isAcademyCode(r.event_code) ? academyAcknowledgment(r) : registrantAcknowledgment(r));
const confirmationFor = (r, env) => (isAcademyCode(r.event_code)
  ? academyPaidConfirmation(r, env.ACADEMY_LOCATION_LABEL)
  : paidConfirmation(r, env.VENUE_LABEL));

const ADMIN_FAIL_LIMIT = { limit: 10, windowSec: 900 };

async function failuresExceeded(db, key) {
  const nowSec = Math.floor(Date.now() / 1000);
  const bucket = `${key}:${nowSec - (nowSec % ADMIN_FAIL_LIMIT.windowSec)}`;
  const row = await db.prepare('SELECT count FROM rate_limits WHERE bucket = ?1').bind(bucket).first();
  return (row?.count ?? 0) >= ADMIN_FAIL_LIMIT.limit;
}

async function authorized(request, env) {
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!env.ADMIN_TOKEN || !token) return false;
  // Compare digests so timing does not depend on the secret's characters.
  const [a, b] = await Promise.all([sha256Hex(token), sha256Hex(env.ADMIN_TOKEN)]);
  return a === b;
}

const CSV_COLUMNS = [
  'registration_id', 'event_code', 'created_at', 'registration_status', 'payment_status', 'full_name', 'email', 'phone',
  'organization', 'job_title', 'participant_category', 'attendee_count', 'participant_names',
  'topic_interest', 'billing_required', 'billing_name', 'invoice_email', 'billing_address', 'tax_id',
  'access_request', 'applied_rate', 'currency', 'quoted_total', 'discount_reason', 'invoice_reference',
  'payment_received_at', 'amount_received', 'shufti_opt_in', 'marketing_opt_in', 'consent_timestamp',
  'privacy_notice_version', 'source_campaign', 'ack_email_status', 'confirmation_sent_at', 'is_test',
  'notes', 'last_updated',
];

const INTEL_COLUMNS = [
  'subscriber_id', 'status', 'first_name', 'last_name', 'email', 'organisation', 'job_title', 'source',
  'consent_at', 'confirmed_at', 'unsubscribed_at', 'privacy_notice_version', 'consent_text', 'unsubscribe_url', 'is_test',
];

function csvCell(v) {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // neutralise spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function recordPayment(db, r, body) {
  if (!['payment_pending', 'submitted', 'waitlisted'].includes(r.registration_status)) {
    return fail(`Cannot record payment for a registration in status "${r.registration_status}".`, 409);
  }
  const paidAt = body.payment_received_at || nowIso();
  if (Number.isNaN(Date.parse(paidAt))) return fail('payment_received_at must be an ISO date/time.');
  const settleArgs = {
    paymentReceivedAt: paidAt,
    attendeeCount: r.attendee_count,
    paidEarlyBirdSeats: r.is_test ? 0 : await paidEarlyBirdSeats(db, r.event_code),
  };
  const offer = isAcademyCode(r.event_code) ? findOfferByCode(r.event_code) : null;
  if (isAcademyCode(r.event_code) && !offer) return fail(`Unknown course ${r.event_code}.`, 409);
  const { rate, reason } = offer ? settleAcademyRate(offer, settleArgs) : settleRate(settleArgs);
  const due = rate * r.attendee_count;          // net, excl. turnover taxes
  const dueInclTax = withTax(due);
  const amount = body.amount_received == null || body.amount_received === '' ? null : Number(body.amount_received);
  const updated = await updateRegistration(db, r.registration_id, {
    payment_status: 'paid',
    registration_status: 'paid_confirmed',
    payment_received_at: new Date(paidAt).toISOString(),
    amount_received: amount,
    invoice_reference: body.invoice_reference || r.invoice_reference,
    applied_rate: rate,
    quoted_total: due,
    discount_reason: reason,
  }, 'admin', 'payment_recorded', { paidAt, rate, due, amount, invoice: body.invoice_reference });
  const warnings = [];
  if (rate !== r.applied_rate) warnings.push(`Rate changed from AWG ${r.applied_rate} to AWG ${rate} per participant (early-bird conditions not met).`);
  if (amount != null && amount < dueInclTax) warnings.push(`Amount received AWG ${amount} is below amount due AWG ${dueInclTax} (incl. 7% taxes). Balance AWG ${(dueInclTax - amount).toFixed(2)}.`);
  return json({ ok: true, registration: updated, amount_due: due, amount_due_incl_tax: dueInclTax, warnings });
}

async function routeRegistration(ctx, id, action) {
  const { request, env } = ctx;
  const db = env.MASTERCLASS_DB;
  const r = await getRegistration(db, id);
  if (!r) return fail('Registration not found.', 404);
  const method = request.method;
  const body = method === 'POST' ? await request.json().catch(() => ({})) : {};

  if (method === 'GET' && !action) {
    const { results } = await db.prepare('SELECT at, actor, action, detail FROM audit_log WHERE registration_id = ?1 ORDER BY id')
      .bind(id).all();
    return json({ ok: true, registration: r, audit: results });
  }
  if (method === 'DELETE' && !action) {
    if (!r.is_test) return fail('Only TEST records can be deleted. Cancel real registrations instead.', 403);
    await db.batch([
      db.prepare('DELETE FROM registrations WHERE registration_id = ?1').bind(id),
      db.prepare('DELETE FROM audit_log WHERE registration_id = ?1').bind(id),
    ]);
    return json({ ok: true, deleted: id });
  }
  if (method !== 'POST') return fail('Method not allowed.', 405);

  switch (action) {
    case 'payment':
      return recordPayment(db, r, body);
    case 'status': {
      const allowed = ['payment_pending', 'waitlisted', 'cancelled', 'refunded'];
      if (!allowed.includes(body.status) || !REG_STATUSES.includes(body.status)) {
        return fail(`status must be one of ${allowed.join(', ')}. Use /payment to confirm a paid seat.`);
      }
      const fields = { registration_status: body.status };
      if (body.status === 'refunded') fields.payment_status = 'refunded';
      if (body.status === 'payment_pending' && r.payment_status === 'paid') {
        return fail('This registration is paid. Record a refund instead of reverting to pending.', 409);
      }
      if (body.note) fields.notes = [r.notes, `[${nowIso()}] ${body.note}`].filter(Boolean).join('\n');
      return json({ ok: true, registration: await updateRegistration(db, id, fields, 'admin', `status_${body.status}`, { note: body.note }) });
    }
    case 'invoice':
      if (!body.invoice_reference) return fail('invoice_reference is required.');
      return json({ ok: true, registration: await updateRegistration(db, id, { invoice_reference: String(body.invoice_reference).slice(0, 60) }, 'admin', 'invoice_reference_set', { ref: body.invoice_reference }) });
    case 'note':
      if (!body.note) return fail('note is required.');
      return json({ ok: true, registration: await updateRegistration(db, id, { notes: [r.notes, `[${nowIso()}] ${String(body.note).slice(0, 1000)}`].filter(Boolean).join('\n') }, 'admin', 'note_added') });
    case 'send-confirmation': {
      if (r.registration_status !== 'paid_confirmed') return fail('Confirmation can only be sent after payment is recorded.', 409);
      const status = await sendMail(env, { to: r.email, ...confirmationFor(r, env) });
      const fields = status === 'sent' ? { confirmation_sent_at: nowIso() } : {};
      return json({ ok: status === 'sent', email_status: status, registration: await updateRegistration(db, id, fields, 'admin', 'confirmation_email', { status }) });
    }
    case 'send-shufti-followup': {
      if (!r.shufti_opt_in) return fail('This registrant did not request a consultation. Do not send.', 409);
      const status = await sendMail(env, { to: r.email, ...shuftiFollowUp(r) });
      const fields = status === 'sent' ? { shufti_followup_sent_at: nowIso() } : {};
      return json({ ok: status === 'sent', email_status: status, registration: await updateRegistration(db, id, fields, 'admin', 'shufti_followup_email', { status }) });
    }
    case 'resend-ack': {
      const status = await sendMail(env, { to: r.email, ...ackFor(r) });
      return json({ ok: status === 'sent', email_status: status, registration: await updateRegistration(db, id, { ack_email_status: status }, 'admin', 'ack_resent', { status }) });
    }
    default:
      return fail('Unknown action.', 404);
  }
}

export async function onRequest(ctx) {
  const { request, env, params } = ctx;
  const db = env.MASTERCLASS_DB;
  if (!db) return fail('Database not bound.', 503);

  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const failKey = `adminfail:${await sha256Hex(`admin:${ip}`)}`;
  if (await failuresExceeded(db, failKey)) return fail('Too many failed attempts. Try again later.', 429);
  if (!(await authorized(request, env))) {
    await rateLimited(db, failKey, ADMIN_FAIL_LIMIT);
    return fail('Unauthorized.', 401);
  }

  const path = Array.isArray(params.path) ? params.path : [params.path].filter(Boolean);
  const url = new URL(request.url);
  const includeTest = url.searchParams.get('include_test') === '1';
  const ev = eventFor(url.searchParams.get('event'));
  if (!ev) return fail('Unknown event.', 404);
  const eventCode = ev.code;

  if (request.method === 'GET' && path[0] === 'events') {
    return json({ ok: true, events: EVENTS.map(({ code, label }) => ({ code, label })) });
  }
  if (request.method === 'GET' && path[0] === 'summary') {
    const s = await summary(db, includeTest, { eventCode, earlyBirdLimit: ev.earlyBirdLimit, earlyBirdDeadline: ev.earlyBirdDeadline });
    const capacity = eventCode === EVENT.code ? (env.CAPACITY || 'TBC') : 'not set';
    return json({ ok: true, event: ev.code, ...s, paidSeats: await paidSeats(db, eventCode), capacity });
  }
  if (request.method === 'GET' && path[0] === 'registrations' && path.length === 1) {
    const rows = await listRegistrations(db, {
      q: url.searchParams.get('q') || '', status: url.searchParams.get('status') || '', includeTest, eventCode,
    });
    return json({ ok: true, count: rows.length, registrations: rows });
  }
  if (request.method === 'GET' && path[0] === 'export.csv') {
    const rows = await listRegistrations(db, { status: url.searchParams.get('status') || '', includeTest, limit: 2000, eventCode });
    const csv = [CSV_COLUMNS.join(','), ...rows.map((r) => CSV_COLUMNS.map((c) => csvCell(r[c])).join(','))].join('\r\n');
    return new Response(`﻿${csv}`, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="${eventCode.toLowerCase()}-registrations-${new Date().toISOString().slice(0, 10)}.csv"`,
        'cache-control': 'no-store', 'x-robots-tag': 'noindex',
      },
    });
  }
  if (request.method === 'GET' && path[0] === 'intelligence' && path[1] === 'summary') {
    return json({ ok: true, ...(await subscriberSummary(db, includeTest)) });
  }
  if (request.method === 'GET' && path[0] === 'intelligence' && path[1] === 'export.csv') {
    const status = url.searchParams.get('status') ?? 'subscribed';
    if (!['', 'subscribed', 'pending', 'unsubscribed'].includes(status)) return fail('Unknown status.');
    const rows = (await listSubscribers(db, { status, includeTest }))
      .map((r) => ({ ...r, unsubscribe_url: unsubscribeUrl(url.origin, r.unsubscribe_token) }));
    const csv = [INTEL_COLUMNS.join(','), ...rows.map((r) => INTEL_COLUMNS.map((c) => csvCell(r[c])).join(','))].join('\r\n');
    return new Response(`\uFEFF${csv}`, {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="axioma-intelligence-${status || 'all'}-${new Date().toISOString().slice(0, 10)}.csv"`,
        'cache-control': 'no-store', 'x-robots-tag': 'noindex',
      },
    });
  }
  if (path[0] === 'registrations' && path[1]) {
    return routeRegistration(ctx, path[1], path[2]);
  }
  return fail('Not found.', 404);
}
