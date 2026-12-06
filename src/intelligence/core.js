// AXIOMA Intelligence (monthly briefing): settings, validation, tokens and emails.
// Pure functions apart from Web Crypto, so they run in Cloudflare and in Node tests.
import { esc } from '../masterclass/email.js';

export const INTELLIGENCE = Object.freeze({
  name: 'AXIOMA Intelligence',
  cadence: 'the second Monday of each month',
  firstEdition: '11 January 2027',
  privacyNoticeVersion: 'privacy-statement-2026-12',
  consentText: 'I would like to receive AXIOMA Intelligence, a free monthly email briefing from AXIOMA. '
    + 'I have read the privacy statement and can unsubscribe at any time.',
  confirmDays: 7,            // a confirmation link stays valid this long
  resendAfterSec: 120,       // no second confirmation email to the same address within this time
  inviteDays: 120,           // personal invitation links stay valid this long
});

const LIMITS = Object.freeze({ name: 80, organisation: 160, job: 120, email: 200 });
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Names: letters (any language), spaces, hyphens and apostrophes only. No digits, dots, slashes,
// colons or @, so the field cannot carry a link or a message.
const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M} '’-]*$/u;
const clean = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Returns { ok: true, data } or { ok: false, error } with a short message for the visitor. */
export function validateSignup(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Could not read the form.' };
  const data = {
    first_name: clean(body.first_name, LIMITS.name),
    last_name: clean(body.last_name, LIMITS.name),
    organisation: clean(body.organisation, LIMITS.organisation),
    job_title: clean(body.job_title, LIMITS.job),
    email: clean(body.email, LIMITS.email),
    invite: typeof body.invite === 'string' ? body.invite.slice(0, 400) : '',
  };
  data.email_norm = data.email.toLowerCase();
  if (!data.first_name) return { ok: false, error: 'Add your first name.' };
  if (!NAME_RE.test(data.first_name) || (data.last_name && !NAME_RE.test(data.last_name))) {
    return { ok: false, error: 'Use letters only in your name.' };
  }
  if (!EMAIL_RE.test(data.email)) return { ok: false, error: 'Enter a valid email address.' };
  if (body.consent !== true && body.consent !== '1' && body.consent !== 'on') {
    return { ok: false, error: 'Tick the box to confirm you would like to receive AXIOMA Intelligence.' };
  }
  data.is_test = /^test\b/i.test(data.first_name) ? 1 : 0;
  return { ok: true, data };
}

// ---- tokens ---------------------------------------------------------------------------------
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Random URL-safe token (128 bits). */
export const randomToken = () => b64url(crypto.getRandomValues(new Uint8Array(16)));

const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newSubscriberId = () => `AXI-${[...crypto.getRandomValues(new Uint8Array(8))]
  .map((b) => REF_ALPHABET[b % REF_ALPHABET.length]).join('')}`;

async function inviteKey(secret) {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${secret}:axioma-intelligence-invite`));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/**
 * Personal invitation token: the invitee's email and first name, encrypted and signed (AES-GCM)
 * with NEWSLETTER_SECRET, so the link reveals nothing and cannot be forged or edited.
 */
export async function makeInviteToken(secret, { email, first_name: firstName = '' }, now = Date.now()) {
  const payload = JSON.stringify({ e: email.trim(), f: firstName.trim(), x: now + INTELLIGENCE.inviteDays * 864e5 });
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await inviteKey(secret), new TextEncoder().encode(payload)));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv); out.set(ct, iv.length);
  return b64url(out);
}

/** Returns { email, first_name } for a valid, unexpired invitation token, otherwise null. */
export async function readInviteToken(secret, token, now = Date.now()) {
  if (!secret || typeof token !== 'string' || !/^[A-Za-z0-9_-]{40,400}$/.test(token)) return null;
  try {
    const bytes = unb64url(token);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, await inviteKey(secret), bytes.slice(12));
    const p = JSON.parse(new TextDecoder().decode(plain));
    if (!p.e || !(p.x > now)) return null;
    return { email: p.e, first_name: p.f || '' };
  } catch {
    return null;
  }
}

// ---- emails ---------------------------------------------------------------------------------
const wrap = (inner) => `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1C2F45;max-width:560px">
${inner}
<p style="margin:28px 0 0;font-size:13px;color:#5E646E">AXIOMA<br><a href="https://www.axioma-corp.com/" style="color:#1E4FD8">www.axioma-corp.com</a><br><a href="mailto:info@axioma-corp.com" style="color:#1E4FD8">info@axioma-corp.com</a></p></div>`;
const button = (href, label) => `<p style="margin:24px 0"><a href="${esc(href)}" style="display:inline-block;background:#1E4FD8;color:#FFFFFF;text-decoration:none;font-weight:bold;padding:13px 22px">${esc(label)}</a></p>`;

/** Double opt-in email: the subscription only starts after the link is opened and confirmed.
 *  It goes to an address nobody has verified yet, so it carries nothing the visitor typed. */
export function confirmEmail(confirmUrl) {
  const subject = 'Please confirm your subscription to AXIOMA Intelligence';
  const text = `Hello,

Thank you for signing up for AXIOMA Intelligence, our free monthly briefing on regulatory and financial-crime developments in Aruba, Curaçao, Sint Maarten, Bonaire and Suriname.

Please confirm your subscription by opening this link within ${INTELLIGENCE.confirmDays} days:
${confirmUrl}

If you did not sign up, you can ignore this email. You will not be added to the list.

AXIOMA
www.axioma-corp.com
info@axioma-corp.com`;
  const html = wrap(`<p>Hello,</p>
<p>Thank you for signing up for <strong>AXIOMA Intelligence</strong>, our free monthly briefing on regulatory and financial-crime developments in Aruba, Curaçao, Sint Maarten, Bonaire and Suriname.</p>
<p>Please confirm your subscription within ${INTELLIGENCE.confirmDays} days:</p>
${button(confirmUrl, 'Confirm my subscription')}
<p style="font-size:13px;color:#5E646E">If you did not sign up, you can ignore this email. You will not be added to the list.</p>`);
  return { subject, text, html };
}

/** Sent once the subscription is active. */
export function welcomeEmail(s, unsubscribeUrl) {
  const subject = 'You are subscribed to AXIOMA Intelligence';
  const text = `Dear ${s.first_name},

You are now subscribed to AXIOMA Intelligence. It arrives on ${INTELLIGENCE.cadence}, and the first edition is planned for ${INTELLIGENCE.firstEdition}.

We use your name and email address only to send you the briefing. You can unsubscribe at any time:
${unsubscribeUrl}

AXIOMA
www.axioma-corp.com
info@axioma-corp.com`;
  const html = wrap(`<p>Dear ${esc(s.first_name)},</p>
<p>You are now subscribed to <strong>AXIOMA Intelligence</strong>. It arrives on ${INTELLIGENCE.cadence}, and the first edition is planned for ${INTELLIGENCE.firstEdition}.</p>
<p>We use your name and email address only to send you the briefing.</p>
<p style="font-size:13px;color:#5E646E">Changed your mind? <a href="${esc(unsubscribeUrl)}" style="color:#1E4FD8">Unsubscribe</a> at any time.</p>`);
  return { subject, text, html };
}

export const confirmUrl = (origin, token) => `${origin}/intelligence/confirm/?t=${encodeURIComponent(token)}`;
export const unsubscribeUrl = (origin, token) => `${origin}/intelligence/unsubscribe/?u=${encodeURIComponent(token)}`;
export const inviteUrl = (origin, token) => `${origin}/intelligence/?i=${encodeURIComponent(token)}`;
