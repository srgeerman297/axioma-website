// AXIOMA Professional Academy 2027: per-session registration rules.
// Course data (dates, final fees) comes from the same JSON the /courses page is built from,
// so the page and the server can never disagree on a price.
// Registration, storage, payment and the back office are shared with the 2026 masterclass
// (src/masterclass/*); each session is its own event_code in the same D1 table.
import data from '../../site/src/data/academy-2027.json' with { type: 'json' };

// Opened on 28 Nov 2026 at Stephen's instruction ("Build and open it").
export const ACADEMY_REGISTRATION_OPEN = true;

export const ACADEMY = Object.freeze({
  name: 'AXIOMA Professional Academy 2027',
  codePrefix: 'ACAD27-',
  referencePrefix: 'AX27',
  timeLabel: '2:00 PM – 5:00 PM (Aruba time, AST / UTC−4); arrive from 1:50 PM',
  locationLabel: 'To be determined and shared',
  contactEmail: 'info@axioma-corp.com',
  pageUrl: 'https://axioma-corp.com/courses',
  privacyNoticeVersion: 'ACAD27-PN-2026-11-28',
  earlyBirdPaidLimit: 10,      // first 10 PAID seats per session (2027 brief)
  earlyBirdDaysBefore: 14,     // ...and only until 14 calendar days before the session
  paymentBusinessDaysBefore: 3, // payment and cancellation deadline
  maxAttendeesPerRegistration: 10,
});

const TZ = '-04:00'; // Aruba, no daylight saving time
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December'];

/** 'YYYY-MM-DD' → Date at 12:00 UTC (safe for calendar arithmetic). */
const noonUtc = (ymd) => new Date(`${ymd}T12:00:00Z`);
const ymdOf = (d) => d.toISOString().slice(0, 10);
const addDays = (ymd, n) => ymdOf(new Date(noonUtc(ymd).getTime() + n * 86400000));

/** Weekdays only; Aruba public holidays are not taken into account. */
export function businessDaysBefore(ymd, n) {
  let d = ymd;
  let left = n;
  while (left > 0) {
    d = addDays(d, -1);
    const wd = noonUtc(d).getUTCDay();
    if (wd !== 0 && wd !== 6) left -= 1;
  }
  return d;
}

/** "Thursday 18 February 2027" */
export function dateLabel(ymd) {
  const d = noonUtc(ymd);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

const endOfDayIso = (ymd) => `${ymd}T23:59:59${TZ}`;

function buildSession(c) {
  const earlyBirdLastDay = addDays(c.date, -ACADEMY.earlyBirdDaysBefore);
  const deadlineDay = businessDaysBefore(c.date, ACADEMY.paymentBusinessDaysBefore);
  return Object.freeze({
    kind: 'session',
    id: c.id,
    code: `${ACADEMY.codePrefix}${c.id}`,
    title: c.title,
    track: c.track,
    date: c.date,
    dateLabel: dateLabel(c.date),
    startIso: `${c.date}T14:00:00${TZ}`,
    earlyBird: c.earlyBird,
    regular: c.regular,
    earlyBirdDeadlineIso: endOfDayIso(earlyBirdLastDay),
    earlyBirdDeadlineLabel: dateLabel(earlyBirdLastDay),
    // Payment, cancellation and online registration all close at the end of this day.
    deadlineIso: endOfDayIso(deadlineDay),
    deadlineLabel: dateLabel(deadlineDay),
  });
}

// Only sessions approved for publication ('draft'). MC-06 (pending partner approval) is excluded.
export const SESSIONS = Object.freeze(
  data.courses.filter((c) => c.status === 'draft')
    .toSorted((a, b) => a.date.localeCompare(b.date))
    .map(buildSession),
);

// Full Internal Audit Academy: one registration covering IA-01 to IA-08.
// Its early-bird window and deadlines follow the first module (IA-01).
const IA = SESSIONS.filter((s) => s.track === 'ia');
const firstIa = IA[0];
export const PACKAGE = Object.freeze({
  kind: 'package',
  id: 'PKG',
  code: `${ACADEMY.codePrefix}PKG`,
  title: `Full Internal Audit Academy (${data.package.covers})`,
  track: 'ia',
  date: firstIa.date,
  dateLabel: `${IA.length} modules, ${dateLabel(firstIa.date)} to ${dateLabel(IA.at(-1).date)}`,
  startIso: firstIa.startIso,
  earlyBird: data.package.earlyBird,
  regular: data.package.regular,
  earlyBirdDeadlineIso: firstIa.earlyBirdDeadlineIso,
  earlyBirdDeadlineLabel: firstIa.earlyBirdDeadlineLabel,
  deadlineIso: firstIa.deadlineIso,
  deadlineLabel: firstIa.deadlineLabel,
  modules: Object.freeze(IA.map((s) => s.id)),
});

export const OFFERS = Object.freeze([...SESSIONS, PACKAGE]);

/** @param {string} id e.g. 'IA-01' or 'PKG' */
export function findOffer(id) {
  return OFFERS.find((o) => o.id === id) || null;
}

export function findOfferByCode(code) {
  return OFFERS.find((o) => o.code === code) || null;
}

export const isAcademyCode = (code) => typeof code === 'string' && code.startsWith(ACADEMY.codePrefix);

/** Online registration is open until the payment deadline of the session. */
export function isOpen(offer, now = new Date()) {
  return now.getTime() <= Date.parse(offer.deadlineIso);
}

const inEarlyWindow = (offer, at) => at.getTime() <= Date.parse(offer.earlyBirdDeadlineIso);

// Rate quoted at submission. Early bird is provisional until paid.
export function quoteRate(offer, { now = new Date(), paidEarlyBirdCount }) {
  return inEarlyWindow(offer, now) && paidEarlyBirdCount < ACADEMY.earlyBirdPaidLimit
    ? { rate: offer.earlyBird, reason: 'early_bird_provisional' }
    : { rate: offer.regular, reason: 'none' };
}

// Rate earned once payment is recorded: each participant takes one of the 10 early-bird seats;
// a group that no longer fits pays the regular rate.
export function settleRate(offer, { paymentReceivedAt, attendeeCount, paidEarlyBirdSeats }) {
  const inTime = inEarlyWindow(offer, new Date(paymentReceivedAt));
  return inTime && ACADEMY.earlyBirdPaidLimit - paidEarlyBirdSeats >= attendeeCount
    ? { rate: offer.earlyBird, reason: 'early_bird' }
    : { rate: offer.regular, reason: 'none' };
}
