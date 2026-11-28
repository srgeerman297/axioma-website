// Transactional email via Microsoft Graph (app-only, Mail.Send) from the
// AXIOMA Microsoft 365 tenant, so messages are DKIM/SPF aligned with the domain.
// Required secrets: GRAPH_TENANT_ID, GRAPH_CLIENT_ID, GRAPH_CLIENT_SECRET.
// Optional vars: MAIL_FROM (default info@axioma-corp.com), MAIL_FROM_NAME (default AXIOMA), ADMIN_NOTIFY_TO.
import { EVENT, PAYMENT, PRICING, awg, withTax } from './config.js';

const feeLine = (r) => `${awg(r.quoted_total)} excl. ${PRICING.taxLabel} · ${awg(withTax(r.quoted_total))} incl. taxes`;
const ebNote = `The early-bird rate is reserved for the first ${PRICING.earlyBirdPaidLimit} paid participants who register and pay by ${PRICING.earlyBirdDeadlineLabel}. If those conditions are not met when your payment arrives, the regular rate of AWG ${PRICING.regular} per participant (excl. taxes) applies.`;

// Bank-transfer instructions for a registration (amount due includes turnover taxes).
function paymentPairs(r) {
  return [
    ['Amount to transfer', `${awg(withTax(r.quoted_total))} (incl. ${PRICING.taxLabel})`],
    ['Bank', PAYMENT.bank],
    ['Account name', PAYMENT.accountName],
    ['Account number', PAYMENT.accountNumber],
    ['Payment description', `${r.registration_id} — ${r.full_name}`],
    ['KvK', PAYMENT.kvk],
    ['Tax number (Persoonsnummer)', PAYMENT.taxNumber],
  ];
}
const paymentDeadlineNote = (r) => (r.discount_reason === 'early_bird_provisional'
  ? `To keep the early-bird rate, your payment must be received by ${PRICING.earlyBirdDeadlineLabel}.`
  : 'Seats are allocated in the order payments are received, so we recommend paying promptly.');

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const yesNo = (v) => (v ? 'Yes' : 'No');
const venueCell = {
  html: `${EVENT.venueLines.map(esc).join('<br>')}<br><a href="${esc(EVENT.directionsUrl)}" style="color:#1E4FD8">Get Directions</a>`,
};
const venueText = (label = EVENT.venueLabel) => `Venue: ${label}\nGet Directions: ${EVENT.directionsUrl}`;

export function emailConfigured(env) {
  return Boolean(env.GRAPH_TENANT_ID && env.GRAPH_CLIENT_ID && env.GRAPH_CLIENT_SECRET);
}

async function graphToken(env) {
  const res = await fetch(`https://login.microsoftonline.com/${env.GRAPH_TENANT_ID}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GRAPH_CLIENT_ID,
      client_secret: env.GRAPH_CLIENT_SECRET,
      scope: 'https://graph.microsoft.com/.default',
      grant_type: 'client_credentials',
    }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const code = (body.error_codes && body.error_codes[0]) || body.error || '';
    throw new Error(`token_${res.status}${code ? `_AADSTS${code}` : ''}`);
  }
  return (await res.json()).access_token;
}

/**
 * @returns {Promise<string>} 'sent' | 'not_configured' | 'failed:<reason>'
 */
export async function sendMail(env, { to, subject, text, html, replyTo }) {
  if (!emailConfigured(env)) return 'not_configured';
  const from = env.MAIL_FROM || EVENT.contactEmail;
  try {
    const token = await graphToken(env);
    const res = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(from)}/sendMail`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        message: {
          subject,
          // info@ is an alias on a user mailbox; requires SendFromAliasEnabled in Exchange Online.
          from: { emailAddress: { address: from, name: env.MAIL_FROM_NAME || 'AXIOMA' } },
          body: { contentType: 'HTML', content: html || `<pre>${esc(text)}</pre>` },
          toRecipients: [{ emailAddress: { address: to } }],
          replyTo: [{ emailAddress: { address: replyTo || EVENT.contactEmail } }],
        },
        saveToSentItems: true,
      }),
    });
    if (res.status === 202) return 'sent';
    const body = await res.json().catch(() => ({}));
    return `failed:send_${res.status}_${body?.error?.code || 'unknown'}`.slice(0, 120);
  } catch (err) {
    return `failed:${String(err?.message || err)}`.slice(0, 120);
  }
}

// ---------- Templates ----------

export function shell(title, bodyHtml) {
  return `<!doctype html><html><body style="margin:0;background:#F3F4F6;font-family:Arial,Helvetica,sans-serif;color:#111827">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border:1px solid #E5E7EB">
<tr><td style="background:#06070A;padding:20px 28px;color:#EDEEF0;font-size:18px;letter-spacing:4px;font-weight:bold">AXIOMA</td></tr>
<tr><td style="padding:28px;font-size:15px;line-height:1.55">
<h1 style="font-size:20px;margin:0 0 16px;color:#06070A">${esc(title)}</h1>
${bodyHtml}
</td></tr>
<tr><td style="padding:18px 28px;border-top:1px solid #E5E7EB;font-size:12px;color:#4B5563;letter-spacing:1px">
AXIOMA Corporate Services · Aruba<br>RISK | COMPLIANCE | AUDIT | FINTECH<br>
<a href="mailto:${EVENT.contactEmail}" style="color:#1E4FD8">${EVENT.contactEmail}</a></td></tr>
</table></td></tr></table></body></html>`;
}

export function rows(pairs) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 16px;font-size:14px">${
    pairs.map(([k, v]) => `<tr><td style="padding:3px 16px 3px 0;color:#4B5563;white-space:nowrap;vertical-align:top">${esc(k)}</td><td style="padding:3px 0"><strong>${v?.html ?? esc(v)}</strong></td></tr>`).join('')
  }</table>`;
}

export function adminNotification(r) {
  const subject = `New AI in Compliance registration — ${r.registration_id}${r.is_test ? ' [TEST]' : ''}`;
  const pairs = [
    ['Reference', r.registration_id], ['Name', r.full_name], ['Email', r.email],
    ['Phone', r.phone || '—'], ['Organization', r.organization || '—'],
    ['Number of participants', r.attendee_count],
    ['Additional participants', r.participant_names ? r.participant_names.replace(/\n/g, '; ') : '—'],
    ['Price quoted', `AWG ${r.applied_rate} × ${r.attendee_count} = ${feeLine(r)}`],
    ['Rate basis', r.discount_reason === 'early_bird_provisional' ? 'Early bird (provisional — confirmed only if paid in time)' : 'Regular'],
    ['Invoice to', r.billing_required ? `${r.billing_name} ${r.invoice_email ? `<${r.invoice_email}>` : ''}` : 'Registrant'],
    ['Access / dietary request', r.access_request || '—'],
    ['Payment status', 'Pending'],
    ['Shufti consultation requested', yesNo(r.shufti_opt_in)],
    ['Marketing consent', yesNo(r.marketing_opt_in)],
    ['Source', r.source_campaign || '—'],
  ];
  const html = shell('New registration request', `<p>A registration request was received for AXIOMA's AI in Compliance masterclass.</p>
${rows(pairs)}
<p style="background:#FEF3C7;border-left:4px solid #B45309;padding:10px 12px;font-size:14px">Verify payment and update the registration status before confirming a seat. Do not reply with payment confirmation unless reconciled.</p>`);
  const text = `${pairs.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nVerify payment and update the registration status before confirming a seat.`;
  return { subject, html, text };
}

export function registrantAcknowledgment(r) {
  const subject = 'We received your AXIOMA AI in Compliance registration';
  const html = shell('Registration received — payment pending', `<p>Dear ${esc(r.full_name)},</p>
<p>Thank you for registering your interest in AXIOMA's <strong>AI in Compliance</strong> masterclass.</p>
${rows([
    ['Date', EVENT.dateLabel], ['Time', EVENT.timeLabel], ['Venue', venueCell],
    ['Reference', r.registration_id], ['Participants', r.attendee_count],
    ['Quoted participation fee', `${feeLine(r)}${r.attendee_count > 1 ? ` (AWG ${r.applied_rate} each excl. taxes)` : ''}`],
  ])}
${r.discount_reason === 'early_bird_provisional' ? `<p style="font-size:14px">${ebNote}</p>` : ''}
<p style="background:#EEF2FF;border-left:4px solid #1E4FD8;padding:10px 12px"><strong>Your registration request has been received and is awaiting payment. Your seat is not yet confirmed.</strong> Seats are allocated in the order payments are received.</p>
<h2 style="font-size:16px;margin:22px 0 4px;color:#06070A">How to pay — bank transfer</h2>
${rows(paymentPairs(r))}
<p style="font-size:14px">Please quote your reference <strong>${esc(r.registration_id)}</strong> in the payment description so we can match your transfer. ${paymentDeadlineNote(r)}${r.billing_required ? ` An invoice addressed to ${esc(r.billing_name)} will be sent${r.invoice_email ? ` to ${esc(r.invoice_email)}` : ''}.` : ''} You will receive a confirmation email once your payment has been received.</p>
<p style="font-size:14px">Cancellations must be sent by email to info@axioma-corp.com at least 3 business days before the event (by Monday 16 November 2026), quoting your reference. Timely cancellations are refunded in full; later cancellations are not refunded. Every participant who attends receives a certificate of participation.</p>
<p>For questions, contact <a href="mailto:${EVENT.contactEmail}">${EVENT.contactEmail}</a> and quote your reference.</p>`);
  const text = `Thank you for registering your interest in AXIOMA's AI in Compliance masterclass.

Date: ${EVENT.dateLabel}
Time: ${EVENT.timeLabel}
${venueText()}
Reference: ${r.registration_id}
Quoted participation fee: ${feeLine(r)}${r.discount_reason === 'early_bird_provisional' ? `\n${ebNote}` : ''}

Your registration request has been received and is awaiting payment. Your seat is not yet confirmed. Seats are allocated in the order payments are received.

HOW TO PAY — BANK TRANSFER
${paymentPairs(r).map(([k, v]) => `${k}: ${v}`).join('\n')}

Please quote your reference ${r.registration_id} in the payment description. ${paymentDeadlineNote(r)} You will receive a confirmation email once your payment has been received.

Cancellations must be sent by email to info@axioma-corp.com at least 3 business days before the event (by Monday 16 November 2026), quoting your reference. Timely cancellations are refunded in full; later cancellations are not refunded.

For questions, contact ${EVENT.contactEmail}.

AXIOMA
RISK | COMPLIANCE | AUDIT | FINTECH`;
  return { subject, html, text };
}

export function paidConfirmation(r, venueLabel) {
  const subject = 'Your participation is confirmed — AXIOMA AI in Compliance';
  const html = shell('Your participation is confirmed', `<p>Dear ${esc(r.full_name)},</p>
<p>Your payment has been received and your participation in AXIOMA's AI in Compliance masterclass is confirmed.</p>
${rows([['Date', EVENT.dateLabel], ['Time', EVENT.timeLabel], ['Venue', venueLabel || venueCell], ['Reference', r.registration_id], ['Participants', r.attendee_count]])}
<p>Further practical event information will follow. We look forward to welcoming you.</p>`);
  const text = `Your payment has been received and your participation in AXIOMA's AI in Compliance masterclass is confirmed.\n\nDate: ${EVENT.dateLabel}\nTime: ${EVENT.timeLabel}\n${venueText(venueLabel || undefined)}\nReference: ${r.registration_id}\n\nFurther practical event information will follow.\n\nAXIOMA`;
  return { subject, html, text };
}

export function shuftiFollowUp(r) {
  const subject = 'Your request for an AXIOMA digital onboarding consultation';
  const body = `Thank you for expressing interest in a discussion about identity verification, KYC/AML automation and digital onboarding. Our team can arrange a short discussion to understand your requirements and determine whether a Shufti-supported implementation would fit your needs. Please reply with suitable times.`;
  return {
    subject,
    html: shell('Digital onboarding consultation', `<p>Dear ${esc(r.full_name)},</p><p>${body}</p>`),
    text: body,
  };
}
