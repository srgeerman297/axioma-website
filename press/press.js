// Press kit: mobile menu + copy-to-clipboard for boilerplate and bios.
(() => {
  const menuBtn = document.querySelector('.menu-btn');
  const nav = document.getElementById('site-nav');
  menuBtn?.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', String(open));
  });

  const textOf = (el) => [...el.querySelectorAll('p')].map((p) => p.textContent.trim()).join('\n\n') || el.textContent.trim();

  document.querySelectorAll('.copy-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = document.getElementById(btn.dataset.copy);
      if (!target) return;
      const text = textOf(target);
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const range = document.createRange();
        range.selectNodeContents(target);
        const sel = getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        btn.textContent = 'SELECTED · ⌘C';
        return;
      }
      btn.textContent = 'COPIED';
      btn.classList.add('done');
      setTimeout(() => { btn.textContent = 'COPY'; btn.classList.remove('done'); }, 1800);
    });
  });
})();
