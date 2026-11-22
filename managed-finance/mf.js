// Managed Finance page: mobile menu toggle (same behaviour as the press kit).
(() => {
  const menuBtn = document.querySelector('.menu-btn');
  const nav = document.getElementById('site-nav');
  menuBtn?.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', String(open));
  });
})();
