/* V-Graphiks: a menu that unfolds each series and one piece, whole, beside it.
   Arrows or swipe move through all the pieces in order, from one series to the next.
   A click on the piece shows it on the full screen; Esc or the close button returns.
   Without an address of a piece the page opens with a collage made by chance (vz-collage.js): a cover, gone once a piece is chosen.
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
  var name = $('.vg-c-name'), count = $('.vg-c-count'), note = $('.vg-c-note');
  var pick = $('.vg-pick'), sheet = $('.vg-sheet');
  var full = $('.vg-viewer'), fullImg = $('.vg-image', full);
  var cur = -1, turn = 0, fullTurn = 0, calm = matchMedia('(prefers-reduced-motion: reduce)');

  function data(c, k) { return c.getAttribute('data-' + k); }

  /* the collage: fragments of the pieces. Pointing at one names its piece, a press opens it */
  var sheetOfChance = null, paper = null, again = null, used = 0, over = -1;
  function caption() {
    note.textContent = '';
    var c = over >= 0 && cells.filter(function (o) { return data(o, 'key') === sheetOfChance.key(over); })[0];
    name.textContent = c ? data(c, 'title') || data(c, 'series') : 'Collage';
    count.textContent = c ? (data(c, 'title') ? data(c, 'series') + ' · ' : '') + data(c, 'n') + ' / ' + data(c, 'of') : used ? 'made by chance from ' + used + ' pieces' : 'cutting…';
  }
  function point(i) { if (i === over || cur >= 0) return; over = i; sheetOfChance.lift(i); paper.style.cursor = i < 0 ? '' : 'pointer'; caption(); }
  function shuffle(still) {
    used = 0; over = -1; caption();
    sheetOfChance.make(calm.matches).then(function (made) { if (!made || cur >= 0) return; used = made.used.length; caption(); paper.setAttribute('aria-label', 'A collage made by chance from fragments of ' + used + ' of the pieces on this page'); });
  }
  function collage(still) {
    if (cur < 0 && !still) { shuffle(); return; }
    cur = -1; turn++; main.classList.add('is-collage'); piece.classList.remove('is-changing'); img.removeAttribute('src'); img.removeAttribute('srcset');
    rows.forEach(function (r) { r.classList.remove('is-here'); }); unfold(null);
    cells.forEach(function (o) { o.removeAttribute('aria-current'); });
    $('span', pick).textContent = 'Choose a series'; if (!still) history.replaceState(null, '', location.pathname + location.search);
    if (!still) { shuffle(); return; }
    var t0 = Date.now(); caption();
    (function ready() { if (cur >= 0) return; if (root.classList.contains('fx-hide') && Date.now() - t0 < 3000) setTimeout(ready, 60); else shuffle(); })(); // once the page has come together
  }
  function setUpCollage() {
    paper = document.createElement('canvas'); paper.className = 'vg-paper'; paper.setAttribute('role', 'img'); frame.appendChild(paper);
    again = document.createElement('button'); again.type = 'button'; again.className = 'vg-again'; again.textContent = 'Shuffle'; again.addEventListener('click', function () { shuffle(); });
    $('.vg-arrows').parentNode.insertBefore(again, $('.vg-arrows'));
    sheetOfChance = window.vzCollage(paper, cells.map(function (c) { return { key: data(c, 'key'), src: data(c, 'srcset').split(' ')[0], big: c.getAttribute('href'), words: (data(c, 'series') + ' ' + data(c, 'title')).split(/[^A-Za-zÀ-ÖØ-öø-ÿ’]+/).filter(Boolean) }; }));
    function under(e) { var r = paper.getBoundingClientRect(); return sheetOfChance.at(e.clientX - r.left, e.clientY - r.top); }
    paper.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') point(under(e)); });
    paper.addEventListener('pointerleave', function () { point(-1); });
    paper.addEventListener('click', function (e) {
      if (swiped) { swiped = false; return; }
      var i = under(e), k = i >= 0 && sheetOfChance.key(i); if (!k) return;
      show(cells.findIndex(function (c) { return data(c, 'key') === k; }));
    });
    var w = 0, h = 0, late = 0;
    new ResizeObserver(function () { if (cur >= 0 || (w === paper.clientWidth && h === paper.clientHeight)) return; var was = w; w = paper.clientWidth; h = paper.clientHeight; if (!was) return; clearTimeout(late); late = setTimeout(function () { point(-1); sheetOfChance.redraw(); }, 160); }).observe(frame);
  }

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
    if (cur < 0) return 0;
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

  /* from one piece to the next: the old one stays on top as a copy and melts into the new one,
     both drifting a little the way the visitor is going (dir: 1 forwards, -1 backwards) */
  function melt(el, room, dir, change) {
    var r = el.getBoundingClientRect(), o = room.getBoundingClientRect(), from = getComputedStyle(el).opacity, ghost = null;
    all('.vg-ghost', room).forEach(function (g) { g.remove(); });
    if (el.getAttribute('src') && r.width) {
      ghost = el.cloneNode(); ghost.className = 'vg-ghost'; ghost.alt = ''; ghost.setAttribute('aria-hidden', 'true');
      ghost.style.cssText = 'left:' + (r.left - o.left) + 'px;top:' + (r.top - o.top) + 'px;width:' + r.width + 'px;height:' + r.height + 'px;opacity:' + from;
      room.appendChild(ghost);
    }
    el.getAnimations().forEach(function (a) { a.cancel(); });
    change();
    var step = calm.matches || !ghost ? 0 : 22 * dir, time = calm.matches ? 180 : 460, ease = 'cubic-bezier(.3, 0, .2, 1)';
    el.style.opacity = 0;
    function go() {
      el.style.opacity = '';
      el.animate([{ opacity: 0, transform: 'translateX(' + step + 'px)' }, { opacity: 1, transform: 'none' }], { duration: time, easing: ease });
      if (ghost) ghost.animate([{ opacity: from, transform: 'none' }, { opacity: 0, transform: 'translateX(' + -step + 'px)' }], { duration: time, easing: ease, fill: 'forwards' }).onfinish = function () { ghost.remove(); };
    }
    (el.decode ? el.decode() : Promise.resolve()).then(go, go);
  }

  function show(i, still) {
    var dir = cur >= 0 && i < cur ? -1 : 1; // before wrapping round, so the last piece leads on to the first
    i = (i + cells.length) % cells.length;
    if (i === cur) return;
    if (cur < 0 && sheetOfChance) { sheetOfChance.stop(); main.classList.remove('is-collage'); }
    cur = i;
    var c = cells[cur], row = c.closest('.vg-row'), mine = ++turn, series = data(c, 'series'), title = data(c, 'title');
    var place = data(c, 'n') + ' / ' + data(c, 'of'), alt = $('img', c).alt;

    rows.forEach(function (r) { r.classList.toggle('is-here', r === row); });
    unfold(row);
    cells.forEach(function (o) { if (o === c) o.setAttribute('aria-current', 'true'); else o.removeAttribute('aria-current'); });
    name.textContent = title || series;
    count.textContent = (title ? series + ' · ' : '') + place;
    note.textContent = data(c, 'note') || row.getAttribute('data-note') || '';
    $('span', pick).textContent = 'Series: ' + series;
    piece.setAttribute('aria-label', 'See on the full screen: ' + alt);
    if (!still) history.replaceState(null, '', '#' + data(c, 'key'));

    setTimeout(function () { if (mine === turn && !next.complete) piece.classList.add('is-changing'); }, 250); // slow network: the old piece dims meanwhile
    var width = Math.min(frame.clientWidth, frame.clientHeight * data(c, 'w') / data(c, 'h')) || 800;
    var next = load(c, Math.ceil(width));
    function put() {
      if (mine !== turn) return; // another piece was chosen meanwhile
      melt(img, frame, dir, function () {
        fit();
        img.sizes = next.sizes; img.srcset = next.srcset; img.src = next.src; img.alt = alt;
        piece.classList.remove('is-changing');
      });
      load(cells[(cur + 1) % cells.length], Math.ceil(width)); // warm the next one
    }
    next.onload = next.onerror = put;

    if (full.open) showFull(dir);
    setTimeout(function () { if (mine === turn) reveal(row); }, 420); // once unfolded
  }

  /* keep the open series in sight when the menu is taller than its room */
  function reveal(row) {
    var m = menu.getBoundingClientRect(), r = row.getBoundingClientRect();
    if (r.top < m.top || r.height > m.height) menu.scrollTop += r.top - m.top;
    else if (r.bottom > m.bottom) menu.scrollTop += r.bottom - m.bottom;
  }

  /* full screen */
  function showFull(dir) { // without dir it is being opened: nothing to melt from
    var c = cells[cur], mine = ++fullTurn, sizes = '(max-width: 800px) 100vw, 80vw', p = new Image();
    function put() {
      fullImg.srcset = data(c, 'srcset'); fullImg.sizes = sizes;
      fullImg.src = c.getAttribute('href'); fullImg.alt = $('img', c).alt;
      fullImg.width = +data(c, 'w'); fullImg.height = +data(c, 'h');
    }
    if (!dir) { fullImg.removeAttribute('src'); put(); }
    else {
      p.onload = p.onerror = function () { if (mine === fullTurn && full.open) melt(fullImg, full, dir, put); };
      p.sizes = sizes; p.srcset = data(c, 'srcset'); p.src = c.getAttribute('href');
    }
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
  pick.addEventListener('click', function () { sheet.appendChild(menu); sheet.showModal(); var here = rows.filter(function (r) { return r.classList.contains('is-here'); })[0]; if (here) reveal(here); });
  sheet.addEventListener('close', function () { side.appendChild(menu); });
  sheet.addEventListener('click', function (e) { if (e.target === sheet) sheet.close(); });
  $('.vg-sheet-top button', sheet).addEventListener('click', function () { sheet.close(); });
  matchMedia('(min-width: 768px)').addEventListener('change', function (e) { if (e.matches && sheet.open) sheet.close(); });

  function turnBy(n) { show(cur < 0 ? (n > 0 ? 0 : cells.length - 1) : cur + n); } // from the collage: the first or the last

  cells.forEach(function (c, i) {
    c.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
      e.preventDefault(); show(i);
      if (sheet.open) sheet.close();
    });
  });
  all('.vg-arrows button').forEach(function (b) { b.addEventListener('click', function () { turnBy(+data(b, 'step')); }); });
  document.addEventListener('keydown', function (e) {
    if (sheet.open || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); turnBy(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); turnBy(1); }
  });

  var sx = null, swiped = false;
  [frame, fullImg].forEach(function (el) {
    el.addEventListener('pointerdown', function (e) { sx = e.clientX; swiped = false; });
    el.addEventListener('pointercancel', function () { sx = null; });
    el.addEventListener('pointerup', function (e) {
      if (sx === null) return;
      var dx = e.clientX - sx; sx = null;
      if (Math.abs(dx) > 40) { swiped = el === frame; turnBy(dx < 0 ? 1 : -1); }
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
  addEventListener('hashchange', function () { var i = fromAddress(); if (i >= 0) show(i); else if (window.vzCollage && !location.hash) collage(); });

  var first = fromAddress();
  if (window.vzCollage) setUpCollage();
  if (first < 0 && sheetOfChance) collage(true);
  else show(first < 0 ? Math.max(0, cells.findIndex(function (c) { return data(c, 'key') === data(main, 'start'); })) : first, true);
  new ResizeObserver(function () { var w = fit(); if (w && img.srcset) img.sizes = w + 'px'; }).observe(frame);
})();
