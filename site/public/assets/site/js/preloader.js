(function () {
  if (window.__axPreload) return;
  window.__axPreload = true;
  // Homepage only (added by scripts/patch-preloader.mjs).
  if (!/^\/(index(\.html)?)?$/.test(location.pathname)) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;


  const MIN_MS = 900;      // never flash by faster than this
  const start = Date.now();
  let shown = 0, done = false;

  const veil = document.createElement('div');
  veil.id = 'ax-preload';
  veil.setAttribute('aria-hidden', 'true');
  veil.style.cssText = [
    'position:fixed', 'inset:0', 'z-index:2147483640', 'background:#000',
    'display:flex', 'flex-direction:column', 'align-items:center', 'justify-content:center',
    'gap:34px', 'opacity:1', 'transition:opacity .5s ease',
    'font-family:"JetBrains Mono",ui-monospace,monospace'
  ].join(';');

  const img = document.createElement('video');
  img.muted = true; img.loop = true; img.autoplay = true; img.playsInline = true;
  img.setAttribute('muted', ''); img.setAttribute('playsinline', '');
  img.src = '/assets/axioma-preloader.mp4';
  img.style.cssText = 'display:block;width:min(300px,52vw);height:auto;aspect-ratio:1/1;background:#000';

  const rail = document.createElement('div');
  rail.style.cssText = 'width:min(280px,58vw);display:flex;flex-direction:column;gap:11px';

  const track = document.createElement('div');
  track.style.cssText = 'position:relative;height:2px;background:rgba(120,175,255,0.18);overflow:hidden';

  const fill = document.createElement('div');
  fill.style.cssText = 'position:absolute;left:0;top:0;bottom:0;width:0%;' +
    'background:linear-gradient(90deg,#1E63FF,#78AFFF);box-shadow:0 0 12px rgba(120,175,255,.8);' +
    'transition:width .3s ease';
  track.appendChild(fill);

  const row = document.createElement('div');
  row.style.cssText = 'display:flex;justify-content:space-between;align-items:baseline;' +
    'font-size:9.5px;letter-spacing:.2em;color:#5E7CA8';

  const label = document.createElement('span');
  label.textContent = 'INITIALIZING';

  const pct = document.createElement('span');
  pct.textContent = '0%';
  pct.style.cssText = 'color:#78AFFF;font-size:11px;letter-spacing:.14em';

  row.append(label, pct);
  rail.append(track, row);
  veil.append(img, rail);

  function mount() {
    if (document.body) document.body.appendChild(veil);
    else requestAnimationFrame(mount);
  }
  mount();

  function realProgress() {
    const imgs = [...document.images].filter(i => i !== img && i.src);
    const loaded = imgs.filter(i => i.complete).length;
    const assetP = imgs.length ? loaded / imgs.length : (document.readyState === 'complete' ? 1 : 0.5);
    const readyP = document.readyState === 'complete' ? 1 : (document.readyState === 'interactive' ? 0.55 : 0.2);
    const timeP = Math.min(1, (Date.now() - start) / MIN_MS);
    return Math.min(0.985, (readyP * 0.45 + assetP * 0.4 + timeP * 0.15));
  }

  function paint(p) {
    shown = Math.max(shown, p);
    fill.style.width = (shown * 100).toFixed(1) + '%';
    pct.textContent = Math.round(shown * 100) + '%';
    if (shown >= 0.98) label.textContent = 'READY';
    else if (shown >= 0.6) label.textContent = 'LOADING ASSETS';
  }

  const timer = setInterval(() => { if (!done) paint(realProgress()); }, 110);

  function finish() {
    if (done) return;
    const wait = Math.max(0, MIN_MS - (Date.now() - start));
    setTimeout(() => {
      done = true;
      clearInterval(timer);
      paint(1);
      label.textContent = 'READY';
      setTimeout(() => {
        veil.style.opacity = '0';
        setTimeout(() => veil.remove(), 560);
      }, 260);
    }, wait);
  }

  if (document.readyState === 'complete') finish();
  else addEventListener('load', finish);
  setTimeout(finish, 4000); // hard ceiling so a stalled asset never traps the page
})();
