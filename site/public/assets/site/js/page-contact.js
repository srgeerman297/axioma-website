// Contact page enquiry form: posts to /api/contact (functions/api/contact.js), same states and
// wording as the original design-tool form, with a pre-filled email as fallback.
(function () {
  const form = document.querySelector('[data-contact="form"]');
  if (!form) return;
  const button = form.querySelector('[data-contact="submit"]');
  const note = form.querySelector('[data-contact="note"]');
  const sentBox = form.querySelector('[data-contact="sent"]');
  const fallback = form.querySelector('[data-contact="fallback"]');
  const startedAt = Date.now();
  const FALLBACK_MSG = 'COULD NOT SEND. EMAIL INFO@AXIOMA-CORP.COM DIRECTLY.';
  const LABELS = { idle: 'SEND INQUIRY →', sending: 'SENDING…', sent: 'SEND ANOTHER →', error: 'TRY AGAIN →' };
  const NOTES = { idle: 'WE REPLY WITHIN ONE BUSINESS DAY.', sending: 'TRANSMITTING…', sent: 'RECEIVED — WE WILL BE IN TOUCH.' };
  const COLORS = { error: '#FF8A7A', sent: '#78AFFF' };
  let status = 'idle';

  const values = () => Object.fromEntries(new FormData(form).entries());

  function mailto(v) {
    const subject = 'Website inquiry — ' + ((v.organization || '').trim() || (v.name || '').trim() || 'AXIOMA');
    const body = 'Name: ' + (v.name || '') + '\nOrganization: ' + (v.organization || '') + '\nEmail: ' + (v.email || '') +
      '\nPhone: ' + (v.phone || '') + '\nService: ' + (v.service || '') + '\nIsland: ' + (v.island || '') + '\n\n' + (v.message || '');
    return 'mailto:info@axioma-corp.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  }

  function show(next, message) {
    status = next;
    const busy = next === 'sending';
    button.textContent = LABELS[next];
    button.disabled = busy;
    button.style.background = busy ? '#3C4250' : '#EDEEF0';
    button.style.color = busy ? '#8B93A0' : '#06070A';
    button.style.cursor = busy ? 'wait' : 'pointer';
    note.textContent = next === 'error' ? message : NOTES[next];
    note.style.color = COLORS[next] || '#5E646E';
    sentBox.hidden = next !== 'sent';
    fallback.hidden = next !== 'error';
    if (next === 'error') fallback.href = mailto(values());
  }

  form.addEventListener('input', () => { if (status !== 'idle' && status !== 'sending') show('idle'); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (status === 'sending') return;
    const v = values();
    if (!(v.name || '').trim() || !(v.message || '').trim()) return show('error', 'ADD YOUR NAME AND A MESSAGE.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((v.email || '').trim())) return show('error', 'ENTER A VALID EMAIL ADDRESS.');
    show('sending');
    let message = FALLBACK_MSG;
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ ...v, started_at: startedAt }),
      });
      const data = await res.json().catch(() => ({}));
      if (data && data.error) message = String(data.error).toUpperCase().slice(0, 140);
      if (!res.ok || !data || data.ok !== true) throw new Error(message);
      form.reset();
      show('sent');
    } catch (err) {
      show('error', message);
    }
  });
})();
