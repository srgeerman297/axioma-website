// AI in Compliance masterclass — registration form behaviour.
// The server is authoritative for validation and pricing; this script only
// improves the experience and mirrors the published rules.
(() => {
  const EARLY = 275;
  const REGULAR = 375;
  const TAX_RATE = 0.07; // BBO 3% + BAZV 2% + BAVP 2%
  const EARLY_DEADLINE = Date.parse('2026-11-06T23:59:59-04:00');
  const money = (n) => `AWG ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const withTax = (n) => Math.round(n * (1 + TAX_RATE) * 100) / 100;
  const MAX_ATTENDEES = 10;

  const $ = (sel, root = document) => root.querySelector(sel);

  // Mobile navigation
  const menuBtn = $('.menu-btn');
  const nav = $('#site-nav');
  menuBtn?.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', String(open));
  });

  const form = $('#reg-form');
  if (!form) return;
  const errorBox = $('#form-errors');
  const submitBtn = form.querySelector('.btn-submit');
  const count = $('#attendee_count');
  const namesField = $('#names-field');
  const billing = $('#billing_required');
  const billingFields = $('#billing-fields');

  $('#form_started_at').value = String(Date.now());
  $('#idempotency_key').value = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

  const params = new URLSearchParams(location.search);
  const utm = ['utm_source', 'utm_medium', 'utm_campaign'].map((k) => params.get(k)).filter(Boolean);
  $('#source_campaign').value = utm.join(' / ').slice(0, 200);

  function attendeeCount() {
    const n = Number.parseInt(count.value, 10);
    return Number.isInteger(n) ? Math.min(Math.max(n, 1), MAX_ATTENDEES) : 1;
  }

  function updateQuote() {
    const n = attendeeCount();
    const early = Date.now() <= EARLY_DEADLINE;
    const rate = early ? EARLY : REGULAR;
    const net = rate * n;
    $('#quote-amt').textContent = `AWG ${net.toLocaleString('en-US')}`;
    const taxLine = `Excl. 7% BBO/BAZV/BAVP; ${money(withTax(net))} incl. taxes.`;
    $('#quote-note').textContent = early
      ? `${n > 1 ? `${n} × AWG ${rate}. ` : ''}${taxLine} Early-bird rate, provisional until payment is received. If the first 15 paid seats are taken or payment arrives after 6 November, AWG ${REGULAR} per participant applies.`
      : `${n > 1 ? `${n} × AWG ${REGULAR}. ` : ''}${taxLine} Regular rate.`;
    namesField.hidden = n <= 1;
    $('#participant_names').required = n > 1;
  }

  function updateBilling() {
    billingFields.hidden = !billing.checked;
    $('#billing_name').required = billing.checked;
  }

  count.addEventListener('input', updateQuote);
  billing.addEventListener('change', updateBilling);
  updateQuote();
  updateBilling();

  function clearErrors() {
    errorBox.hidden = true;
    errorBox.innerHTML = '';
    form.querySelectorAll('[aria-invalid]').forEach((el) => {
      el.removeAttribute('aria-invalid');
      const kept = (el.getAttribute('aria-describedby') || '').split(' ').filter((id) => id && !id.endsWith('-err'));
      if (kept.length) el.setAttribute('aria-describedby', kept.join(' '));
      else el.removeAttribute('aria-describedby');
    });
    form.querySelectorAll('.err').forEach((el) => el.remove());
  }

  function showErrors(errors) {
    const ids = Object.keys(errors);
    const list = document.createElement('ul');
    ids.forEach((id) => {
      const input = form.elements.namedItem(id);
      const el = input instanceof RadioNodeList ? input[0] : input;
      if (el) {
        el.setAttribute('aria-invalid', 'true');
        const msg = document.createElement('p');
        msg.className = 'err';
        msg.id = `${id}-err`;
        msg.textContent = errors[id];
        const host = el.closest('.field, .check') || el.parentElement;
        host.appendChild(msg);
        el.setAttribute('aria-describedby', [el.getAttribute('aria-describedby'), msg.id].filter(Boolean).join(' '));
      }
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = `#${el?.id || ''}`;
      a.textContent = errors[id];
      li.appendChild(a);
      list.appendChild(li);
    });
    const p = document.createElement('p');
    p.innerHTML = `<strong>Please correct ${ids.length === 1 ? 'one field' : `${ids.length} fields`}:</strong>`;
    errorBox.replaceChildren(p, list);
    errorBox.hidden = false;
    errorBox.focus();
  }

  function showMessage(text) {
    const p = document.createElement('p');
    p.textContent = text;
    errorBox.replaceChildren(p);
    errorBox.hidden = false;
    errorBox.focus();
  }

  function clientValidate() {
    const errors = {};
    const v = (id) => (form.elements.namedItem(id)?.value || '').trim();
    if (v('full_name').length < 2) errors.full_name = 'Please enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v('email'))) errors.email = 'Please enter a valid email address.';
    const n = Number.parseInt(v('attendee_count'), 10);
    if (!Number.isInteger(n) || n < 1 || n > MAX_ATTENDEES) errors.attendee_count = `Number of participants must be between 1 and ${MAX_ATTENDEES}.`;
    else if (n > 1) {
      const names = v('participant_names').split('\n').map((s) => s.trim()).filter(Boolean);
      if (names.length !== n - 1) errors.participant_names = `Please list the ${n - 1} additional participant name(s), one per line.`;
    }
    if (billing.checked && v('billing_name').length < 2) errors.billing_name = 'Please enter the name to invoice.';
    if (!$('#terms_accepted').checked) errors.terms_accepted = 'Please confirm you accept the event terms and privacy notice.';
    return errors;
  }

  function serialize() {
    const fd = new FormData(form);
    const out = {};
    for (const [k, val] of fd.entries()) {
      if (k === 'topic_interest') (out[k] ||= []).push(val);
      else out[k] = val;
    }
    return out;
  }

  function showSuccess(data) {
    const success = $('#reg-success');
    if (data.duplicate) {
      $('#s-ref').textContent = 'Sent by email';
      $('#s-status').textContent = 'Already registered';
      $('#s-fee').textContent = '—';
      $('#s-extra').textContent = data.message;
    } else {
      $('#s-ref').textContent = data.reference;
      $('#s-status').textContent = data.registration_status === 'waitlisted' ? 'Waitlisted · payment pending' : 'Payment pending';
      $('#s-fee').textContent = `AWG ${Number(data.quoted_total).toLocaleString('en-US')} + tax`;
      $('#s-extra').textContent = data.early_bird_provisional
        ? `Total incl. 7% BBO/BAZV/BAVP: ${money(Number(data.quoted_total_incl_tax))}. Early-bird rate is provisional and applies only if you are among the first 15 to pay, by 6 November 2026. Please keep your reference for payment.`
        : `Total incl. 7% BBO/BAZV/BAVP: ${money(Number(data.quoted_total_incl_tax))}. Please keep your reference for payment.`;
    }
    form.hidden = true;
    success.hidden = false;
    success.focus();
    success.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();
    const errors = clientValidate();
    if (Object.keys(errors).length) { showErrors(errors); return; }

    submitBtn.disabled = true;
    submitBtn.querySelector('.t').textContent = 'SUBMITTING…';
    try {
      const res = await fetch(form.action, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(serialize()),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) { showSuccess(data); return; }
      if (data.errors) showErrors(data.errors);
      else showMessage(data.error || 'Something went wrong. Please try again, or email info@axioma-corp.com.');
    } catch {
      showMessage('We could not reach the server. Please check your connection and try again. Your details have not been lost.');
    } finally {
      submitBtn.disabled = false;
      submitBtn.querySelector('.t').textContent = 'SUBMIT REGISTRATION';
    }
  });
})();
