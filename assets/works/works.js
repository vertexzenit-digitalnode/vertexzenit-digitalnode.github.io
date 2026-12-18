/* Works solid: every work is a node of a turnable shell (the first work, GEN~PD, at the centre: the rest
   grow from it; 13 works give an icosahedron),
   with a faint dual dodecahedron inside, echoing DataGEO on the home page.
   The numbered index in the HTML is the source of truth and the accessible path;
   this script only draws the solid and keeps solid, index and preview in step.
   Mouse: pointing at a node shows its work in the preview (after a short pause, so passing over a node
   on the way to the preview does not change it), and a click opens the work. Touch: a tap shows the
   work, a second tap on the lit node opens it. Works open in the same tab. */
(function () {
  'use strict';

  var stage = document.querySelector('.vz-stage');
  var canvas = stage && stage.querySelector('canvas');
  var ctx = canvas && canvas.getContext && canvas.getContext('2d');
  var items = Array.prototype.slice.call(document.querySelectorAll('.vz-index a'));
  if (!ctx || items.length < 2) return;

  var preview = {
    link: document.querySelector('.vz-preview'),
    img: document.querySelector('.vz-preview img'),
    num: document.querySelector('.vz-preview .vz-num'),
    title: document.querySelector('.vz-preview .vz-title'),
    field: document.querySelector('.vz-preview .vz-field')
  };
  var works = items.map(function (a) {
    return {
      a: a, href: a.getAttribute('href'),
      num: a.querySelector('.vz-n').textContent,
      title: a.querySelector('.vz-t').textContent,
      field: a.getAttribute('data-field'),
      img: a.getAttribute('data-img'),
      alt: a.getAttribute('data-alt') || ''
    };
  });

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- geometry ---- */
  var PHI = (1 + Math.sqrt(5)) / 2;
  function norm(v, r) { var l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l * r, v[1] / l * r, v[2] / l * r]; }
  function edgesByLength(vs, len) {
    var out = [];
    for (var i = 0; i < vs.length; i++) for (var j = i + 1; j < vs.length; j++) {
      var d = Math.hypot(vs[i][0] - vs[j][0], vs[i][1] - vs[j][1], vs[i][2] - vs[j][2]);
      if (Math.abs(d - len) < 1e-3) out.push([i, j]);
    }
    return out;
  }
  // outer shell: one vertex per work after the first (GEN~PD, the starting point, sits at the centre).
  // 12 works on the shell give an exact icosahedron; any other count spreads the
  // vertices evenly over the sphere and joins each one to its nearest neighbours.
  var outerCount = items.length - 1, ico = [], icoEdges;
  if (outerCount === 12) {
    [-1, 1].forEach(function (a) { [-PHI, PHI].forEach(function (b) {
      ico.push([0, a, b]); ico.push([a, b, 0]); ico.push([b, 0, a]);
    }); });
    icoEdges = edgesByLength(ico, 2);
    ico = ico.map(function (v) { return norm(v, 1); });
  } else {
    var GA = Math.PI * (3 - Math.sqrt(5));
    for (var s = 0; s < outerCount; s++) {
      var y = outerCount === 1 ? 0 : 1 - 2 * (s + 0.5) / outerCount, rr = Math.sqrt(1 - y * y), th = s * GA;
      ico.push([Math.cos(th) * rr, y, Math.sin(th) * rr]);
    }
    var seen = {}; icoEdges = [];
    var K = Math.min(4, outerCount - 1);
    ico.forEach(function (v, i) {
      ico.map(function (w, j) { return [j, Math.hypot(v[0] - w[0], v[1] - w[1], v[2] - w[2])]; })
        .filter(function (p) { return p[0] !== i; })
        .sort(function (a, b) { return a[1] - b[1]; })
        .slice(0, K)
        .forEach(function (p) {
          var key = Math.min(i, p[0]) + '-' + Math.max(i, p[0]);
          if (!seen[key]) { seen[key] = 1; icoEdges.push([i, p[0]]); }
        });
    });
  }

  var dod = [], ip = 1 / PHI;
  [-1, 1].forEach(function (x) { [-1, 1].forEach(function (y) { [-1, 1].forEach(function (z) { dod.push([x, y, z]); }); }); });
  [-1, 1].forEach(function (a) { [-1, 1].forEach(function (b) {
    dod.push([0, a * ip, b * PHI]); dod.push([a * ip, b * PHI, 0]); dod.push([a * PHI, 0, b * ip]);
  }); });
  var dodEdges = edgesByLength(dod, 2 * ip);
  dod = dod.map(function (v) { return norm(v, 0.46); });

  // node 0 is the centre (the first work); the others are the vertices of the shell
  var nodes = [[0, 0, 0]].concat(ico);

  /* ---- rotation (3x3, row-major) ---- */
  var R = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  function mul(A, B) {
    var C = new Array(9);
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++)
      C[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c];
    return C;
  }
  function axisAngle(x, y, z, t) {
    var c = Math.cos(t), s = Math.sin(t), k = 1 - c;
    return [c + x * x * k, x * y * k - z * s, x * z * k + y * s,
            y * x * k + z * s, c + y * y * k, y * z * k - x * s,
            z * x * k - y * s, z * y * k + x * s, c + z * z * k];
  }
  function rotate(axis, angle) {
    var n = Math.hypot(axis[0], axis[1], axis[2]);
    if (n < 1e-9 || !angle) return;
    R = mul(axisAngle(axis[0] / n, axis[1] / n, axis[2] / n, angle), R);
  }
  function apply(v) {
    return [R[0] * v[0] + R[1] * v[1] + R[2] * v[2],
            R[3] * v[0] + R[4] * v[1] + R[5] * v[2],
            R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
  }
  rotate([1, 0, 0], 0.42); rotate([0, 1, 0], -0.3);

  /* ---- state ---- */
  var W = 0, H = 0, DPR = 1, scale = 1;
  var active = 0, hover = -1, focusTarget = -1, hoverTimer = 0, tap = null;
  var vel = [0, 0], dragging = false, moved = 0, last = null, pointerInside = false;
  var proj = [];
  var running = false, visible = true;
  var pace = 0, before = 0;   // the idle turn, from 0 (at rest) to 1 (its speed)

  function resize() {
    var r = stage.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    // as large as the stage allows: the silhouette is 1.04 radii, plus room for the numbers at the sides
    scale = Math.max(60, Math.min(W / 2 - 36, H / 2 - 16) / 1.04);
    kick();
  }

  function project(v) {
    var p = apply(v), d = 3.6, f = d / (d - p[2]);
    return { x: W / 2 + p[0] * scale * f, y: H / 2 - p[1] * scale * f, z: p[2], f: f };
  }

  // plasma ramp: blue (back) to magenta (front), as on DataGEO
  function plasma(t, a) {
    var r = Math.round(70 + t * 140), g = Math.round(90 - t * 30), b = Math.round(255 - t * 40);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }

  function drawEdges(vs, edges, alphaMul, width) {
    for (var i = 0; i < edges.length; i++) {
      var a = project(vs[edges[i][0]]), b = project(vs[edges[i][1]]);
      var z = (a.z + b.z) / 2, t = (z + 1) / 2;
      ctx.strokeStyle = plasma(t, (0.18 + 0.62 * t) * alphaMul);
      ctx.lineWidth = width * (0.6 + 0.6 * t);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }

  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = 'round';

    // soft glow behind the solid
    var g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, scale * 1.5);
    g.addColorStop(0, 'rgba(91,108,255,0.20)');
    g.addColorStop(0.45, 'rgba(194,75,214,0.07)');
    g.addColorStop(1, 'rgba(2,1,8,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    drawEdges(dod, dodEdges, 0.45, 1);
    ctx.globalCompositeOperation = 'lighter';
    drawEdges(ico, icoEdges, 0.35, 4);
    ctx.globalCompositeOperation = 'source-over';
    drawEdges(ico, icoEdges, 1, 1.3);

    // spoke from the centre to the active node
    proj = nodes.map(project);
    var sel = hover >= 0 ? hover : active;
    if (sel > 0) {
      ctx.strokeStyle = 'rgba(255,140,240,0.55)'; ctx.lineWidth = 1;
      ctx.setLineDash([3, 5]);
      ctx.beginPath(); ctx.moveTo(proj[0].x, proj[0].y); ctx.lineTo(proj[sel].x, proj[sel].y); ctx.stroke();
      ctx.setLineDash([]);
    }

    var order = proj.map(function (p, i) { return i; }).sort(function (a, b) { return proj[a].z - proj[b].z; });
    var fontPx = W < 420 ? 12 : 13;
    ctx.font = '300 ' + fontPx + 'px "Roboto Mono", monospace';
    ctx.textBaseline = 'middle';
    for (var k = 0; k < order.length; k++) {
      var i = order[k], p = proj[i], t = (p.z + 1) / 2, on = i === sel;
      var alpha = i === 0 ? 1 : 0.28 + 0.72 * t;
      var rad = (on ? 7 : 3.2 + 2.4 * t) * Math.max(1, W / 640);
      if (on) {
        ctx.fillStyle = 'rgba(255,140,240,0.18)';
        ctx.beginPath(); ctx.arc(p.x, p.y, rad * 2.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = on ? '#ff8cf0' : 'rgba(232,236,255,' + alpha + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, Math.PI * 2); ctx.fill();
    }
    numbers(order, sel, fontPx);
  }

  /* the numbers never overlap: the selected one goes first, then from front to back; one without room
     tries the other side of its node, and otherwise fades until there is room again */
  var side = [], shown = [];
  function numbers(order, sel, fontPx) {
    var w = ctx.measureText('00').width, h = fontPx, taken = [], first = order.slice().reverse();
    first.splice(first.indexOf(sel), 1); first.unshift(sel);
    function spot(i, dx) {
      var p = proj[i], t = (p.z + 1) / 2, rad = (i === sel ? 7 : 3.2 + 2.4 * t) * Math.max(1, W / 640);
      var x = p.x + dx * (rad + 7), y = p.y - (i === 0 ? rad + 9 : 0);
      return { x: x, y: y, l: (dx > 0 ? x : x - w) - 3, r: (dx > 0 ? x + w : x) + 3, t: y - h / 2 - 2, b: y + h / 2 + 2 };
    }
    function free(s, i) {
      return s.l > -3 && s.r < W + 3 && taken.every(function (o) { return s.r < o.l || s.l > o.r || s.b < o.t || s.t > o.b; }) &&
        proj.every(function (p, k) { return k === i || p.z < proj[i].z || p.x < s.l - 3 || p.x > s.r + 3 || p.y < s.t - 3 || p.y > s.b + 3; });
    }
    first.forEach(function (i) {
      var p = proj[i], home = p.x >= W / 2 || i === 0 ? 1 : -1, dx = side[i] || home, s = spot(i, dx), ok = i === sel || free(s, i);
      if (!ok) { var o = spot(i, -dx); if (free(o, i)) { dx = -dx; s = o; ok = true; } }
      if (side[i] !== dx && shown[i] > 0.05) ok = false;                     // it fades out before it changes sides
      else side[i] = dx;
      if (!ok) s = spot(i, side[i]);
      shown[i] = running && shown[i] !== undefined ? shown[i] + ((ok ? 1 : 0) - shown[i]) * 0.16 : ok ? 1 : 0;
      if (ok) taken.push(s);
      var alpha = i === sel ? 1 : (i === 0 ? 1 : 0.28 + 0.72 * (p.z + 1) / 2) * 0.9 * shown[i];
      if (alpha < 0.02) return;
      ctx.fillStyle = i === sel ? '#ff8cf0' : 'rgba(201,207,245,' + alpha + ')';
      ctx.textAlign = side[i] > 0 ? 'left' : 'right';
      ctx.fillText(works[i].num, s.x, s.y);
    });
  }

  /* ---- motion ---- */
  var FRONT = norm([0.32, 0.18, 1], 1);
  function step(now) {
    if (!visible) { running = false; return; }
    var moving = false, dt = Math.min(0.05, (now - before) / 1000 || 0), hidden = document.documentElement.classList.contains('fx-hide'); before = now;
    if (dragging || focusTarget > 0 || hidden) pace = 0;   // it sets off again from rest
    if (focusTarget > 0) {
      var v = norm(apply(nodes[focusTarget]), 1);
      var ax = [v[1] * FRONT[2] - v[2] * FRONT[1], v[2] * FRONT[0] - v[0] * FRONT[2], v[0] * FRONT[1] - v[1] * FRONT[0]];
      var ang = Math.acos(Math.max(-1, Math.min(1, v[0] * FRONT[0] + v[1] * FRONT[1] + v[2] * FRONT[2])));
      if (ang > 0.004) { rotate(ax, reduce ? ang : ang * 0.14); moving = !reduce; }
      else focusTarget = -1;
    } else if (!dragging) {
      if (Math.abs(vel[0]) + Math.abs(vel[1]) > 0.0004) {
        rotate([0, 1, 0], vel[0]); rotate([1, 0, 0], vel[1]);
        vel[0] *= 0.94; vel[1] *= 0.94; moving = true;
      } else if (!reduce) {
        // it gathers speed over 3 s, and slows down to rest when the mouse comes in
        pace = pointerInside ? Math.max(0, pace - dt / 0.7) : Math.min(1, pace + (hidden ? 0 : dt / 3));
        if (pace) rotate([0.18, 1, 0.08], 0.0026 * pace * pace * (3 - 2 * pace));
        moving = pace > 0 || !pointerInside;
      }
    }
    draw();
    if (moving || dragging) requestAnimationFrame(step); else running = false;
  }
  function kick() { if (!running && visible) { running = true; before = performance.now(); requestAnimationFrame(step); } }

  /* ---- selection ---- */
  function setActive(i, fromIndex) {
    if (i < 0) return;
    active = i;
    var w = works[i];
    preview.link.setAttribute('href', w.href);
    preview.num.textContent = w.num;
    preview.title.textContent = w.title;
    preview.field.textContent = w.field;
    if (preview.img.getAttribute('src') !== w.img) {
      preview.img.classList.remove('is-missing');
      preview.img.src = w.img; preview.img.alt = w.alt;
    }
    items.forEach(function (a, k) {
      if (k === i) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
    if (fromIndex) focusTarget = i;
    kick();
  }

  function pick(x, y, slop) {
    var best = -1, bd = slop * slop;
    for (var i = 0; i < proj.length; i++) {
      var dx = proj[i].x - x, dy = proj[i].y - y, d = dx * dx + dy * dy - proj[i].z * 40;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  function local(e) { var r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }

  canvas.addEventListener('pointerdown', function (e) {
    dragging = true; moved = 0; last = [e.clientX, e.clientY]; vel = [0, 0]; focusTarget = -1;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
    kick();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (dragging && last) {
      var dx = e.clientX - last[0], dy = e.clientY - last[1];
      moved += Math.abs(dx) + Math.abs(dy);
      last = [e.clientX, e.clientY];
      var k = 1 / (scale * 1.6);
      rotate([0, 1, 0], dx * k); rotate([1, 0, 0], dy * k);
      vel = [dx * k, dy * k];
      if (moved > 6) { hover = -1; canvas.style.cursor = 'grabbing'; }
      draw();
      return;
    }
    if (e.pointerType === 'mouse') {
      var p = local(e), h = pick(p[0], p[1], 20);
      if (h !== hover) {
        hover = h;
        canvas.style.cursor = h >= 0 ? 'pointer' : 'grab';
        clearTimeout(hoverTimer);
        if (h >= 0) hoverTimer = setTimeout(function () { if (hover === h) setActive(h, false); }, 90);
        draw();
      }
    }
  });
  function endDrag(e) {
    if (!dragging) return;
    dragging = false; canvas.style.cursor = 'grab';
    if (moved <= 6) {
      var p = local(e), h = pick(p[0], p[1], e.pointerType === 'mouse' ? 20 : 30);
      vel = [0, 0];
      // the first tap turns its node to the front, so a quick second tap in the same place still means that node
      if (e.pointerType !== 'mouse') {
        if (tap && e.timeStamp - tap.t < 600 && Math.hypot(p[0] - tap.x, p[1] - tap.y) < 30) h = tap.h;
        tap = h >= 0 ? { t: e.timeStamp, x: p[0], y: p[1], h: h } : null;
      }
      if (h >= 0) {
        // mouse: the click opens the work under the pointer; touch: first tap shows it, a second tap opens
        if (e.pointerType === 'mouse' || h === active) { window.location.href = works[h].href; return; }
        setActive(h, true);
      }
    }
    kick();
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', function () { dragging = false; kick(); });
  stage.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') pointerInside = true; });
  stage.addEventListener('pointerleave', function () { pointerInside = false; hover = -1; kick(); });

  items.forEach(function (a, i) {
    a.addEventListener('mouseenter', function () { setActive(i, true); });
    a.addEventListener('focus', function () { setActive(i, true); });
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) kick(); }).observe(stage);
  }
  window.addEventListener('resize', resize);
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(stage);   // the stage also changes when fonts load
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { kick(); });

  // a still that fails to load leaves the frame empty (Raised Ground) instead of a broken-image icon
  preview.img.addEventListener('error', function () { preview.img.classList.add('is-missing'); });

  var hint = document.querySelector('.vz-head .vz-hint');
  if (hint) {
    if (window.matchMedia && window.matchMedia('(hover: none)').matches) hint.textContent = 'Drag to turn · tap twice to open';
    hint.hidden = false;
  }                // the drag hint only makes sense once the solid runs

  // the index moves into a panel, opened on demand; pointing at a title turns the solid to its node
  var openBtn = document.querySelector('.vz-list-open'), index = document.querySelector('.vz-index');
  var panel = document.createElement('dialog');
  if (openBtn && panel.showModal) {
    panel.className = 'vz-list';
    panel.setAttribute('aria-labelledby', 'vz-list-title');
    panel.innerHTML = '<div class="vz-list-top"><h2 id="vz-list-title">All works</h2><button type="button">Close</button></div>';
    panel.appendChild(index);
    document.body.appendChild(panel);
    openBtn.hidden = false;
    openBtn.addEventListener('click', function () { panel.showModal(); items[active].focus(); });
    panel.querySelector('button').addEventListener('click', function () { panel.close(); });
    panel.addEventListener('click', function (e) { if (e.target === panel) panel.close(); });   // outside the panel
    window.addEventListener('pagehide', function () { if (panel.open) panel.close(); });
    canvas.setAttribute('aria-label', 'A turning wireframe solid with one node for each work; the All works button lists them by name.');
  }
  stage.classList.add('is-live');
  resize();
  setActive(0, false);

  // warm the preview images once the page is idle
  setTimeout(function () { works.forEach(function (w) { var im = new Image(); im.src = w.img; }); }, 1200);
})();
