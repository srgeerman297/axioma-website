// AXIOMA Intelligence pages: sign-up form (with personal invitation links), confirm and unsubscribe.
(() => {
  const $ = (id) => document.getElementById(id);
  const mode = document.body.dataset.mode;
  const params = new URLSearchParams(location.search);
  // Keep tokens out of the address bar, history and any later referrer.
  if (location.search) history.replaceState(null, '', location.pathname + location.hash);

  async function post(url, body) {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || 'Something went wrong. Please try again or email info@axioma-corp.com.');
    return data;
  }
  const showError = (box, msg) => { box.textContent = msg; box.hidden = false; box.focus?.(); };

  if (mode === 'signup') {
    const form = $('intel-form');
    const err = $('intel-error');
    const submit = $('intel-submit');
    const startedAt = Date.now();
    const invite = params.get('i') || '';

    if (invite) {
      fetch(`/api/intelligence/invite?t=${encodeURIComponent(invite)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!d?.ok) return;
          const name = d.first_name ? `${d.first_name}, you` : 'You';
          $('intel-invite').textContent = `${name} were personally invited. Tick the box and press the button to join.`;
          $('intel-invite').hidden = false;
          $('join-title').textContent = 'Join AXIOMA Intelligence';
          $('intel-note').hidden = true;
          if (d.first_name) form.first_name.value = d.first_name;
          form.email.value = d.email;
          submit.textContent = 'YES, SEND ME AXIOMA INTELLIGENCE';
        })
        .catch(() => {});
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.hidden = true;
      for (const f of [form.first_name, form.email]) f.removeAttribute('aria-invalid');
      if (!form.first_name.value.trim()) { form.first_name.setAttribute('aria-invalid', 'true'); return showError(err, 'Add your first name.'); }
      if (!form.email.checkValidity() || !form.email.value.trim()) { form.email.setAttribute('aria-invalid', 'true'); return showError(err, 'Enter a valid email address.'); }
      if (!form.consent.checked) return showError(err, 'Tick the box to confirm you would like to receive AXIOMA Intelligence.');

      submit.disabled = true;
      try {
        const d = await post('/api/intelligence/subscribe', {
          first_name: form.first_name.value, email: form.email.value, consent: form.consent.checked,
          website: form.website.value, started_at: startedAt, invite,
        });
        if (d.state === 'subscribed' || d.state === 'already') {
          $('intel-done-kicker').textContent = 'YOU ARE ON THE LIST';
          $('intel-done-title').textContent = d.state === 'already' ? 'You are already subscribed' : 'Thank you, you are subscribed';
          $('intel-done-text').textContent = 'AXIOMA Intelligence arrives on the second Monday of each month, starting with the January 2027 edition. We have sent you a short confirmation email.';
          if (d.state === 'already') $('intel-done-text').textContent = 'Nothing else to do. The next edition will reach you on the second Monday of the month.';
        }
        form.hidden = true;
        $('intel-done').hidden = false;
        $('intel-done').focus();
      } catch (ex) {
        showError(err, ex.message);
      } finally {
        submit.disabled = false;
      }
    });
    return;
  }

  // confirm / unsubscribe pages
  const btn = $('act-btn');
  const err = $('act-error');
  const token = mode === 'confirm' ? params.get('t') : params.get('u');
  if (!token) {
    btn.hidden = true;
    showError(err, 'This link is incomplete. Please open it again from the email, or email info@axioma-corp.com.');
    return;
  }
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    err.hidden = true;
    try {
      if (mode === 'confirm') {
        const d = await post('/api/intelligence/confirm', { t: token });
        $('act-title').textContent = d.state === 'already' ? 'You are already subscribed.' : 'You are subscribed.';
        $('act-text').textContent = 'AXIOMA Intelligence arrives on the second Monday of each month, starting with the January 2027 edition. Thank you.';
      } else {
        await post('/api/intelligence/unsubscribe', { u: token });
        $('act-title').textContent = 'You are unsubscribed.';
        $('act-text').textContent = 'You will not receive AXIOMA Intelligence any more. Changed your mind? You can subscribe again at axioma-corp.com/intelligence.';
      }
      btn.hidden = true;
    } catch (ex) {
      showError(err, ex.message);
      btn.disabled = false;
    }
  });
})();
