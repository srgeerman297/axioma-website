// D1 data access for masterclass registrations.
import { EVENT, PRICING } from './config.js';

const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
const ACTIVE = "('submitted','payment_pending','paid_confirmed','waitlisted')";

export const nowIso = () => new Date().toISOString();

export function newReference(prefix = 'AIC26') {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  const tail = [...bytes].map((b) => REF_ALPHABET[b % REF_ALPHABET.length]).join('');
  return `${prefix}-${tail}`;
}

export async function sha256Hex(input) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Fixed-window limiter. Returns true when the caller is over the limit. */
export async function rateLimited(db, key, { limit, windowSec }) {
  const nowSec = Math.floor(Date.now() / 1000);
  const windowStart = nowSec - (nowSec % windowSec);
  const bucket = `${key}:${windowStart}`;
  const row = await db.prepare(
    `INSERT INTO rate_limits (bucket, count, expires_at) VALUES (?1, 1, ?2)
     ON CONFLICT(bucket) DO UPDATE SET count = count + 1 RETURNING count`,
  ).bind(bucket, windowStart + windowSec).first();
  if (Math.random() < 0.05) {
    await db.prepare('DELETE FROM rate_limits WHERE expires_at < ?1').bind(nowSec).run();
  }
  return (row?.count ?? 0) > limit;
}

export function audit(db, registrationId, actor, action, detail) {
  return db.prepare(
    'INSERT INTO audit_log (registration_id, at, actor, action, detail) VALUES (?1, ?2, ?3, ?4, ?5)',
  ).bind(registrationId, nowIso(), actor, action, detail ? JSON.stringify(detail) : null);
}

export async function findByIdempotencyKey(db, key) {
  if (!key) return null;
  return db.prepare('SELECT * FROM registrations WHERE idempotency_key = ?1').bind(key).first();
}

export async function findActiveByEmail(db, emailNorm, eventCode = EVENT.code) {
  return db.prepare(
    `SELECT * FROM registrations WHERE event_code = ?1 AND email_norm = ?2
     AND registration_status IN ${ACTIVE} ORDER BY created_at LIMIT 1`,
  ).bind(eventCode, emailNorm).first();
}

export async function getRegistration(db, id) {
  return db.prepare('SELECT * FROM registrations WHERE registration_id = ?1').bind(id).first();
}

/** Seats already holding a paid early-bird rate (excludes test records). */
export async function paidEarlyBirdSeats(db, eventCode = EVENT.code) {
  const row = await db.prepare(
    `SELECT COALESCE(SUM(attendee_count),0) AS n FROM registrations
     WHERE event_code = ?1 AND registration_status = 'paid_confirmed'
     AND discount_reason = 'early_bird' AND is_test = 0`,
  ).bind(eventCode).first();
  return row?.n ?? 0;
}

export async function paidSeats(db, eventCode = EVENT.code) {
  const row = await db.prepare(
    `SELECT COALESCE(SUM(attendee_count),0) AS n FROM registrations
     WHERE event_code = ?1 AND registration_status = 'paid_confirmed' AND is_test = 0`,
  ).bind(eventCode).first();
  return row?.n ?? 0;
}

export async function insertRegistration(db, rec) {
  const cols = Object.keys(rec);
  const sql = `INSERT INTO registrations (${cols.join(',')}) VALUES (${cols.map((_, i) => `?${i + 1}`).join(',')})`;
  await db.batch([
    db.prepare(sql).bind(...cols.map((c) => rec[c] ?? null)),
    audit(db, rec.registration_id, 'public', 'registration_submitted', {
      rate: rec.applied_rate, count: rec.attendee_count, status: rec.registration_status,
    }),
  ]);
}

/** Updates the given columns and records an audit entry atomically. */
export async function updateRegistration(db, id, fields, actor, action, detail) {
  const next = { ...fields, last_updated: nowIso() };
  const cols = Object.keys(next);
  const sql = `UPDATE registrations SET ${cols.map((c, i) => `${c} = ?${i + 1}`).join(', ')}
               WHERE registration_id = ?${cols.length + 1}`;
  await db.batch([
    db.prepare(sql).bind(...cols.map((c) => next[c] ?? null), id),
    audit(db, id, actor, action, detail),
  ]);
  return getRegistration(db, id);
}

export async function listRegistrations(db, {
  q = '', status = '', includeTest = false, limit = 500, eventCode = EVENT.code,
}) {
  const where = ['event_code = ?1'];
  const binds = [eventCode];
  if (status) { binds.push(status); where.push(`registration_status = ?${binds.length}`); }
  if (!includeTest) where.push('is_test = 0');
  if (q) {
    binds.push(`%${q.toLowerCase()}%`);
    const p = `?${binds.length}`;
    where.push(`(lower(registration_id) LIKE ${p} OR email_norm LIKE ${p} OR lower(full_name) LIKE ${p}
                 OR lower(COALESCE(organization,'')) LIKE ${p} OR lower(COALESCE(invoice_reference,'')) LIKE ${p})`);
  }
  binds.push(Math.min(Number(limit) || 500, 2000));
  const { results } = await db.prepare(
    `SELECT * FROM registrations WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT ?${binds.length}`,
  ).bind(...binds).all();
  return results;
}

export async function summary(db, includeTest = false, {
  eventCode = EVENT.code,
  earlyBirdLimit = PRICING.earlyBirdPaidLimit,
  earlyBirdDeadline = PRICING.earlyBirdDeadlineIso,
} = {}) {
  const testClause = includeTest ? '' : 'AND is_test = 0';
  const { results } = await db.prepare(
    `SELECT registration_status AS status, COUNT(*) AS registrations,
            COALESCE(SUM(attendee_count),0) AS seats, COALESCE(SUM(quoted_total),0) AS quoted_awg
     FROM registrations WHERE event_code = ?1 ${testClause} GROUP BY registration_status`,
  ).bind(eventCode).all();
  return {
    byStatus: results,
    paidEarlyBirdSeats: await paidEarlyBirdSeats(db, eventCode),
    earlyBirdLimit,
    earlyBirdDeadline,
  };
}
