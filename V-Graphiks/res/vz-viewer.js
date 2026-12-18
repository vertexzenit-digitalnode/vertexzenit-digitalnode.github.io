/* V-Graphiks: a menu that unfolds each series and one piece, whole, beside it.
   Arrows or swipe move through all the pieces in order, from one series to the next.
   A click on the piece shows it on the full screen; Esc or the close button returns.
   On phones the menu opens in a sheet. The address keeps the piece (#Series/3), so it can be linked.
   A new piece or series only needs its markup in index.html. */
(function () {
  'use strict';
  var root = document.documentElement;
  if (!root.classList.contains('vg-js')) return; // the contact sheet stays and its links open the image files

  function $(q, r) { return (r || document).querySelector(q); }
  function all(q, r) { return Array.prototype.slice.call((r || document).querySelectorAll(q)); }

  var main = $('.vg-main'), menu = $('.vg-menu'), rows = all('.vg-row', menu), cells = all('.vg-cell', menu);
  var frame = $('.vg-frame'), piece = $('.vg-open'), img = $('img', piece);
  var name = $('.vg-c-name'), count = $('.vg-c-count');
  var pick = $('.vg-pick'), sheet = $('.vg-sheet');
  var full = $('.vg-viewer'), fullImg = $('.vg-image', full);
  var cur = -1, turn = 0;

  function data(c, k) { return c.getAttribute('data-' + k); }

  /* the menu: each series name becomes a button */
  rows.forEach(function (row) {
    var own = all('.vg-cell', row), h = $('h2', row), b = document.createElement('button'), n = document.createElement('span');
    b.type = 'button'; b.className = 'vg-s'; b.textContent = data(own[0], 'series');
    n.textContent = own.length; b.appendChild(n);
    b.setAttribute('aria-expanded', 'false');
    h.textContent = ''; h.appendChild(b);
    b.addEventListener('click', function () {
      if (row.classList.contains('is-here')) unfold(row.classList.contains('is-open') ? null : row);
      else show(cells.indexOf(own[0]));
    });
  });

  function unfold(row) {
    rows.forEach(function (r) {
      r.classList.toggle('is-open', r === row);
      $('.vg-s', r).setAttribute('aria-expanded', String(r === row));
    });
  }

  /* the piece fills the room there is, in its own proportions */
  function fit() {
    var c = cells[cur], w = +data(c, 'w'), h = +data(c, 'h');
    var k = Math.min(frame.clientWidth / w, frame.clientHeight / h, 1.25);
    if (!(k > 0)) return 0;
    piece.style.width = Math.floor(w * k) + 'px'; piece.style.height = Math.floor(h * k) + 'px';
    return Math.floor(w * k);
  }

  function load(c, width) {
    var p = new Image();
    p.sizes = width + 'px'; p.srcset = data(c, 'srcset'); p.src = c.getAttribute('href');
    return p;
  }

  function show(i, still) {
    i = (i + cells.length) % cells.length;
    if (i === cur) return;
    cur = i;
    var c = cells[cur], row = c.closest('.vg-row'), mine = ++turn, series = data(c, 'series'), title = data(c, 'title');
    var place = data(c, 'n') + ' / ' + data(c, 'of'), alt = $('img', c).alt;

    rows.forEach(function (r) { r.classList.toggle('is-here', r === row); });
    unfold(row);
    cells.forEach(function (o) { if (o === c) o.setAttribute('aria-current', 'true'); else o.removeAttribute('aria-current'); });
    name.textContent = title || series;
    count.textContent = (title ? series + ' · ' : '') + place;
    $('span', pick).textContent = 'Series: ' + series;
    piece.setAttribute('aria-label', 'See on the full screen: ' + alt);
    if (!still) history.replaceState(null, '', '#' + data(c, 'key'));

    piece.classList.add('is-changing');
    var width = Math.min(frame.clientWidth, frame.clientHeight * data(c, 'w') / data(c, 'h')) || 800;
    var next = load(c, Math.ceil(width));
    function put() {
      if (mine !== turn) return; // another piece was chosen meanwhile
      fit();
      img.sizes = next.sizes; img.srcset = next.srcset; img.src = next.src; img.alt = alt;
      piece.classList.remove('is-changing');
      load(cells[(cur + 1) % cells.length], Math.ceil(width)); // warm the next one
    }
    next.onload = next.onerror = put;

    if (full.open) showFull();
    setTimeout(function () { if (mine === turn) reveal(row); }, 420); // once unfolded
  }

  /* keep the open series in sight when the menu is taller than its room */
  function reveal(row) {
    var m = menu.getBoundingClientRect(), r = row.getBoundingClientRect();
    if (r.top < m.top || r.height > m.height) menu.scrollTop += r.top - m.top;
    else if (r.bottom > m.bottom) menu.scrollTop += r.bottom - m.bottom;
  }

  /* full screen */
  function showFull() {
    var c = cells[cur];
    fullImg.removeAttribute('src');
    fullImg.srcset = data(c, 'srcset'); fullImg.sizes = '(max-width: 800px) 100vw, 80vw';
    fullImg.src = c.getAttribute('href'); fullImg.alt = $('img', c).alt;
    fullImg.width = +data(c, 'w'); fullImg.height = +data(c, 'h');
    $('.vg-v-series', full).textContent = data(c, 'title') ? data(c, 'series') : '';
    $('.vg-v-title', full).textContent = data(c, 'title') || data(c, 'series');
    $('.vg-v-count', full).textContent = data(c, 'n') + ' / ' + data(c, 'of');
  }
  piece.addEventListener('click', function () {
    if (swiped) { swiped = false; return; }
    showFull(); full.showModal(); root.classList.add('vg-locked');
  });
  full.addEventListener('close', function () { root.classList.remove('vg-locked'); piece.focus(); });
  full.addEventListener('click', function (e) { if (e.target === full || e.target.classList.contains('vg-stage')) full.close(); });
  $('.vg-close', full).addEventListener('click', function () { full.close(); });
  $('.vg-prev', full).addEventListener('click', function () { show(cur - 1); });
  $('.vg-next', full).addEventListener('click', function () { show(cur + 1); });

  /* phones: the menu moves into the sheet while it is open */
  var side = menu.parentNode;
  pick.addEventListener('click', function () { sheet.appendChild(menu); sheet.showModal(); reveal(rows.filter(function (r) { return r.classList.contains('is-here'); })[0]); });
  sheet.addEventListener('close', function () { side.appendChild(menu); });
  sheet.addEventListener('click', function (e) { if (e.target === sheet) sheet.close(); });
  $('.vg-sheet-top button', sheet).addEventListener('click', function () { sheet.close(); });
  matchMedia('(min-width: 768px)').addEventListener('change', function (e) { if (e.matches && sheet.open) sheet.close(); });

  cells.forEach(function (c, i) {
    c.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
      e.preventDefault(); show(i);
      if (sheet.open) sheet.close();
    });
  });
  all('.vg-arrows button').forEach(function (b) { b.addEventListener('click', function () { show(cur + +data(b, 'step')); }); });
  document.addEventListener('keydown', function (e) {
    if (sheet.open || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(cur - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); show(cur + 1); }
  });

  var sx = null, swiped = false;
  [frame, fullImg].forEach(function (el) {
    el.addEventListener('pointerdown', function (e) { sx = e.clientX; swiped = false; });
    el.addEventListener('pointercancel', function () { sx = null; });
    el.addEventListener('pointerup', function (e) {
      if (sx === null) return;
      var dx = e.clientX - sx; sx = null;
      if (Math.abs(dx) > 40) { swiped = el === frame; show(cur + (dx < 0 ? 1 : -1)); }
    });
  });

  /* the address: #Series/3, or just the series */
  function fromAddress() {
    var h = '';
    try { h = decodeURIComponent(location.hash.slice(1)).toLowerCase(); } catch (e) { /* not an address of ours */ }
    for (var i = 0; h && i < cells.length; i++) {
      var k = data(cells[i], 'key').toLowerCase();
      if (k === h || k === h + '/1') return i;
    }
    return -1;
  }
  addEventListener('hashchange', function () { var i = fromAddress(); if (i >= 0) show(i); });

  var first = fromAddress();
  if (first < 0) first = Math.max(0, cells.findIndex(function (c) { return data(c, 'key') === data(main, 'start'); }));
  show(first, true);
  new ResizeObserver(function () { var w = fit(); if (w && img.srcset) img.sizes = w + 'px'; }).observe(frame);
})();
