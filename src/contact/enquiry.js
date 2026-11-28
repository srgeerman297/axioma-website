// Website enquiry (contact page form): validation and the notification email to info@.
// Pure functions, so they can be unit-tested without Cloudflare.

export const SERVICES = Object.freeze([
  'Risk management',
  'Compliance / AML',
  'Internal or external audit',
  'FinTech',
  'Managed Finance',
  'Risk Intelligence',
  'Biometric Intelligence',
  'Training and courses',
  'Something else',
]);

export const ISLANDS = Object.freeze(['Aruba', 'Curaçao', 'Sint Maarten', 'Bonaire', 'Suriname', 'Elsewhere']);

const LIMITS = Object.freeze({ name: 120, organization: 160, email: 200, phone: 40, message: 4000 });
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const clean = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Returns { ok: true, data } or { ok: false, error } with a short user-facing message. */
export function validateEnquiry(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Could not read the form.' };
  const data = {
    name: clean(body.name, LIMITS.name),
    organization: clean(body.organization, LIMITS.organization),
    email: clean(body.email, LIMITS.email).toLowerCase(),
    phone: clean(body.phone, LIMITS.phone),
    service: SERVICES.includes(body.service) ? body.service : '',
    island: ISLANDS.includes(body.island) ? body.island : '',
    message: typeof body.message === 'string' ? body.message.trim().slice(0, LIMITS.message) : '',
  };
  if (!data.name || !data.message) return { ok: false, error: 'Add your name and a message.' };
  if (!EMAIL_RE.test(data.email)) return { ok: false, error: 'Enter a valid email address.' };
  return { ok: true, data };
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Email to info@ for a validated enquiry. */
export function enquiryEmail(d) {
  const rows = [
    ['Name', d.name], ['Organization', d.organization || '-'], ['Email', d.email],
    ['Phone', d.phone || '-'], ['Service', d.service || '-'], ['Island', d.island || '-'],
  ];
  const subject = `Website enquiry: ${d.service || 'general'} (${d.organization || d.name})`.slice(0, 180);
  const text = `${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nMessage:\n${d.message}\n\nReply to this email to answer ${d.name} directly.`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1C2F45">
<p style="margin:0 0 12px">New enquiry from the contact page on axioma-corp.com.</p>
<table style="border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="padding:4px 14px 4px 0;color:#5E646E">${esc(k)}</td><td style="padding:4px 0"><strong>${esc(v)}</strong></td></tr>`).join('')}</table>
<p style="margin:16px 0 6px;color:#5E646E">Message</p>
<div style="white-space:pre-wrap;border-left:3px solid #4D8BFF;padding:6px 12px">${esc(d.message)}</div>
<p style="margin:16px 0 0;color:#5E646E">Reply to this email to answer ${esc(d.name)} directly.</p></div>`;
  return { subject, text, html };
}
