// Patches the design-tool bundle courses.html: confirmed masterclass venue in the upcoming-course facts.
// Template is JSON-encoded with "</" written as "</" (see patch-courses.mjs).
import fs from 'node:fs';
import { EVENT } from '../src/masterclass/config.js';

const FILE = new URL('../courses.html', import.meta.url);
const html = fs.readFileSync(FILE, 'utf8');
const re = /(<script type="__bundler\/template"[^>]*>)([\s\S]*?)(<\/script>)/;
const [, open, rawBody, close] = html.match(re);
const encode = (s) => JSON.stringify(s).replace(/<\//g, '<\\u002F');
if (encode(JSON.parse(rawBody.trim())) !== rawBody.trim()) throw new Error('template encoding changed; aborting');
const t = JSON.parse(rawBody.trim());

const OLD = 'Aruba · venue TBA';
if (t.split(OLD).length !== 2) throw new Error('expected exactly one venue placeholder');
const [name, ...rest] = EVENT.venueLines;
const NEW = `${name}<div style="margin-top:6px;font-size:13px;font-weight:400;font-stretch:100%;line-height:1.45;color:#B7BDC7">${rest.join('<br>').replace('51, Unit 16', '<span style="white-space:nowrap">51, Unit 16</span>')}<br><a href="${EVENT.directionsUrl.replace(/&/g, '&amp;')}" target="_blank" rel="noopener" style="display:inline-block;margin-top:6px;color:#78AFFF;text-decoration:underline">Get Directions</a></div>`;

// The replacer function keeps "$" in the template from being read as a replacement pattern.
fs.writeFileSync(FILE, html.replace(re, () => `${open}\n${encode(t.replace(OLD, NEW))}\n${close}`));
console.log('courses.html venue patched');
