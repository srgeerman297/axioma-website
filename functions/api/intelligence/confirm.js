// POST /api/intelligence/confirm {t} — the visitor pressed "Confirm" on the page the confirmation
// email links to. (A button, not the link itself, so mail scanners that open links cannot subscribe anyone.)
import { sendMail } from '../../../src/masterclass/email.js';
import { unsubscribeUrl, welcomeEmail } from '../../../src/intelligence/core.js';
import { findByConfirmToken, setStatus } from '../../../src/intelligence/store.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
});
const EXPIRED = 'This link has expired or is not valid. Please sign up again at axioma-corp.com/intelligence.';

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get('origin');
  if (!origin || new URL(origin).host !== new URL(request.url).host) {
    return json({ ok: false, error: 'Invalid request origin.' }, 403);
  }
  const db = env.MASTERCLASS_DB;
  if (!db) return json({ ok: false, error: 'Not available right now. Please email info@axioma-corp.com.' }, 503);

  const body = await request.json().catch(() => ({}));
  const token = typeof body?.t === 'string' ? body.t : '';
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return json({ ok: false, error: EXPIRED }, 400);

  const s = await findByConfirmToken(db, token);
  if (!s) return json({ ok: false, error: EXPIRED }, 404);
  if (s.status === 'subscribed') return json({ ok: true, state: 'already' });
  if (s.status !== 'pending' || !(Date.parse(s.confirm_expires_at) > Date.now())) {
    return json({ ok: false, error: EXPIRED }, 410);
  }

  await setStatus(db, s, 'subscribed', 'intelligence_confirmed');
  const site = new URL(request.url).origin;
  const status = await sendMail(env, { to: s.email, ...welcomeEmail(s, unsubscribeUrl(site, s.unsubscribe_token)) });
  if (status !== 'sent') console.error('[intelligence] welcome email:', status);
  return json({ ok: true, state: 'subscribed', first_name: s.first_name });
}

export const onRequest = () => json({ ok: false, error: 'Method not allowed.' }, 405);
