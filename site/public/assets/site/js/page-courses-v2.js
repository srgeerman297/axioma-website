// /courses (served under a new name because /assets/* is cached for a year): filter the 2027 Academy calendar by track. Without JavaScript every course stays listed.
(function () {
  var bar = document.querySelector('[data-acad-filter]');
  if (!bar) return;
  var items = Array.prototype.slice.call(document.querySelectorAll('.acad-item'));
  var buttons = Array.prototype.slice.call(bar.querySelectorAll('button[data-track]'));
  var count = bar.querySelector('[data-acad-count]');

  function show(track) {
    var shown = 0;
    items.forEach(function (li) {
      var match = track === 'all' || li.getAttribute('data-track') === track;
      li.hidden = !match;
      if (match) shown++;
    });
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-track') === track)); });
    if (count) count.textContent = shown + (shown === 1 ? ' SESSION' : ' SESSIONS') + ' SHOWN';
  }

  buttons.forEach(function (b) {
    b.addEventListener('click', function () { show(b.getAttribute('data-track')); });
  });
  bar.hidden = false;
  show('all');
})();

// /courses: Academy 2027 registration form. The server is authoritative for validation, price and
// early bird (functions/api/academy/register.js); this only previews the quote and posts the form.
(function () {
  var form = document.getElementById('acad-form');
  if (!form) return;
  var TAX = 0.07;
  var MAX = 10;
  var $ = function (id) { return document.getElementById(id); };
  var sel = $('acad-session');
  var count = $('acad-attendee_count');
  var billing = $('acad-billing_required');
  var errorBox = $('acad-errors');
  var submit = form.querySelector('.acad-submit');
  var success = $('acad-success');
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fmt = function (n) { return 'AWG ' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var whole = function (n) { return 'AWG ' + n.toLocaleString('en-US'); };
  var withTax = function (n) { return Math.round(n * (1 + TAX) * 100) / 100; };
  var newKey = function () { return window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2); };

  function start() {
    $('acad-form_started_at').value = String(Date.now());
    $('acad-idempotency_key').value = newKey();
  }
  start();
  var params = new URLSearchParams(location.search);
  $('acad-source_campaign').value = ['utm_source', 'utm_medium', 'utm_campaign']
    .map(function (k) { return params.get(k); }).filter(Boolean).join(' / ').slice(0, 200);

  // Close sessions whose payment deadline has passed (the server refuses them too).
  Array.prototype.forEach.call(sel.options, function (o) {
    if (o.value && Date.now() > Date.parse(o.getAttribute('data-deadline'))) {
      o.disabled = true;
      o.textContent += ' (registration closed)';
    }
  });

  function attendees() {
    var n = parseInt(count.value, 10);
    return isFinite(n) ? Math.min(Math.max(n, 1), MAX) : 1;
  }

  function updateQuote() {
    var o = sel.selectedOptions[0];
    var n = attendees();
    $('acad-names-field').hidden = n <= 1;
    if (!o || !o.value) {
      $('acad-quote-amt').textContent = 'Choose a session';
      $('acad-quote-note').textContent = 'Fees exclude 7% BBO/BAZV/BAVP, which is added to the invoice.';
      return;
    }
    var early = Date.now() <= Date.parse(o.getAttribute('data-eb-until'));
    var rate = Number(o.getAttribute(early ? 'data-early' : 'data-regular'));
    var net = rate * n;
    $('acad-quote-amt').textContent = whole(net);
    var parts = [];
    if (n > 1) parts.push(n + ' × ' + whole(rate) + '.');
    parts.push('Excl. 7% BBO/BAZV/BAVP; ' + fmt(withTax(net)) + ' incl. taxes.');
    if (early) parts.push('Early-bird rate, provisional: it applies to the first 10 paid seats with payment received by ' + o.getAttribute('data-eb-label') + '. Otherwise ' + whole(Number(o.getAttribute('data-regular'))) + ' per participant applies.');
    else parts.push('Regular rate.');
    parts.push('Payment due by ' + o.getAttribute('data-deadline-label') + '.');
    $('acad-quote-note').textContent = parts.join(' ');
  }

  function updateBilling() { $('acad-billing-fields').hidden = !billing.checked; }

  function pick(id) {
    var opt = Array.prototype.find.call(sel.options, function (o) { return o.value === id; });
    if (opt && !opt.disabled) sel.value = id;
    updateQuote();
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-acad-pick]');
    if (a) pick(a.getAttribute('data-acad-pick'));
  });
  sel.addEventListener('change', updateQuote);
  count.addEventListener('input', updateQuote);
  billing.addEventListener('change', updateBilling);
  updateBilling();
  updateQuote();

  function field(name) { return form.elements.namedItem(name); }

  function clearErrors() {
    errorBox.hidden = true;
    errorBox.textContent = '';
    Array.prototype.forEach.call(form.querySelectorAll('[aria-invalid]'), function (el) {
      el.removeAttribute('aria-invalid');
      el.removeAttribute('aria-describedby');
    });
    Array.prototype.forEach.call(form.querySelectorAll('.acad-err'), function (el) { el.remove(); });
  }

  function showErrors(errors) {
    var ids = Object.keys(errors);
    var list = document.createElement('ul');
    ids.forEach(function (name) {
      var el = field(name);
      var li = document.createElement('li');
      if (el && el.id) {
        el.setAttribute('aria-invalid', 'true');
        var msg = document.createElement('p');
        msg.className = 'acad-err';
        msg.id = el.id + '-err';
        msg.textContent = errors[name];
        (el.closest('.acad-field, .acad-check') || el.parentElement).appendChild(msg);
        el.setAttribute('aria-describedby', msg.id);
        var a = document.createElement('a');
        a.href = '#' + el.id;
        a.textContent = errors[name];
        li.appendChild(a);
      } else {
        li.textContent = errors[name];
      }
      list.appendChild(li);
    });
    var p = document.createElement('p');
    var strong = document.createElement('strong');
    strong.textContent = 'Please correct ' + (ids.length === 1 ? 'one field' : ids.length + ' fields') + ':';
    p.appendChild(strong);
    errorBox.replaceChildren(p, list);
    errorBox.hidden = false;
    errorBox.focus();
  }

  function showMessage(text) {
    var p = document.createElement('p');
    p.textContent = text;
    errorBox.replaceChildren(p);
    errorBox.hidden = false;
    errorBox.focus();
  }

  function clientValidate() {
    var errors = {};
    var v = function (n) { return ((field(n) || {}).value || '').trim(); };
    if (!v('session')) errors.session = 'Please choose a course from the list.';
    if (v('full_name').length < 2) errors.full_name = 'Please enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v('email'))) errors.email = 'Please enter a valid email address.';
    var n = parseInt(v('attendee_count'), 10);
    if (!isFinite(n) || n < 1 || n > MAX) errors.attendee_count = 'Number of participants must be between 1 and ' + MAX + '.';
    else if (n > 1) {
      var names = v('participant_names').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
      if (names.length !== n - 1) errors.participant_names = 'Please list the ' + (n - 1) + ' additional participant name(s), one per line.';
    }
    if (billing.checked && v('billing_name').length < 2) errors.billing_name = 'Please enter the name to invoice.';
    if (!$('acad-terms_accepted').checked) errors.terms_accepted = 'Please confirm you accept the registration terms and privacy notice.';
    return errors;
  }

  function showSuccess(d) {
    var title = sel.selectedOptions[0] ? sel.selectedOptions[0].textContent.trim() : '';
    $('acad-s-title').textContent = title;
    if (d.duplicate) {
      $('acad-s-ref').textContent = 'Sent by email';
      $('acad-s-status').textContent = 'Already registered';
      $('acad-s-fee').textContent = '—';
      $('acad-s-deadline').textContent = '—';
      $('acad-s-extra').textContent = d.message;
    } else {
      $('acad-s-ref').textContent = d.reference;
      $('acad-s-status').textContent = 'Payment pending';
      $('acad-s-fee').textContent = whole(Number(d.quoted_total)) + ' + tax';
      $('acad-s-deadline').textContent = d.payment_deadline;
      $('acad-s-extra').textContent = 'Total incl. 7% BBO/BAZV/BAVP: ' + fmt(Number(d.quoted_total_incl_tax)) + '. '
        + (d.early_bird_provisional ? 'The early-bird rate is provisional: it applies only if you are among the first 10 to pay, by ' + d.early_bird_deadline + '. ' : '')
        + 'We have emailed your reference and the bank-transfer details. Your seat is confirmed once your payment has been received.';
    }
    form.hidden = true;
    success.hidden = false;
    success.focus();
    success.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }

  $('acad-again').addEventListener('click', function () {
    success.hidden = true;
    form.hidden = false;
    sel.value = '';
    start();
    updateQuote();
    sel.focus();
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    clearErrors();
    var errors = clientValidate();
    if (Object.keys(errors).length) { showErrors(errors); return; }
    var body = {};
    new FormData(form).forEach(function (val, k) { body[k] = val; });
    submit.disabled = true;
    submit.querySelector('.t').textContent = 'SUBMITTING…';
    fetch(form.action, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(body),
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (d) {
        if (res.ok && d.ok) { showSuccess(d); return; }
        if (d.errors) showErrors(d.errors);
        else showMessage(d.error || 'Something went wrong. Please try again, or email info@axioma-corp.com.');
      });
    }).catch(function () {
      showMessage('We could not reach the server. Please check your connection and try again. Your details have not been lost.');
    }).then(function () {
      submit.disabled = false;
      submit.querySelector('.t').textContent = 'SUBMIT REGISTRATION';
    });
  });
})();
