(function () {
  if (window.__axSensorCursor) return;
  window.__axSensorCursor = true;

  if (!window.matchMedia || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  const ACCENT = '#78AFFF';
  let reticle, hLine, vLine, ring, coords, lockLabel;
  let target = { x: 0, y: 0 };
  const pos = { x: 0, y: 0 };
  let active = null;
  let raf = null;
  let locked = false;

  function build() {
    reticle = document.createElement('div');
    reticle.setAttribute('aria-hidden', 'true');
    reticle.style.cssText = [
      'position:fixed', 'left:0', 'top:0', 'width:0', 'height:0',
      'pointer-events:none', 'z-index:2147482000', 'opacity:0',
      'transition:opacity .16s ease', 'will-change:transform',
      'font-family:"JetBrains Mono",ui-monospace,monospace'
    ].join(';');

    const mk = (css) => { const d = document.createElement('div'); d.style.cssText = css; reticle.appendChild(d); return d; };

    // crosshair arms with a gap at centre
    hLine = mk('position:absolute;left:-34px;top:-0.5px;width:68px;height:1px;background:linear-gradient(90deg,' + ACCENT + ' 0 26%,transparent 26% 74%,' + ACCENT + ' 74% 100%);opacity:.9');
    vLine = mk('position:absolute;top:-34px;left:-0.5px;height:68px;width:1px;background:linear-gradient(180deg,' + ACCENT + ' 0 26%,transparent 26% 74%,' + ACCENT + ' 74% 100%);opacity:.9');

    ring = mk('position:absolute;left:-13px;top:-13px;width:26px;height:26px;border:1px solid ' + ACCENT + ';border-radius:50%;opacity:.75;transition:transform .18s ease,border-color .18s ease,opacity .18s ease');
    mk('position:absolute;left:-1.5px;top:-1.5px;width:3px;height:3px;background:' + ACCENT);

    // corner brackets
    const B = 'position:absolute;width:9px;height:9px;';
    mk(B + 'left:-25px;top:-25px;border-left:1px solid ' + ACCENT + ';border-top:1px solid ' + ACCENT);
    mk(B + 'right:-25px;top:-25px;border-right:1px solid ' + ACCENT + ';border-top:1px solid ' + ACCENT + ';left:16px');
    mk(B + 'left:-25px;bottom:-25px;border-left:1px solid ' + ACCENT + ';border-bottom:1px solid ' + ACCENT + ';top:16px');
    mk(B + 'left:16px;top:16px;border-right:1px solid ' + ACCENT + ';border-bottom:1px solid ' + ACCENT);

    coords = mk('position:absolute;left:32px;top:14px;white-space:nowrap;font-size:9px;letter-spacing:.16em;color:' + ACCENT + ';text-shadow:0 1px 4px rgba(0,0,0,.9)');
    lockLabel = mk('position:absolute;left:32px;top:-24px;white-space:nowrap;font-size:9px;letter-spacing:.2em;color:' + ACCENT + ';text-shadow:0 1px 4px rgba(0,0,0,.9)');
    lockLabel.textContent = 'TRACKING';

    document.body.appendChild(reticle);
  }

  function tick() {
    pos.x += (target.x - pos.x) * 0.35;
    pos.y += (target.y - pos.y) * 0.35;
    reticle.style.transform = 'translate3d(' + pos.x.toFixed(1) + 'px,' + pos.y.toFixed(1) + 'px,0)';
    raf = requestAnimationFrame(tick);
  }

  function enter(panel) {
    if (active === panel) return;
    active = panel;
    panel.style.cursor = 'none';
    reticle.style.opacity = '1';
    if (!raf) { pos.x = target.x; pos.y = target.y; raf = requestAnimationFrame(tick); }
  }

  function leave() {
    if (!active) return;
    active.style.cursor = '';
    active = null;
    reticle.style.opacity = '0';
    setLock(false);
    if (raf) { cancelAnimationFrame(raf); raf = null; }
  }

  function setLock(on) {
    if (locked === on) return;
    locked = on;
    ring.style.transform = on ? 'scale(0.62)' : 'scale(1)';
    ring.style.borderColor = on ? '#49E670' : ACCENT;
    lockLabel.textContent = on ? 'LOCKED' : 'TRACKING';
    lockLabel.style.color = on ? '#49E670' : ACCENT;
    coords.style.color = on ? '#49E670' : ACCENT;
  }

  function panelUnder(el) {
    let node = el;
    while (node && node !== document.body) {
      if (node.dataset && node.dataset.axSensor === '1') return node;
      node = node.parentElement;
    }
    return null;
  }

  function onMove(e) {
    target.x = e.clientX;
    target.y = e.clientY;
    const panel = panelUnder(e.target);
    if (!panel) { leave(); return; }
    enter(panel);
    const r = panel.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * 100;
    const py = ((e.clientY - r.top) / r.height) * 100;
    coords.textContent = 'X ' + px.toFixed(1) + '  Y ' + py.toFixed(1);
  }

  function mark() {
    // The duotone plates are identified by their colour-blend tint overlay.
    document.querySelectorAll('div').forEach((el) => {
      if (el.style && el.style.mixBlendMode === 'color') {
        const parent = el.parentElement;
        if (parent && parent.dataset.axSensor !== '1') {
          parent.dataset.axSensor = '1';
          if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
        }
      }
    });
  }

  function init() {
    if (!document.body) return;
    build();
    mark();
    document.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('mousedown', () => { if (active) setLock(true); });
    document.addEventListener('mouseup', () => setLock(false));
    document.addEventListener('mouseleave', leave);
    window.addEventListener('blur', leave);
    // Re-scan as the page streams / re-renders.
    const mo = new MutationObserver(() => mark());
    mo.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(mark, 600);
    setTimeout(mark, 2000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
