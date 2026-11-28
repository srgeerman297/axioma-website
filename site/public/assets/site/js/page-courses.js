// /courses: filter the 2027 Academy calendar by track. Without JavaScript every course stays listed.
(function () {
  var bar = document.querySelector('[data-acad-filter]');
  if (!bar) return;
  var items = Array.prototype.slice.call(document.querySelectorAll('.acad-item'));
  var buttons = Array.prototype.slice.call(bar.querySelectorAll('button[data-track]'));
  var count = bar.querySelector('[data-acad-count]');

  function show(track) {
    var shown = 0;
    items.forEach(function (li) {
      var match = track === 'all' || li.getAttribute('data-track') === track;
      li.hidden = !match;
      if (match) shown++;
    });
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-track') === track)); });
    if (count) count.textContent = shown + (shown === 1 ? ' SESSION' : ' SESSIONS') + ' SHOWN';
  }

  buttons.forEach(function (b) {
    b.addEventListener('click', function () { show(b.getAttribute('data-track')); });
  });
  bar.hidden = false;
  show('all');
})();
