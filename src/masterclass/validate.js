// Server-side validation of a registration submission. Never trust the client.
import { CATEGORIES, PRICING, TOPICS } from './config.js';

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const PHONE_RE = /^[+()\d\s.-]{6,24}$/;
const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

const LIMITS = Object.freeze({
  full_name: 120, email: 160, phone: 24, organization: 160, job_title: 120,
  participant_names: 1200, billing_name: 160, invoice_email: 160,
  billing_address: 400, tax_id: 40, access_request: 500, source_campaign: 200,
});

/** @param {unknown} v @param {number} max @returns {string} */
function clean(v, max) {
  if (typeof v !== 'string') return '';
  return v.replace(CONTROL_RE, '').trim().slice(0, max);
}

/** @param {unknown} v @returns {boolean} */
function truthy(v) {
  return v === true || v === 'on' || v === '1' || v === 'true' || v === 'yes';
}

export function isValidEmail(v) {
  return typeof v === 'string' && v.length <= LIMITS.email && EMAIL_RE.test(v);
}

/**
 * @param {Record<string, unknown>} body
 * @returns {{ ok: true, data: object } | { ok: false, errors: Record<string,string> }}
 */
export function validateRegistration(body) {
  const errors = {};
  const s = (k) => clean(body[k], LIMITS[k] ?? 200);

  const full_name = s('full_name');
  if (full_name.length < 2) errors.full_name = 'Please enter your full name.';

  const email = s('email');
  if (!isValidEmail(email)) errors.email = 'Please enter a valid email address.';

  const phone = s('phone');
  if (phone && !PHONE_RE.test(phone)) errors.phone = 'Please enter a valid phone number, or leave it blank.';

  const participant_category = s('participant_category');
  if (participant_category && !CATEGORIES.includes(participant_category)) {
    errors.participant_category = 'Please choose a listed category.';
  }

  const attendee_count = Number.parseInt(String(body.attendee_count ?? '1'), 10);
  if (!Number.isInteger(attendee_count) || attendee_count < 1
      || attendee_count > PRICING.maxAttendeesPerRegistration) {
    errors.attendee_count = `Number of participants must be between 1 and ${PRICING.maxAttendeesPerRegistration}.`;
  }

  const participant_names = s('participant_names');
  const extraNames = participant_names.split('\n').map((n) => n.trim()).filter(Boolean);
  if (!errors.attendee_count && attendee_count > 1 && extraNames.length !== attendee_count - 1) {
    errors.participant_names = `Please list the ${attendee_count - 1} additional participant name(s), one per line.`;
  }

  const rawTopics = Array.isArray(body.topic_interest) ? body.topic_interest : [body.topic_interest].filter(Boolean);
  const topics = rawTopics.map(String).filter((t) => Object.hasOwn(TOPICS, t));

  const billing_required = truthy(body.billing_required);
  const billing_name = billing_required ? s('billing_name') : '';
  const invoice_email = billing_required ? s('invoice_email') : '';
  const billing_address = billing_required ? s('billing_address') : '';
  const tax_id = billing_required ? s('tax_id') : '';
  if (billing_required && billing_name.length < 2) errors.billing_name = 'Please enter the name to invoice.';
  if (billing_required && invoice_email && !isValidEmail(invoice_email)) {
    errors.invoice_email = 'Please enter a valid invoice email, or leave it blank to use your email.';
  }

  if (!truthy(body.terms_accepted)) {
    errors.terms_accepted = 'Please confirm you accept the event terms and privacy notice.';
  }

  if (Object.keys(errors).length) return { ok: false, errors };

  return {
    ok: true,
    data: {
      full_name, email, email_norm: email.toLowerCase(), phone,
      organization: s('organization'), job_title: s('job_title'),
      participant_category, attendee_count,
      participant_names: extraNames.join('\n'),
      topic_interest: topics.join(','),
      billing_required: billing_required ? 1 : 0,
      billing_name, invoice_email, billing_address, tax_id,
      access_request: s('access_request'),
      shufti_opt_in: truthy(body.shufti_opt_in) ? 1 : 0,
      marketing_opt_in: truthy(body.marketing_opt_in) ? 1 : 0,
      source_campaign: s('source_campaign'),
    },
  };
}
