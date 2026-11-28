(function () {
  if (window.__axPar) return;
  window.__axPar = true;
  function start() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var els = [].slice.call(document.querySelectorAll("[data-ax-par]"));
    if (!els.length) return;
    els.forEach(function (el) {
      var cs = getComputedStyle(el);
      if (cs.position === "absolute" && cs.top === "0px") { el.style.top = "-18%"; el.style.height = "136%"; }
      el.style.willChange = "transform";
    });
    var frame = 0;
    function update() {
      frame = 0;
      var vh = window.innerHeight;
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        var host = el.offsetParent || el.parentElement;
        var r = (host || el).getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) continue;
        var f = parseFloat(el.getAttribute("data-ax-par")) || 0.2;
        var mid = r.top + r.height / 2;
        var off = (vh / 2 - mid) * f;
        el.style.transform = "translate3d(0," + off.toFixed(1) + "px,0)";
      }
    }
    function onScroll() { if (!frame) frame = requestAnimationFrame(update); }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
