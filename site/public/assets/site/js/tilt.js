(function () {
  if (window.__axTilt) return;
  window.__axTilt = true;
  function start() {
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (reduce || !fine) return;
    var cur = null, frame = 0, px = 0, py = 0;
    function apply() {
      frame = 0;
      if (!cur) return;
      var r = cur.getBoundingClientRect();
      var dx = Math.max(-1, Math.min(1, (px - r.left) / r.width * 2 - 1));
      var dy = Math.max(-1, Math.min(1, (py - r.top) / r.height * 2 - 1));
      var a = parseFloat(cur.getAttribute("data-ax-tilt")) || 6;
      cur.style.transform = "perspective(1100px) rotateX(" + (-dy * a).toFixed(2) + "deg) rotateY(" + (dx * a).toFixed(2) + "deg) translateZ(10px)";
      cur.style.boxShadow = (-dx * 16).toFixed(1) + "px " + (-dy * 16).toFixed(1) + "px 44px rgba(0,0,0,0.6), inset " + (dx * 1.5).toFixed(2) + "px " + (dy * 1.5).toFixed(2) + "px 0 rgba(120,175,255,0.55)";
    }
    function reset(el) {
      el.style.transition = "transform 0.5s cubic-bezier(.2,.8,.2,1), box-shadow 0.5s ease, background 0.25s";
      el.style.transform = "";
      el.style.boxShadow = "";
      el.style.zIndex = "";
      el.style.willChange = "";
    }
    function enter(el) {
      if (cur) reset(cur);
      cur = el;
      if (!el.style.position) el.style.position = "relative";
      el.style.zIndex = "3";
      el.style.willChange = "transform";
      el.style.transformStyle = "preserve-3d";
      el.style.transition = "transform 0.18s ease-out, box-shadow 0.18s ease-out, background 0.25s";
      setTimeout(function () { if (cur === el) el.style.transition = "box-shadow 0.12s linear, background 0.25s"; }, 190);
    }
    document.addEventListener("pointermove", function (e) {
      px = e.clientX; py = e.clientY;
      var el = e.target && e.target.closest ? e.target.closest("[data-ax-tilt]") : null;
      if (!el) { if (cur) { reset(cur); cur = null; } return; }
      if (el !== cur) enter(el);
      if (!frame) frame = requestAnimationFrame(apply);
    }, { passive: true });
    var leave = function () { if (cur) { reset(cur); cur = null; } };
    document.addEventListener("pointerleave", leave);
    window.addEventListener("blur", leave);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
