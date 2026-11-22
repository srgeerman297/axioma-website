// Run: node tests/venue.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EVENT, PRICING } from '../src/masterclass/config.js';
import { registrantAcknowledgment, paidConfirmation } from '../src/masterclass/email.js';

const r = { registration_id: 'AIC26-TEST01', full_name: 'Test', attendee_count: 1, quoted_total: 275, applied_rate: 275, discount_reason: 'early_bird_provisional' };
const PLACEHOLDER = /to be announced|details to follow|venue TBA|location TBA|confirmation pending/i;

for (const mail of [registrantAcknowledgment(r), paidConfirmation(r)]) {
  assert.ok(mail.html.includes('THE MEETING ROOM<br>Dakota Shopping Paradise<br>Avenida Milo Croes 51, Unit 16<br>Oranjestad, Aruba'));
  assert.ok(mail.text.includes(EVENT.venueLabel));
  assert.ok(mail.html.includes('Get Directions') && mail.text.includes(`Get Directions: ${EVENT.directionsUrl}`));
  assert.doesNotMatch(mail.html + mail.text, PLACEHOLDER);
}
assert.ok(paidConfirmation(r, 'Override & co').html.includes('Override &amp; co')); // VENUE_LABEL override stays escaped

const page = fs.readFileSync(new URL('../ai-compliance-masterclass-2026/index.html', import.meta.url), 'utf8');
const courses = fs.readFileSync(new URL('../courses.html', import.meta.url), 'utf8');
const template = JSON.parse(courses.match(/<script type="__bundler\/template"[^>]*>([\s\S]*?)<\/script>/)[1].trim());
for (const html of [page, template]) {
  assert.ok(html.includes('THE MEETING ROOM') && html.replace(/<[^>]+>/g, '').includes('Avenida Milo Croes 51, Unit 16') && html.includes('Get Directions'));
  assert.doesNotMatch(html, PLACEHOLDER);
}
assert.equal(JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]).location.name, 'The Meeting Room');

assert.equal(EVENT.dateLabel, 'Thursday, 19 November 2026');
assert.equal(EVENT.startIso, '2026-11-19T09:00:00-04:00');
assert.equal(EVENT.endIso, '2026-11-19T12:00:00-04:00');
assert.deepEqual([PRICING.earlyBird, PRICING.regular, PRICING.earlyBirdPaidLimit, PRICING.taxRate], [275, 375, 15, 0.07]);
console.log('venue checks passed');
