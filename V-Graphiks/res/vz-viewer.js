/* V-Graphiks viewer: opens any piece of the contact sheet large, in its real proportions.
   Arrows or swipe move through all pieces in order; Esc or the close button returns to the sheet.
   The address keeps the piece (#Series/3) so a piece can be linked directly. */
(function () {
  'use strict';
  var cells = Array.prototype.slice.call(document.querySelectorAll('.vg-cell'));
  var dlg = document.querySelector('.vg-viewer');
  if (!cells.length || !dlg || typeof dlg.showModal !== 'function') return; // links still open the image file

  var img = dlg.querySelector('.vg-image');
  var cap = { series: dlg.querySelector('.vg-v-series'), title: dlg.querySelector('.vg-v-title'), count: dlg.querySelector('.vg-v-count') };
  var cur = -1, opener = null;

  function show(i) {
    cur = (i + cells.length) % cells.length;
    var c = cells[cur];
    img.removeAttribute('src');
    img.setAttribute('srcset', c.getAttribute('data-srcset'));
    img.setAttribute('sizes', '(max-width: 800px) 100vw, 80vw');
    img.src = c.getAttribute('href');
    img.alt = c.getAttribute('data-title') + ', ' + c.getAttribute('data-series');
    img.width = +c.getAttribute('data-w'); img.height = +c.getAttribute('data-h');
    cap.series.textContent = c.getAttribute('data-series');
    cap.title.textContent = c.getAttribute('data-title');
    cap.count.textContent = c.getAttribute('data-n') + ' / ' + c.getAttribute('data-of');
    history.replaceState(null, '', '#' + c.getAttribute('data-key'));
    // warm the neighbours
    [cur - 1, cur + 1].forEach(function (k) { var n = cells[(k + cells.length) % cells.length], p = new Image(); p.srcset = n.getAttribute('data-srcset'); p.sizes = '80vw'; });
  }
  function open(i, from) {
    opener = from || cells[i];
    show(i);
    if (!dlg.open) dlg.showModal();
    document.documentElement.classList.add('vg-locked');
  }
  function close() {
    if (dlg.open) dlg.close();
  }
  dlg.addEventListener('close', function () {
    document.documentElement.classList.remove('vg-locked');
    history.replaceState(null, '', location.pathname + location.search);
    if (opener) opener.focus();
  });

  cells.forEach(function (c, i) {
    c.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
      e.preventDefault(); open(i, c);
    });
  });
  dlg.querySelector('.vg-prev').addEventListener('click', function () { show(cur - 1); });
  dlg.querySelector('.vg-next').addEventListener('click', function () { show(cur + 1); });
  dlg.querySelector('.vg-close').addEventListener('click', close);
  dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.classList.contains('vg-stage')) close(); });
  dlg.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(cur - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); show(cur + 1); }
  });

  var sx = null;
  img.addEventListener('pointerdown', function (e) { sx = e.clientX; });
  img.addEventListener('pointerup', function (e) {
    if (sx === null) return;
    var dx = e.clientX - sx; sx = null;
    if (Math.abs(dx) > 40) show(cur + (dx < 0 ? 1 : -1));
  });

  // deep link: #Series/3
  var h = decodeURIComponent(location.hash.slice(1));
  if (h) {
    for (var i = 0; i < cells.length; i++) if (cells[i].getAttribute('data-key') === h) { open(i); break; }
  }
})();
