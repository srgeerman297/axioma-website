// Emails for Academy 2027 registrations. Same mailer, layout and bank details as the
// 2026 masterclass (src/masterclass/email.js); the wording follows the 2027 terms on /courses.
import { PAYMENT, PRICING, awg, withTax } from '../masterclass/config.js';
import { esc, rows, shell } from '../masterclass/email.js';
import { ACADEMY, PACKAGE, findOfferByCode, SESSIONS } from './config.js';

const feeLine = (r) => `${awg(r.quoted_total)} excl. ${PRICING.taxLabel} · ${awg(withTax(r.quoted_total))} incl. taxes`;
const offerOf = (r) => findOfferByCode(r.event_code);

function whenPairs(o) {
  if (o.kind === 'package') {
    const mods = SESSIONS.filter((s) => PACKAGE.modules.includes(s.id))
      .map((s) => `${s.id} · ${s.dateLabel}`).join('<br>');
    return [['Modules', { html: mods }], ['Time', ACADEMY.timeLabel], ['Location', ACADEMY.locationLabel]];
  }
  return [['Date', o.dateLabel], ['Time', ACADEMY.timeLabel], ['Location', ACADEMY.locationLabel]];
}
const whenText = (pairs) => pairs.map(([k, v]) => `${k}: ${v?.html ? v.html.replace(/<br>/g, '\n  ') : v}`).join('\n');

const ebNote = (o) => `The early-bird rate applies to the first ${ACADEMY.earlyBirdPaidLimit} paid seats, for payments received by ${o.earlyBirdDeadlineLabel}. If those conditions are not met when your payment arrives, the regular rate of AWG ${o.regular.toLocaleString('en-US')} per participant (excl. taxes) applies.`;

const cancelNote = (o) => `Cancellations must be sent by email to ${ACADEMY.contactEmail} by ${o.deadlineLabel} (3 business days before ${o.kind === 'package' ? 'the first module' : 'the session'}), quoting your reference. Timely cancellations are refunded in full; later cancellations are not refunded. If AXIOMA cancels a session, fees paid for it are refunded in full. Every participant who attends receives a certificate of participation.`;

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

const label = (o) => (o.kind === 'package' ? o.title : `${o.id} · ${o.title}`);

export function academyAdminNotification(r) {
  const o = offerOf(r);
  const subject = `New Academy 2027 registration — ${o.id} — ${r.registration_id}${r.is_test ? ' [TEST]' : ''}`;
  const pairs = [
    ['Course', label(o)], ['Date', o.dateLabel],
    ['Reference', r.registration_id], ['Name', r.full_name], ['Email', r.email],
    ['Phone', r.phone || '—'], ['Organization', r.organization || '—'], ['Job title', r.job_title || '—'],
    ['Number of participants', r.attendee_count],
    ['Additional participants', r.participant_names ? r.participant_names.replace(/\n/g, '; ') : '—'],
    ['Price quoted', `AWG ${r.applied_rate} × ${r.attendee_count} = ${feeLine(r)}`],
    ['Rate basis', r.discount_reason === 'early_bird_provisional' ? 'Early bird (provisional — confirmed only if paid in time)' : 'Regular'],
    ['Invoice to', r.billing_required ? `${r.billing_name} ${r.invoice_email ? `<${r.invoice_email}>` : ''}` : 'Registrant'],
    ['Access / dietary request', r.access_request || '—'],
    ['Payment deadline', o.deadlineLabel],
    ['Marketing consent', r.marketing_opt_in ? 'Yes' : 'No'],
    ['Source', r.source_campaign || '—'],
  ];
  const html = shell('New Academy 2027 registration request', `<p>A registration request was received for the AXIOMA Professional Academy 2027.</p>
${rows(pairs)}
<p style="background:#FEF3C7;border-left:4px solid #B45309;padding:10px 12px;font-size:14px">Verify payment and record it in the back office before confirming a seat. Group discounts are applied by hand.</p>`);
  const text = `${pairs.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nVerify payment and record it in the back office before confirming a seat.`;
  return { subject, html, text };
}

export function academyAcknowledgment(r) {
  const o = offerOf(r);
  const when = whenPairs(o);
  const provisional = r.discount_reason === 'early_bird_provisional';
  const subject = `We received your AXIOMA Academy 2027 registration — ${o.id === 'PKG' ? 'Full Internal Audit Academy' : o.id}`;
  const html = shell('Registration received — payment pending', `<p>Dear ${esc(r.full_name)},</p>
<p>Thank you for registering for <strong>${esc(label(o))}</strong> in the AXIOMA Professional Academy 2027.</p>
${rows([
    ...when,
    ['Reference', r.registration_id], ['Participants', r.attendee_count],
    ['Quoted participation fee', `${feeLine(r)}${r.attendee_count > 1 ? ` (AWG ${r.applied_rate.toLocaleString('en-US')} each excl. taxes)` : ''}`],
  ])}
${provisional ? `<p style="font-size:14px">${esc(ebNote(o))}</p>` : ''}
<p style="background:#EEF2FF;border-left:4px solid #1E4FD8;padding:10px 12px"><strong>Your registration request has been received and is awaiting payment. Your seat is not yet confirmed.</strong> Seats are allocated in the order payments are received. The location will be shared with you once confirmed.</p>
<h2 style="font-size:16px;margin:22px 0 4px;color:#06070A">How to pay — bank transfer</h2>
${rows(paymentPairs(r))}
<p style="font-size:14px">Please quote your reference <strong>${esc(r.registration_id)}</strong> in the payment description so we can match your transfer. Payment must be received by <strong>${esc(o.deadlineLabel)}</strong>.${r.billing_required ? ` An invoice addressed to ${esc(r.billing_name)} will be sent${r.invoice_email ? ` to ${esc(r.invoice_email)}` : ''}.` : ''} You will receive a confirmation email once your payment has been received.</p>
<p style="font-size:14px">${esc(cancelNote(o))}</p>
<p>For questions, contact <a href="mailto:${ACADEMY.contactEmail}">${ACADEMY.contactEmail}</a> and quote your reference.</p>`);
  const text = `Thank you for registering for ${label(o)} in the AXIOMA Professional Academy 2027.

${whenText(when)}
Reference: ${r.registration_id}
Participants: ${r.attendee_count}
Quoted participation fee: ${feeLine(r)}${provisional ? `\n${ebNote(o)}` : ''}

Your registration request has been received and is awaiting payment. Your seat is not yet confirmed. Seats are allocated in the order payments are received. The location will be shared with you once confirmed.

HOW TO PAY — BANK TRANSFER
${paymentPairs(r).map(([k, v]) => `${k}: ${v}`).join('\n')}

Please quote your reference ${r.registration_id} in the payment description. Payment must be received by ${o.deadlineLabel}. You will receive a confirmation email once your payment has been received.

${cancelNote(o)}

For questions, contact ${ACADEMY.contactEmail}.

AXIOMA
RISK | COMPLIANCE | AUDIT | FINTECH`;
  return { subject, html, text };
}

export function academyPaidConfirmation(r, locationLabel) {
  const o = offerOf(r);
  const when = whenPairs(o).map(([k, v]) => (k === 'Location' && locationLabel ? [k, locationLabel] : [k, v]));
  const subject = 'Your participation is confirmed — AXIOMA Professional Academy 2027';
  const html = shell('Your participation is confirmed', `<p>Dear ${esc(r.full_name)},</p>
<p>Your payment has been received and your participation in <strong>${esc(label(o))}</strong> is confirmed.</p>
${rows([...when, ['Reference', r.registration_id], ['Participants', r.attendee_count]])}
<p>Further practical information, including the location, will follow. We look forward to welcoming you.</p>`);
  const text = `Your payment has been received and your participation in ${label(o)} is confirmed.\n\n${whenText(when)}\nReference: ${r.registration_id}\nParticipants: ${r.attendee_count}\n\nFurther practical information, including the location, will follow.\n\nAXIOMA`;
  return { subject, html, text };
}
