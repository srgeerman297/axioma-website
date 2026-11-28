(function () {
  if (window.__axHud) return;
  window.__axHud = true;

  const ACCENT = '#4D8BFF', NODE = '#78AFFF';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ---------------------------------------------------------- page wipe */
  function wipe() {
    const el = document.createElement('div');
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText = 'position:fixed;inset:0;z-index:2147483600;pointer-events:none;background:#06070A;' +
      'clip-path:inset(0 0 100% 0);transition:clip-path .42s cubic-bezier(.7,0,.3,1)';
    const scan = document.createElement('div');
    scan.style.cssText = 'position:absolute;left:0;right:0;height:2px;background:linear-gradient(90deg,transparent,' +
      NODE + ',transparent);box-shadow:0 0 22px ' + NODE + ';top:0;transition:top .42s cubic-bezier(.7,0,.3,1)';
    el.appendChild(scan);
    document.body.appendChild(el);
    return { el, scan };
  }

  function playIn() {
    if (reduce) return;
    const { el, scan } = wipe();
    el.style.clipPath = 'inset(0 0 0 0)';
    scan.style.top = '100%';
    requestAnimationFrame(() => {
      el.style.transition = 'clip-path .5s cubic-bezier(.7,0,.3,1)';
      scan.style.transition = 'top .5s cubic-bezier(.7,0,.3,1)';
      requestAnimationFrame(() => {
        el.style.clipPath = 'inset(100% 0 0 0)';
        scan.style.top = '0%';
      });
    });
    setTimeout(() => el.remove(), 700);
  }

  function playOut(href) {
    if (reduce) { location.href = href; return; }
    const { el, scan } = wipe();
    requestAnimationFrame(() => { el.style.clipPath = 'inset(0 0 0 0)'; scan.style.top = '100%'; });
    setTimeout(() => { location.href = href; }, 400);
  }

  function isInternal(a) {
    if (!a || !a.href || a.target === '_blank' || a.hasAttribute('download')) return false;
    if (a.origin !== location.origin) return false;
    const url = new URL(a.href);
    if (url.pathname === location.pathname) return false;      // same page anchor
    return /\.html?$/.test(url.pathname) || url.pathname.endsWith('/');
  }

  document.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    const a = e.target.closest && e.target.closest('a');
    if (!isInternal(a)) return;
    e.preventDefault();
    playOut(a.href);
  });

  /* ------------------------------------------------------ scroll spine */
  let spine, dots = [], sections = [];

  function buildSpine() {
    sections = [...document.querySelectorAll('body section')].filter(s => s.offsetHeight > 160);
    if (sections.length < 3 || innerWidth < 860) return;

    spine = document.createElement('nav');
    spine.setAttribute('aria-label', 'Section index');
    spine.style.cssText = 'position:fixed;left:10px;top:50%;transform:translateY(-50%);z-index:60;' +
      'display:flex;flex-direction:column;gap:12px;align-items:flex-start;' +
      'font-family:"JetBrains Mono",ui-monospace,monospace';

    sections.forEach((s, i) => {
      const label = (s.querySelector('h1,h2') || {}).textContent || '';
      const row = document.createElement('a');
      row.href = '#';
      row.style.cssText = 'display:flex;align-items:center;gap:9px;text-decoration:none;opacity:.42;transition:opacity .25s';
      row.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        scrollTo({ top: s.getBoundingClientRect().top + scrollY - 70, behavior: reduce ? 'auto' : 'smooth' });
      });

      const tick = document.createElement('span');
      tick.style.cssText = 'display:block;width:16px;height:1px;background:' + NODE + ';transition:width .25s,background .25s';

      const meta = document.createElement('span');
      meta.style.cssText = 'display:flex;align-items:center;gap:8px;max-width:0;overflow:hidden;' +
        'white-space:nowrap;opacity:0;transition:max-width .3s,opacity .3s';

      const num = document.createElement('span');
      num.textContent = String(i + 1).padStart(2, '0');
      num.style.cssText = 'font-size:9px;letter-spacing:.14em;color:#EDEEF0';

      const name = document.createElement('span');
      name.textContent = label.replace(/\s+/g, ' ').trim().slice(0, 24);
      name.style.cssText = 'font-size:8.5px;letter-spacing:.14em;color:' + NODE;

      meta.append(num, name);
      row.append(tick, meta);

      const show = () => { meta.style.maxWidth = '210px'; meta.style.opacity = '1'; };
      const hide = () => { meta.style.maxWidth = '0'; meta.style.opacity = '0'; };
      row.addEventListener('mouseenter', show);
      row.addEventListener('mouseleave', hide);
      spine.addEventListener('mouseenter', show);
      spine.addEventListener('mouseleave', hide);

      spine.appendChild(row);
      dots.push({ row, tick });
    });

    document.body.appendChild(spine);
  }

  function updateSpine() {
    if (!spine) return;
    const mid = innerHeight * 0.38;
    let active = 0;
    sections.forEach((s, i) => { if (s.getBoundingClientRect().top <= mid) active = i; });
    dots.forEach((d, i) => {
      const on = i === active;
      d.row.style.opacity = on ? '1' : '.4';
      d.tick.style.width = on ? '26px' : '13px';
      d.tick.style.background = on ? '#EDEEF0' : NODE;
    });
  }

  /* --------------------------------------------- grid reacts to scroll */
  let grids = [];
  function findGrids() {
    grids = [...document.querySelectorAll('div')].filter(d =>
      d.style && typeof d.style.backgroundSize === 'string' && d.style.backgroundSize.indexOf('8.333vw') === 0);
    grids.forEach(g => { g.style.willChange = 'transform,opacity'; });
  }

  function updateGrids() {
    const y = scrollY;
    grids.forEach((g, i) => {
      const r = g.getBoundingClientRect();
      const p = 1 - Math.min(1, Math.max(0, (r.top + r.height) / (innerHeight + r.height)));
      g.style.transform = 'translate3d(' + (p * (i % 2 ? -26 : 26)).toFixed(1) + 'px,0,0)';
      g.style.opacity = String(0.28 + Math.abs(Math.sin(y / 900 + i)) * 0.34);
    });
  }

  /* ------------------------------------------ hover brackets on cards */
  const BRACKET_ID = '__axBrackets';

  function cardUnder(el) {
    let n = el;
    while (n && n !== document.body) {
      if (n.dataset && n.dataset.axCard === '1') return n;
      n = n.parentElement;
    }
    return null;
  }

  function markCards() {
    document.querySelectorAll('div').forEach(container => {
      const st = container.style;
      if (!st || st.gap !== '1px') return;
      if (!/grid|flex/.test(st.display || '')) return;
      [...container.children].forEach(child => {
        if (child.dataset.axCard === '1') return;
        if (child.offsetHeight < 70) return;
        child.dataset.axCard = '1';
        if (getComputedStyle(child).position === 'static') child.style.position = 'relative';
      });
    });
  }

  function addBrackets(card) {
    if (card.querySelector('#' + BRACKET_ID)) return;
    const box = document.createElement('div');
    box.id = BRACKET_ID;
    box.setAttribute('aria-hidden', 'true');
    box.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:3';
    const S = 13, OUT = 16, IN = 7;
    const corners = [
      ['top:%p%;left:%p%;border-top:1px solid ' + ACCENT + ';border-left:1px solid ' + ACCENT],
      ['top:%p%;right:%p%;border-top:1px solid ' + ACCENT + ';border-right:1px solid ' + ACCENT],
      ['bottom:%p%;left:%p%;border-bottom:1px solid ' + ACCENT + ';border-left:1px solid ' + ACCENT],
      ['bottom:%p%;right:%p%;border-bottom:1px solid ' + ACCENT + ';border-right:1px solid ' + ACCENT]
    ];
    const parts = corners.map(([css]) => {
      const d = document.createElement('div');
      d.dataset.css = css;
      d.style.cssText = 'position:absolute;width:' + S + 'px;height:' + S + 'px;opacity:0;' +
        'transition:opacity .22s ease,top .28s cubic-bezier(.2,.8,.3,1),bottom .28s cubic-bezier(.2,.8,.3,1),' +
        'left .28s cubic-bezier(.2,.8,.3,1),right .28s cubic-bezier(.2,.8,.3,1);' + css.replace(/%p%/g, OUT + 'px');
      box.appendChild(d);
      return d;
    });
    card.appendChild(box);
    requestAnimationFrame(() => parts.forEach(d => {
      d.style.opacity = '1';
      d.style.cssText = d.style.cssText.replace(new RegExp(OUT + 'px', 'g'), IN + 'px');
      d.style.opacity = '1';
    }));
  }

  function removeBrackets(card) {
    const box = card.querySelector('#' + BRACKET_ID);
    if (!box) return;
    [...box.children].forEach(d => { d.style.opacity = '0'; });
    setTimeout(() => box.remove(), 220);
  }

  let hovered = null;
  function onMove(e) {
    const card = cardUnder(e.target);
    if (card === hovered) return;
    if (hovered) removeBrackets(hovered);
    hovered = card;
    if (card) addBrackets(card);
  }

  /* ------------------------------------------------------- mobile nav */
  const MQ = 820;
  let navEl, navBtn, drawer, navOpen = false;

  function buildNav() {
    const header = document.querySelector('header');
    if (!header) return;
    navEl = header.querySelector('nav');
    if (!navEl || navEl.dataset.axNav === '1') return;
    navEl.dataset.axNav = '1';

    navBtn = document.createElement('button');
    navBtn.type = 'button';
    navBtn.setAttribute('aria-label', 'Menu');
    navBtn.style.cssText = 'display:none;align-items:center;gap:9px;padding:11px 16px;background:transparent;' +
      'border:1px solid rgba(255,255,255,0.24);color:#EDEEF0;cursor:pointer;min-height:44px;' +
      'font-family:"JetBrains Mono",ui-monospace,monospace;font-size:10px;letter-spacing:.16em';
    navBtn.innerHTML = '<span style="display:grid;gap:3px">' +
      '<span style="display:block;width:14px;height:1px;background:#EDEEF0"></span>' +
      '<span style="display:block;width:14px;height:1px;background:#EDEEF0"></span>' +
      '<span style="display:block;width:14px;height:1px;background:#EDEEF0"></span></span>MENU';
    navBtn.addEventListener('click', function (e) { e.stopPropagation(); toggleNav(!navOpen); });
    navEl.parentElement.appendChild(navBtn);

    drawer = document.createElement('div');
    drawer.style.cssText = 'position:fixed;inset:0;z-index:2147483200;background:rgba(6,7,10,0.97);' +
      'backdrop-filter:blur(10px);display:none;flex-direction:column;padding:84px 7vw 40px;overflow-y:auto';

    const close = document.createElement('button');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close menu');
    close.textContent = 'CLOSE \u2715';
    close.style.cssText = 'position:absolute;top:20px;right:7vw;background:transparent;border:1px solid rgba(255,255,255,0.24);' +
      'color:#EDEEF0;padding:12px 16px;min-height:44px;cursor:pointer;' +
      'font-family:"JetBrains Mono",ui-monospace,monospace;font-size:10px;letter-spacing:.16em';
    close.addEventListener('click', function (e) { e.stopPropagation(); toggleNav(false); });
    drawer.appendChild(close);

    [].slice.call(navEl.querySelectorAll('a')).forEach(function (a, i) {
      const row = document.createElement('a');
      row.href = a.getAttribute('href');
      const text = a.textContent.replace(/^\s*\d\d/, '').trim();
      row.innerHTML = '<span style="font-family:\'JetBrains Mono\',ui-monospace,monospace;font-size:10px;' +
        'letter-spacing:.16em;color:#4D8BFF;flex:none">' + String(i + 1).padStart(2, '0') + '</span>' +
        '<span style="font-size:23px;font-weight:500;letter-spacing:-.015em">' + text + '</span>';
      row.style.cssText = 'display:flex;align-items:baseline;gap:16px;min-height:58px;padding:14px 0;' +
        'text-decoration:none;color:#EDEEF0;border-bottom:1px solid rgba(255,255,255,0.1)';
      drawer.appendChild(row);
    });

    document.body.appendChild(drawer);
    syncNav();
  }

  function toggleNav(open) {
    navOpen = open;
    if (!drawer) return;
    drawer.style.display = open ? 'flex' : 'none';
    document.documentElement.style.overflow = open ? 'hidden' : '';
  }

  function syncNav() {
    if (!navEl || !navBtn) return;
    const narrow = innerWidth < MQ;
    navEl.style.display = narrow ? 'none' : 'flex';
    navBtn.style.display = narrow ? 'flex' : 'none';
    if (!narrow) toggleNav(false);
  }

  /* ------------------------------------------------------------- init */
  let ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { updateSpine(); if (!reduce) updateGrids(); ticking = false; });
  }

  function init() {
    playIn();
    findGrids();
    markCards();
    buildSpine();
    buildNav();
    updateSpine();
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', () => { updateSpine(); updateGrids(); syncNav(); }, { passive: true });
    if (fine) document.addEventListener('mousemove', onMove, { passive: true });
    const rescan = () => { findGrids(); markCards(); buildNav(); updateSpine(); };
    new MutationObserver(rescan).observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(rescan, 700);
    setTimeout(() => { rescan(); if (!spine) buildSpine(); }, 2200);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
