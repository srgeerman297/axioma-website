#!/usr/bin/env node
// Make personal AXIOMA Intelligence invitation links: one per person, for the invitation emails.
// The link opens /intelligence/ with the person's name and address filled in; one tick and one
// click subscribes them. Links only work if the site has the same NEWSLETTER_SECRET.
//
//   NEWSLETTER_SECRET=… node scripts/intelligence-invite-links.mjs people.csv > links.csv
//
// people.csv needs a header row with an "email" column and, optionally, "first_name"
// (also accepted: "Email", "First name"). Output: the input columns plus invite_url.
// The output contains personal data: keep it out of git and delete it after use.
import fs from 'node:fs';
import { inviteUrl, makeInviteToken } from '../src/intelligence/core.js';

const SITE = process.env.SITE_ORIGIN || 'https://axioma-corp.com';
const secret = process.env.NEWSLETTER_SECRET;
const file = process.argv[2];
if (!secret || secret.length < 32) { console.error('Set NEWSLETTER_SECRET (at least 32 characters, the same value as on the site).'); process.exit(2); }
if (!file) { console.error('Usage: node scripts/intelligence-invite-links.mjs people.csv > links.csv'); process.exit(2); }

function parseCsv(text) {
  const rows = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; continue; }
    if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim()));
}
const cellOut = (v) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

const [header, ...rows] = parseCsv(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
const idx = (...names) => header.findIndex((h) => names.includes(h.trim().toLowerCase()));
const iEmail = idx('email', 'e-mail');
const iFirst = idx('first_name', 'first name', 'firstname');
if (iEmail < 0) { console.error('No "email" column found.'); process.exit(2); }

const out = [[...header, 'invite_url'].map(cellOut).join(',')];
for (const r of rows) {
  const email = (r[iEmail] || '').trim();
  if (!email.includes('@')) continue;
  const token = await makeInviteToken(secret, { email, first_name: iFirst >= 0 ? r[iFirst] || '' : '' });
  out.push([...r, inviteUrl(SITE, token)].map(cellOut).join(','));
}
process.stdout.write(`${out.join('\n')}\n`);
console.error(`${out.length - 1} invitation link(s).`);
