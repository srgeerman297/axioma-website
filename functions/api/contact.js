// POST /api/contact — contact page enquiry. Emails info@axioma-corp.com through the website's
// Microsoft Graph mailer (reply-to = the enquirer). Nothing is stored except the hashed-IP
// rate-limit counter. Order: same-origin -> rate limit -> anti-bot -> validate -> send.
import { sendMail } from '../../src/masterclass/email.js';
import { rateLimited, sha256Hex } from '../../src/masterclass/store.js';
import { enquiryEmail, validateEnquiry } from '../../src/contact/enquiry.js';

const RATE = { limit: 5, windowSec: 600 };
const MIN_FILL_MS = 3000;
const FALLBACK = 'Could not send. Please email info@axioma-corp.com directly.';

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
});

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get('origin');
  if (!origin || new URL(origin).host !== new URL(request.url).host) {
    return json({ ok: false, error: 'Invalid request origin.' }, 403);
  }

  if (env.MASTERCLASS_DB) {
    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    const ipKey = await sha256Hex(`${env.RATE_LIMIT_SALT || 'contact'}:${ip}`);
    if (await rateLimited(env.MASTERCLASS_DB, `contact:${ipKey}`, RATE)) {
      return json({ ok: false, error: 'Too many messages. Please wait a few minutes or email info@axioma-corp.com.' }, 429);
    }
  }

  let body;
  try { body = await request.json(); } catch {
    return json({ ok: false, error: 'Could not read the form. Please try again.' }, 400);
  }

  // Honeypot and too-fast submissions: pretend success, send nothing.
  const startedAt = Number(body?.started_at);
  if (body?.company_url || !Number.isFinite(startedAt) || Date.now() - startedAt < MIN_FILL_MS) {
    return json({ ok: true });
  }

  const v = validateEnquiry(body);
  if (!v.ok) return json({ ok: false, error: v.error }, 422);

  const status = await sendMail(env, {
    to: env.ADMIN_NOTIFY_TO || 'info@axioma-corp.com',
    ...enquiryEmail(v.data),
    replyTo: v.data.email,
  });
  if (status !== 'sent') {
    console.error('[contact] send failed:', status);
    return json({ ok: false, error: FALLBACK }, 502);
  }
  return json({ ok: true });
}

export const onRequest = () => json({ ok: false, error: 'Method not allowed.' }, 405);
