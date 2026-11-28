// Build step: point the contact page enquiry form at our own /api/contact (Microsoft Graph mailer
// to info@, see functions/api/contact.js) instead of a third-party form service, and add two
// optional fields, "Service" and "Island". On failure the form offers a pre-filled email instead.
// Works on both contact.html versions (formsubmit.co at the live base, Web3Forms in later commits).
// Idempotent; aborts if the template encoding or the expected markup changed.
// Usage: node scripts/patch-contact-form.mjs [dir]
import fs from 'node:fs';
import path from 'node:path';
import { ISLANDS, SERVICES } from '../src/contact/enquiry.js';

const dir = process.argv[2] || new URL('../dist', import.meta.url).pathname;
const full = path.join(dir, 'contact.html');
const templateRe = /(<script type="__bundler\/template"[^>]*>)([\s\S]*?)(<\/script>)/;
const encode = (s) => JSON.stringify(s).replace(/<\//g, '<\\u002F');
const MARK = '"/api/contact"';
const esc = (s) => s.replace(/&/g, '&amp;');

const LABEL = `<span style="font-family:'JetBrains Mono',monospace;font-size:9.5px;letter-spacing:0.2em;color:#8B93A0">`;
const FIELD = 'background:#06070A;border:1px solid rgba(255,255,255,0.16);color:#EDEEF0;font-size:15px;padding:14px 16px;width:100%;border-radius:0;transition:border-color 0.2s';
const select = (label, bind, on, first, list) => `
          <label style="display:grid;gap:9px">
            ${LABEL}${label}</span>
            <select value="{{ ${bind} }}" sc-camel-on-change="{{ ${on} }}" style="${FIELD};cursor:pointer">
              <option value="">${first}</option>${list.map((v) => `
              <option value="${esc(v)}">${esc(v)}</option>`).join('')}
            </select>
          </label>`;
const SELECTS = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:18px">${select('SERVICE', 'service', 'onService', 'Choose a service (optional)', SERVICES)}${select('ISLAND', 'island', 'onIsland', 'Where are you based? (optional)', ISLANDS)}
        </div>`;
const FALLBACK_LINK = `
        <sc-if value="{{ failed }}" hint-placeholder-val="{{ false }}">
          <a href="{{ mailtoHref }}" style="display:inline-flex;align-items:center;gap:10px;align-self:flex-start;padding:14px 24px;border:1px solid rgba(255,255,255,0.24);font-family:'JetBrains Mono',monospace;font-size:10px;letter-spacing:0.16em;color:#EDEEF0">SEND IT AS AN EMAIL INSTEAD →</a>
        </sc-if>`;

const SUBMIT = `async submit() {
    const s = this.state;
    if (!s.name.trim() || !s.message.trim()) {
      this.setState({ status: "error", error: "ADD YOUR NAME AND A MESSAGE." });
      return;
    }
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(s.email.trim())) {
      this.setState({ status: "error", error: "ENTER A VALID EMAIL ADDRESS." });
      return;
    }
    this.setState({ status: "sending", error: "" });
    let message = "COULD NOT SEND. EMAIL INFO@AXIOMA-CORP.COM DIRECTLY.";
    try {
      const res = await fetch(${MARK}, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          name: s.name, organization: s.org, email: s.email, phone: s.phone,
          service: s.service, island: s.island, message: s.message,
          company_url: s.trap, started_at: s.startedAt
        })
      });
      const data = await res.json().catch(() => ({}));
      if (data && data.error) message = String(data.error).toUpperCase().slice(0, 140);
      if (!res.ok || !data || data.ok !== true) throw new Error(message);
      this.setState({ status: "sent", name: "", org: "", email: "", phone: "", service: "", island: "", message: "" });
    } catch (err) {
      this.setState({ status: "error", error: message });
    }
  }

  `;

const RENDER_EXTRA = `service: s.service,
      island: s.island,
      onService: this.set("service"),
      onIsland: this.set("island"),
      `;
const RENDER_FALLBACK = `failed: s.status === "error",
      mailtoHref: "mailto:info@axioma-corp.com?subject=" +
        encodeURIComponent("Website inquiry — " + (s.org.trim() || s.name.trim() || "AXIOMA")) +
        "&body=" + encodeURIComponent(
          "Name: " + s.name + "\\nOrganization: " + s.org + "\\nEmail: " + s.email +
          "\\nPhone: " + s.phone + "\\nService: " + s.service + "\\nIsland: " + s.island + "\\n\\n" + s.message),
      `;

function once(t, from, to, what) {
  if (t.split(from).length !== 2) throw new Error(`contact.html: ${what} not found exactly once; aborting`);
  return t.replace(from, () => to);
}

if (fs.existsSync(full)) {
  const html = fs.readFileSync(full, 'utf8');
  const m = html.match(templateRe);
  const raw = m[2].trim();
  let t = JSON.parse(raw);
  if (encode(t) !== raw) throw new Error('contact.html: template encoding changed; aborting');

  if (t.includes(MARK)) {
    console.log('contact form already patched');
  } else {
    t = once(t, 'state = { name: "", org: "", email: "", phone: "", message: "", trap: "", status: "idle", error: "" };',
      'state = { name: "", org: "", email: "", phone: "", service: "", island: "", message: "", trap: "", status: "idle", error: "", startedAt: Date.now() };',
      'form state');
    const start = t.indexOf('async submit() {');
    const end = t.indexOf('renderVals() {', start);
    if (start < 0 || end < 0) throw new Error('contact.html: submit() not found; aborting');
    t = t.slice(0, start) + SUBMIT + t.slice(end);
    t = once(t, '        </sc-for>\n        <label style="display:grid;gap:9px">', `        </sc-for>${SELECTS}\n        <label style="display:grid;gap:9px">`, 'field list');
    if (!t.includes('{{ failed }}')) {
      t = once(t, '        <sc-if value="{{ sent }}"', `${FALLBACK_LINK.slice(1)}\n        <sc-if value="{{ sent }}"`, 'sent notice');
      t = once(t, 'onSubmit: () => this.submit()', `${RENDER_FALLBACK}onSubmit: () => this.submit()`, 'onSubmit');
    } else {
      t = once(t, '"\\nPhone: " + s.phone + "\\n\\n" + s.message', '"\\nPhone: " + s.phone + "\\nService: " + s.service + "\\nIsland: " + s.island + "\\n\\n" + s.message', 'mailto body');
    }
    t = once(t, 'onSubmit: () => this.submit()', `${RENDER_EXTRA}onSubmit: () => this.submit()`, 'onSubmit');
    if (/formsubmit\.co|web3forms/.test(t)) throw new Error('contact.html: old form service still referenced; aborting');
    fs.writeFileSync(full, html.replace(templateRe, (_, open, body, close) =>
      `${open}${body.slice(0, body.indexOf(raw))}${encode(t)}${body.slice(body.indexOf(raw) + raw.length)}${close}`));
    console.log('contact form now sends through /api/contact');
  }
}
