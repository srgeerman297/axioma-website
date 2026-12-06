// D1 access for AXIOMA Intelligence subscribers. Every change is written to audit_log
// (registration_id = subscriber_id) so the consent history can be shown on request.
import { audit, nowIso, sha256Hex } from '../masterclass/store.js';
import { INTELLIGENCE, newSubscriberId, randomToken } from './core.js';

export const findByEmail = (db, emailNorm) => db.prepare(
  'SELECT * FROM intelligence_subscribers WHERE email_norm = ?1',
).bind(emailNorm).first();

export async function findByConfirmToken(db, token) {
  return db.prepare('SELECT * FROM intelligence_subscribers WHERE confirm_token_hash = ?1')
    .bind(await sha256Hex(`intel-confirm:${token}`)).first();
}

export const findByUnsubscribeToken = (db, token) => db.prepare(
  'SELECT * FROM intelligence_subscribers WHERE unsubscribe_token = ?1',
).bind(token).first();

/**
 * Record a sign-up. `active` = true for an accepted invitation (the link proves the address),
 * otherwise the row is pending until the emailed link is confirmed.
 * Returns { subscriber, confirmToken } (confirmToken only for pending rows).
 */
export async function upsertSignup(db, d, { source, active }) {
  const now = nowIso();
  const existing = await findByEmail(db, d.email_norm);
  const id = existing?.subscriber_id || newSubscriberId();
  const confirmToken = active ? null : randomToken();
  const fields = {
    email: d.email,
    first_name: d.first_name,
    last_name: d.last_name || null,
    organisation: d.organisation || null,
    job_title: d.job_title || null,
    status: active ? 'subscribed' : 'pending',
    source,
    consent_text: INTELLIGENCE.consentText,
    privacy_notice_version: INTELLIGENCE.privacyNoticeVersion,
    consent_at: now,
    confirmed_at: active ? now : null,
    confirm_token_hash: confirmToken ? await sha256Hex(`intel-confirm:${confirmToken}`) : null,
    confirm_expires_at: confirmToken ? new Date(Date.now() + INTELLIGENCE.confirmDays * 864e5).toISOString() : null,
    confirm_sent_at: null,
    unsubscribed_at: null,
    is_test: d.is_test || 0,
    last_updated: now,
  };
  const cols = Object.keys(fields);
  const action = active ? 'intelligence_subscribed_by_invitation' : 'intelligence_signup_pending';
  if (existing && !active) {
    // Unverified: someone typed this address. Change nothing about the existing record (status,
    // consent, unsubscribe date); only attach a new confirmation link. The address owner decides.
    await db.batch([
      db.prepare(`UPDATE intelligence_subscribers SET confirm_token_hash = ?2, confirm_expires_at = ?3,
        confirm_sent_at = NULL, last_updated = ?4 WHERE subscriber_id = ?1`)
        .bind(id, fields.confirm_token_hash, fields.confirm_expires_at, now),
      audit(db, id, 'public', 'intelligence_confirm_link_requested', { status: existing.status }),
    ]);
  } else if (existing) {
    await db.batch([
      db.prepare(`UPDATE intelligence_subscribers SET ${cols.map((c, i) => `${c} = ?${i + 2}`).join(', ')} WHERE subscriber_id = ?1`)
        .bind(id, ...cols.map((c) => fields[c])),
      audit(db, id, 'public', action, { source, previous_status: existing.status }),
    ]);
  } else {
    const all = { subscriber_id: id, email_norm: d.email_norm, unsubscribe_token: randomToken(), created_at: now, ...fields };
    const keys = Object.keys(all);
    await db.batch([
      db.prepare(`INSERT INTO intelligence_subscribers (${keys.join(', ')}) VALUES (${keys.map((_, i) => `?${i + 1}`).join(', ')})`)
        .bind(...keys.map((k) => all[k])),
      audit(db, id, 'public', action, { source }),
    ]);
  }
  return { subscriber: await findByEmail(db, d.email_norm), confirmToken };
}

export async function markConfirmSent(db, id) {
  await db.prepare('UPDATE intelligence_subscribers SET confirm_sent_at = ?2 WHERE subscriber_id = ?1').bind(id, nowIso()).run();
}

/** The address owner confirmed: (re)start the subscription with a fresh consent record. */
export async function confirmSubscription(db, s) {
  const now = nowIso();
  await db.batch([
    db.prepare(`UPDATE intelligence_subscribers SET status = 'subscribed', confirmed_at = ?2, consent_at = ?2,
      consent_text = ?3, privacy_notice_version = ?4, unsubscribed_at = NULL, confirm_expires_at = NULL,
      last_updated = ?2 WHERE subscriber_id = ?1`)
      .bind(s.subscriber_id, now, INTELLIGENCE.consentText, INTELLIGENCE.privacyNoticeVersion),
    audit(db, s.subscriber_id, 'public', 'intelligence_confirmed', { previous_status: s.status }),
  ]);
  return { ...s, status: 'subscribed' };
}

export async function setStatus(db, s, status, action) {
  const now = nowIso();
  // On unsubscribing keep only the address and the consent record (see the privacy statement, section 11).
  const extra = status === 'subscribed'
    ? ', confirmed_at = ?3, unsubscribed_at = NULL'
    : ', unsubscribed_at = ?3, last_name = NULL, organisation = NULL, job_title = NULL';
  await db.batch([
    db.prepare(`UPDATE intelligence_subscribers SET status = ?2, last_updated = ?3${extra} WHERE subscriber_id = ?1`)
      .bind(s.subscriber_id, status, now),
    audit(db, s.subscriber_id, 'public', action, null),
  ]);
  return { ...s, status };
}

/** Counts by status, test records excluded unless asked. */
export async function subscriberSummary(db, includeTest = false) {
  const { results } = await db.prepare(
    `SELECT status, COUNT(*) AS n FROM intelligence_subscribers ${includeTest ? '' : 'WHERE is_test = 0'} GROUP BY status`,
  ).all();
  return Object.fromEntries(results.map((r) => [r.status, r.n]));
}

export async function listSubscribers(db, { status = '', includeTest = false } = {}) {
  const where = [includeTest ? '' : 'is_test = 0', status ? 'status = ?1' : ''].filter(Boolean);
  const q = `SELECT * FROM intelligence_subscribers ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at`;
  const stmt = db.prepare(q);
  const { results } = await (status ? stmt.bind(status) : stmt).all();
  return results;
}

/** Retention (privacy statement, section 11): unconfirmed sign-ups go after 30 days,
 *  unsubscribe records after two years. Their audit rows go with them. */
export async function purgeExpired(db, now = Date.now()) {
  const pendingBefore = new Date(now - 30 * 864e5).toISOString();
  const leftBefore = new Date(now - 730 * 864e5).toISOString();
  const doomed = `SELECT subscriber_id FROM intelligence_subscribers
    WHERE (status = 'pending' AND created_at < ?1) OR (status = 'unsubscribed' AND unsubscribed_at < ?2)`;
  await db.batch([
    db.prepare(`DELETE FROM audit_log WHERE registration_id IN (${doomed})`).bind(pendingBefore, leftBefore),
    db.prepare(`DELETE FROM intelligence_subscribers WHERE subscriber_id IN (${doomed})`).bind(pendingBefore, leftBefore),
  ]);
}
