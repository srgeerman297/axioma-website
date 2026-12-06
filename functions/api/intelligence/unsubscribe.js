// POST /api/intelligence/unsubscribe — {u} from the unsubscribe page, or the one-click form post
// mail providers send for a List-Unsubscribe-Post header (RFC 8058), with ?u= in the URL.
// No origin check: the random token is the only key, and all it can do is unsubscribe.
import { findByUnsubscribeToken, setStatus } from '../../../src/intelligence/store.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
});

export async function onRequestPost({ request, env }) {
  const db = env.MASTERCLASS_DB;
  if (!db) return json({ ok: false, error: 'Not available right now. Please email info@axioma-corp.com.' }, 503);

  let token = new URL(request.url).searchParams.get('u') || '';
  if (!token && (request.headers.get('content-type') || '').includes('application/json')) {
    const body = await request.json().catch(() => ({}));
    token = typeof body?.u === 'string' ? body.u : '';
  }
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) {
    return json({ ok: false, error: 'This unsubscribe link is not valid. Please email info@axioma-corp.com.' }, 400);
  }
  const s = await findByUnsubscribeToken(db, token);
  if (!s) return json({ ok: false, error: 'This unsubscribe link is not valid. Please email info@axioma-corp.com.' }, 404);
  if (s.status !== 'unsubscribed') await setStatus(db, s, 'unsubscribed', 'intelligence_unsubscribed');
  return json({ ok: true, state: 'unsubscribed' });
}

export const onRequest = () => json({ ok: false, error: 'Method not allowed.' }, 405);
