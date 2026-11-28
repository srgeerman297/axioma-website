// Homepage: card tilt and the 3D wireframe hero (three.js, self-hosted), taken from the original
// page component. Loaded with defer, so the DOM is ready.
(function () {
  const st = {};
  function initTilt() {
    if (st._tiltOn) return;
    st._tiltOn = true;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (reduce || !fine) return;
    let cur = null, frame = 0, px = 0, py = 0;
    const apply = () => {
      frame = 0;
      if (!cur) return;
      const r = cur.getBoundingClientRect();
      const dx = Math.max(-1, Math.min(1, (px - r.left) / r.width * 2 - 1));
      const dy = Math.max(-1, Math.min(1, (py - r.top) / r.height * 2 - 1));
      const a = parseFloat(cur.getAttribute("data-ax-tilt")) || 6;
      cur.style.transform = "perspective(1100px) rotateX(" + (-dy * a).toFixed(2) + "deg) rotateY(" + (dx * a).toFixed(2) + "deg) translateZ(10px)";
      cur.style.boxShadow = (-dx * 16).toFixed(1) + "px " + (-dy * 16).toFixed(1) + "px 44px rgba(0,0,0,0.6), inset " + (dx * 1.5).toFixed(2) + "px " + (dy * 1.5).toFixed(2) + "px 0 rgba(120,175,255,0.55)";
    };
    const enter = (e) => {
      const el = e.target.closest ? e.target.closest("[data-ax-tilt]") : null;
      if (!el || el === cur) return;
      if (cur) reset(cur);
      cur = el;
      el.style.position = el.style.position || "relative";
      el.style.zIndex = "3";
      el.style.willChange = "transform";
      el.style.transition = "transform 0.18s ease-out, box-shadow 0.18s ease-out, background 0.25s";
      setTimeout(() => { if (cur === el) el.style.transition = "box-shadow 0.12s linear, background 0.25s"; }, 190);
    };
    const reset = (el) => {
      el.style.transition = "transform 0.5s cubic-bezier(.2,.8,.2,1), box-shadow 0.5s ease, background 0.25s";
      el.style.transform = "";
      el.style.boxShadow = "";
      el.style.zIndex = "";
      el.style.willChange = "";
    };
    st._tiltMove = (e) => {
      px = e.clientX; py = e.clientY;
      const el = e.target.closest ? e.target.closest("[data-ax-tilt]") : null;
      if (!el) { if (cur) { reset(cur); cur = null; } return; }
      if (el !== cur) enter(e);
      if (!frame) frame = requestAnimationFrame(apply);
    };
    st._tiltLeave = () => { if (cur) { reset(cur); cur = null; } };
    document.addEventListener("pointermove", st._tiltMove, { passive: true });
    document.addEventListener("pointerleave", st._tiltLeave);
    window.addEventListener("blur", st._tiltLeave);
  }
  function initHero3D() {
    if (st._h3d) return;
    var cv = document.getElementById("axhero3d");
    if (!cv) return;
    if (!window.THREE) { st._h3dWait = setTimeout(() => initHero3D(), 200); return; }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var T = window.THREE;
    st._h3d = true;
    var sec = cv.parentElement;
    var probe = cv.getContext("webgl2") || cv.getContext("webgl") || cv.getContext("experimental-webgl");
    if (!probe) { cv.style.display = "none"; return; }
    var renderer;
    try {
      renderer = new T.WebGLRenderer({ canvas: cv, context: probe, antialias: true, alpha: true, powerPreference: "low-power" });
    } catch (err) {
      cv.style.display = "none";
      return;
    }
    renderer.domElement.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      if (st._h3dRaf) cancelAnimationFrame(st._h3dRaf);
      cv.style.opacity = "0";
    });
    var touch = !window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, touch ? 1.5 : 2));
    var scene = new T.Scene();
    var cam = new T.PerspectiveCamera(42, 1, 0.1, 100);
    cam.position.set(0, 0, 8.4);
    var group = new T.Group();
    scene.add(group);
    var geo = new T.IcosahedronGeometry(2.55, 1);
    group.add(new T.LineSegments(new T.WireframeGeometry(geo), new T.LineBasicMaterial({ color: 0x4D8BFF, transparent: true, opacity: 0.6 })));
    var inner = new T.IcosahedronGeometry(1.55, 0);
    group.add(new T.LineSegments(new T.WireframeGeometry(inner), new T.LineBasicMaterial({ color: 0x78AFFF, transparent: true, opacity: 0.3 })));
    var pts = new T.Points(geo, new T.PointsMaterial({ color: 0xBFD4FF, size: 0.045, transparent: true, opacity: 0.8 }));
    group.add(pts);
    group.rotation.set(0.4, 0.2, 0);
    var tx = 0, ty = 0, cx = 0, cy = 0, raf = 0, vis = true;
    var resize = () => {
      var w = sec.clientWidth, h = sec.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      var narrow = w < 900;
      group.position.set(narrow ? 0 : w > 1400 ? 2.3 : 1.7, narrow ? 0 : 0.2, 0);
      group.scale.setScalar(narrow ? 0.72 : 1);
      cam.updateProjectionMatrix();
    };
    st._h3dResize = resize;
    resize();
    window.addEventListener("resize", resize);
    st._h3dMove = (e) => {
      var r = sec.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * 0.5;
      ty = ((e.clientY - r.top) / r.height - 0.5) * 0.5;
    };
    window.addEventListener("pointermove", st._h3dMove, { passive: true });
    st._h3dVis = new IntersectionObserver((es) => { vis = es[0].isIntersecting; }, { threshold: 0 });
    st._h3dVis.observe(sec);
    var tick = () => {
      raf = requestAnimationFrame(tick);
      st._h3dRaf = raf;
      if (!vis || renderer.getContext().isContextLost()) return;
      if (touch) { var t = performance.now() / 1000; tx = Math.sin(t * 0.22) * 0.32; ty = Math.cos(t * 0.17) * 0.22; }
      cx += (tx - cx) * 0.045;
      cy += (ty - cy) * 0.045;
      group.rotation.y += 0.0016;
      group.rotation.x = 0.4 + cy * 0.8;
      group.rotation.z = cx * 0.28;
      cam.position.x = -cx * 1.1;
      cam.position.y = cy * 0.8;
      cam.lookAt(group.position.x * 0.35, 0, 0);
      renderer.render(scene, cam);
    };
    tick();
    requestAnimationFrame(() => { cv.style.opacity = "1"; });
  }
  initTilt();
  const three = document.createElement('script');
  three.src = '/assets/vendor/three-0.160.0.min.js';
  three.integrity = 'sha384-qOkzR5Ke/XkQxuGVJ9hpFEpDlcoLtWwVYhnJf06cLIZa2vaIptSqaubivErzmD5O';
  three.crossOrigin = 'anonymous';
  three.async = true;
  three.onload = initHero3D;
  document.head.appendChild(three);
})();
