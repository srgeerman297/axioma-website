// Run: node tests/pricing.test.mjs
import assert from 'node:assert/strict';
import { quoteRate, settleRate, withTax, awg } from '../src/masterclass/config.js';

const before = '2026-11-06T23:59:00-04:00';
const after = '2026-11-07T00:00:01-04:00';

assert.deepEqual(quoteRate({ now: new Date('2026-10-20T12:00:00-04:00'), paidEarlyBirdCount: 0 }), { rate: 275, reason: 'early_bird_provisional' });
assert.deepEqual(quoteRate({ now: new Date('2026-10-20T12:00:00-04:00'), paidEarlyBirdCount: 15 }), { rate: 375, reason: 'none' });
assert.deepEqual(quoteRate({ now: new Date(after), paidEarlyBirdCount: 0 }), { rate: 375, reason: 'none' });
assert.equal(settleRate({ paymentReceivedAt: before, attendeeCount: 1, paidEarlyBirdSeats: 14 }).rate, 275); // 15th seat
assert.equal(settleRate({ paymentReceivedAt: before, attendeeCount: 1, paidEarlyBirdSeats: 15 }).rate, 375); // 16th seat
assert.equal(settleRate({ paymentReceivedAt: before, attendeeCount: 3, paidEarlyBirdSeats: 13 }).rate, 375); // group exceeds cap
assert.equal(settleRate({ paymentReceivedAt: after, attendeeCount: 1, paidEarlyBirdSeats: 0 }).rate, 375);  // late payment
assert.equal(withTax(375), 401.25);
assert.equal(withTax(275), 294.25);
assert.equal(withTax(275 * 3), 882.75);
assert.equal(awg(401.25), 'AWG 401.25');
console.log('pricing rules: 11/11 assertions passed');
