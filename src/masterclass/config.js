// Event configuration for the AI in Compliance masterclass.
// Values marked TBC must be confirmed by AXIOMA before publication.

export const EVENT = Object.freeze({
  code: 'AIC-2026-11',
  name: 'AI in Compliance',
  subtitle: 'Biometrics, Digital Identity & Automated KYC/AML Screening',
  dateLabel: 'Thursday, 19 November 2026',
  timeLabel: '9:00 AM – 12:00 PM (Aruba time, AST / UTC−4)',
  startIso: '2026-11-19T09:00:00-04:00',
  endIso: '2026-11-19T12:00:00-04:00',
  venueLines: Object.freeze([
    'THE MEETING ROOM',
    'Dakota Shopping Paradise',
    'Avenida Milo Croes 51, Unit 16',
    'Oranjestad, Aruba',
  ]),
  venueLabel: 'The Meeting Room, Dakota Shopping Paradise, Avenida Milo Croes 51, Unit 16, Oranjestad, Aruba',
  directionsUrl: 'https://www.google.com/maps/search/?api=1&query=The%20Meeting%20Room%2C%20Dakota%20Shopping%20Paradise%2C%20Avenida%20Milo%20Croes%2051%20Unit%2016%2C%20Oranjestad%2C%20Aruba',
  contactEmail: 'info@axioma-corp.com',
  pageUrl: 'https://axioma-corp.com/ai-compliance-masterclass-2026/',
  privacyNoticeVersion: 'AIC26-PN-2026-10-18',
});

// Public registration intake (POST /api/masterclass/register). Closed on 28 Nov 2026 at
// Stephen's request: the event took place on 19 Nov 2026. The back office is unaffected.
export const REGISTRATION_OPEN = false;

export const PRICING = Object.freeze({
  currency: 'AWG',
  // Fees are per participant and EXCLUDE Aruba turnover taxes (BBO/BAZV/BAVP).
  regular: 375,
  earlyBird: 275,
  taxRate: 0.07,
  taxLabel: '7% BBO/BAZV/BAVP',
  // Early bird: register AND pay by the deadline, limited to the first 15 PAID
  // seats. Allocation is decided server-side when payment is recorded, never
  // from a client-side counter.
  earlyBirdPaidLimit: 15,
  earlyBirdDeadlineIso: '2026-11-06T23:59:59-04:00',
  earlyBirdDeadlineLabel: 'Friday 6 November 2026',
  maxAttendeesPerRegistration: 10,
});

// Bank-transfer instructions, as provided by AXIOMA on 18 Oct 2026. Sent only in the
// registrant acknowledgment email (never printed on the public page).
export const PAYMENT = Object.freeze({
  method: 'Bank transfer',
  bank: 'RBC Royal Bank (Aruba)',
  accountName: 'AXIOMA Corporate Services VBA',
  accountNumber: '7700000100312347',
  kvk: 'H54343.0',
  taxNumber: '10032532', // Persoonsnummer
});

/** Net AWG amount → amount including turnover taxes, rounded to cents. */
export function withTax(net) {
  return Math.round(net * (1 + PRICING.taxRate) * 100) / 100;
}

/** "AWG 375.00" style formatting (always two decimals once tax is involved). */
export function awg(amount) {
  return `AWG ${Number(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export const REG_STATUSES = Object.freeze([
  'submitted', 'payment_pending', 'paid_confirmed', 'waitlisted', 'cancelled', 'refunded',
]);

export const TOPICS = Object.freeze({
  id_verification: 'ID verification',
  facial_biometrics: 'Facial biometrics',
  aml_screening: 'AML screening',
  ai_governance: 'AI governance',
  general: 'General learning',
});

export const CATEGORIES = Object.freeze(['professional', 'student', 'other']);

export function isBeforeEarlyBirdDeadline(at = new Date()) {
  return at.getTime() <= Date.parse(PRICING.earlyBirdDeadlineIso);
}

// Rate quoted at submission. Early bird is provisional until paid.
export function quoteRate({ now = new Date(), paidEarlyBirdCount }) {
  const eligible = isBeforeEarlyBirdDeadline(now)
    && paidEarlyBirdCount < PRICING.earlyBirdPaidLimit;
  return eligible
    ? { rate: PRICING.earlyBird, reason: 'early_bird_provisional' }
    : { rate: PRICING.regular, reason: 'none' };
}

// Rate earned once payment is recorded. Each attendee on the registration
// consumes one early-bird slot; partial allocation falls back to regular.
export function settleRate({ paymentReceivedAt, attendeeCount, paidEarlyBirdSeats }) {
  const inTime = isBeforeEarlyBirdDeadline(new Date(paymentReceivedAt));
  const remaining = PRICING.earlyBirdPaidLimit - paidEarlyBirdSeats;
  if (inTime && remaining >= attendeeCount) {
    return { rate: PRICING.earlyBird, reason: 'early_bird' };
  }
  return { rate: PRICING.regular, reason: 'none' };
}
