// POST /api/intelligence/subscribe — sign up for AXIOMA Intelligence.
// Website visitors get a confirmation email (double opt-in); nobody is on the list until they
// confirm. A valid personal invitation link for the same address subscribes at once, because
// the link could only have reached that mailbox.
// Order: same-origin -> rate limit -> anti-bot -> validate -> store -> email.
import { sendMail } from '../../../src/masterclass/email.js';
import { rateLimited, sha256Hex } from '../../../src/masterclass/store.js';
import {
  INTELLIGENCE, confirmEmail, confirmUrl, readInviteToken, unsubscribeUrl, validateSignup, welcomeEmail,
} from '../../../src/intelligence/core.js';
import { findByEmail, markConfirmSent, purgeExpired, upsertSignup } from '../../../src/intelligence/store.js';

const RATE = { limit: 6, windowSec: 600 };
const MIN_FILL_MS = 2500;

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
});

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get('origin');
  if (!origin || new URL(origin).host !== new URL(request.url).host) {
    return json({ ok: false, error: 'Invalid request origin.' }, 403);
  }
  const db = env.MASTERCLASS_DB;
  if (!db) return json({ ok: false, error: 'Sign-up is not available right now. Please email info@axioma-corp.com.' }, 503);

  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const ipKey = await sha256Hex(`${env.RATE_LIMIT_SALT || 'intelligence'}:${ip}`);
  if (await rateLimited(db, `intel:${ipKey}`, RATE)) {
    return json({ ok: false, error: 'Too many attempts. Please wait a few minutes.' }, 429);
  }

  let body;
  try { body = await request.json(); } catch {
    return json({ ok: false, error: 'Could not read the form. Please try again.' }, 400);
  }

  // Honeypot or too-fast submission: answer as usual, store and send nothing.
  const startedAt = Number(body?.started_at);
  if (body?.website || !Number.isFinite(startedAt) || Date.now() - startedAt < MIN_FILL_MS) {
    return json({ ok: true, state: 'check_email' });
  }

  if (Math.random() < 0.05) await purgeExpired(db).catch((e) => console.error('[intelligence] purge:', e.message));

  const v = validateSignup(body);
  if (!v.ok) return json({ ok: false, error: v.error }, 422);
  const d = v.data;
  const site = new URL(request.url).origin;

  const invite = d.invite ? await readInviteToken(env.NEWSLETTER_SECRET, d.invite) : null;
  const byInvite = Boolean(invite && invite.email.toLowerCase() === d.email_norm);

  const existing = await findByEmail(db, d.email_norm);
  if (existing?.status === 'subscribed') {
    // Tell only the invite holder; a stranger typing the address learns nothing.
    return json({ ok: true, state: byInvite ? 'already' : 'check_email' });
  }
  if (!byInvite && existing?.status === 'pending' && existing.confirm_sent_at
      && Date.now() - Date.parse(existing.confirm_sent_at) < INTELLIGENCE.resendAfterSec * 1000) {
    return json({ ok: true, state: 'check_email' });
  }

  const { subscriber, confirmToken } = await upsertSignup(db, d, { source: byInvite ? 'invitation' : 'website', active: byInvite });

  if (byInvite) {
    const status = await sendMail(env, { to: subscriber.email, ...welcomeEmail(subscriber, unsubscribeUrl(site, subscriber.unsubscribe_token)) });
    if (status !== 'sent') console.error('[intelligence] welcome email:', status);
    return json({ ok: true, state: 'subscribed' });
  }

  const status = await sendMail(env, { to: subscriber.email, ...confirmEmail(subscriber, confirmUrl(site, confirmToken)) });
  if (status !== 'sent') {
    console.error('[intelligence] confirmation email:', status);
    return json({ ok: false, error: 'We could not send the confirmation email. Please try again later or email info@axioma-corp.com.' }, 502);
  }
  await markConfirmSent(db, subscriber.subscriber_id);
  return json({ ok: true, state: 'check_email' });
}

export const onRequest = () => json({ ok: false, error: 'Method not allowed.' }, 405);
