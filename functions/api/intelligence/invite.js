// GET /api/intelligence/invite?t= — reads a personal invitation link so the sign-up page can greet
// the invitee and fill in their address. Says nothing about whether they are already subscribed.
import { readInviteToken } from '../../../src/intelligence/core.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
});

export async function onRequestGet({ request, env }) {
  const invite = await readInviteToken(env.NEWSLETTER_SECRET, new URL(request.url).searchParams.get('t') || '');
  if (!invite) return json({ ok: false }, 404);
  return json({ ok: true, email: invite.email, first_name: invite.first_name });
}

export const onRequest = () => json({ ok: false, error: 'Method not allowed.' }, 405);
