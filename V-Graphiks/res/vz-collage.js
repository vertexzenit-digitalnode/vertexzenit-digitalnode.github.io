/* V-Graphiks: a collage made by chance from fragments of the pieces on the page, after the Dada ways of
   cutting and pasting: photomontage (Hoch), papers edge to edge (Schwitters), scraps let fall (Arp) and
   pieces thrown out from a centre (Hausmann). It is made in the browser and is different every time.
   vzCollage(canvas, pieces) -> { make, redraw, at, key, lift, stop }. A piece: { key, src, big, words }. */
(function () {
  'use strict';
  /* figures cut out by hand: the outline in % of the picture, or a circle [x, y, rx, ry] */
  var CUT = {
    face: { k: 'KircheDerAngst/13', p: [59,20,62,10,68,6,76,8,82,16,84,30,82,45,78,55,71,59,65,55,60,45,58,32], neck: [70,55] },
    eyes: { k: 'KircheDerAngst/13', p: [58.5,20,84,18.5,84.5,33,59,34.5] },
    mouth: { k: 'KircheDerAngst/13', p: [65,39,79,38,80,53,66,55] },
    dots: { k: 'KircheDerAngst/13', p: [91.5,0,100,0,100,68,91.5,69], own: 1 },
    net: { k: 'KircheDerAngst/13', p: [0,0,30,0,30.5,58,0,62], own: 1 },
    goggles: { k: 'PoloDigital/1', p: [65.3,28,69,22,76,16,80,14,89,15.5,91,28,85.5,38,79,43,73,48,68,50.5,66.5,45,65.8,41.5,62.8,40,63,33], neck: [72,47] },
    torso: { k: 'PoloDigital/1', p: [57,49,66,43.5,72,48,80,40.5,87,41.5,89.5,49,85,62,82,75,70,78.5,57,75.5,51.5,68], neck: [73,47] },
    cave: { k: 'PoloDigital/1', p: [7,42,12,38.5,25,37.5,34,41,37.5,48,35,57.5,28,61,24,61.5,19,62,16.5,70.5,10,66.5,6,55] },
    house: { k: 'PoloDigital/3', p: [32.5,14,37,12.5,42.5,17,45,21,56,22.5,63.5,24.5,65,47,74,52,66,61,59,68,52,87,45,92,39,82,36,68,22.5,59,20,49.5,26.5,48,26,30,32,28], neck: [45,74] },
    wheel: { k: 'PoloDigital/4', c: [22.4,70,17.8,23.2] },
    wheel2: { k: 'PoloDigital/4', c: [79.4,68,16.6,21.6] },
    bike: { k: 'PoloDigital/4', p: [31,31,42,31,62,35,61,12,70,11,73,32,85,46,97,58,97,78,87,91,72,89,62,74,50,76,36,93,14,93,3.5,77,5,56,18,47.5,33,49] },
    town: { k: 'PoloDigital/5', p: [0,61,10,55,33,50.5,60,50.5,88,55.5,100,61,100,72,84,78,72,81.5,52,78,38,77,25,76,10,73,0,70] },
    totem: { k: 'PoloDigital/5', p: [51,19.5,55.5,19.5,57,32,56.5,49.5,50.5,49.5,50,32] },
    cubes: { k: 'PoloDigital/6', p: [15.5,22,21,21.5,36,26,39,23,36,21,36.5,16,39,12,52,10,63,12,63.5,19,61,27,67,27.5,71,46,65,47.5,61,42,61,57,47,68,34.5,62,33.5,57,43.5,46,42,35.5,16,32.5], own: 1 },
    cubist: { k: 'PoloDigital/6', p: [15.5,22,21,21.5,40,27,44,29,55,29,61,27,67,27.5,71,46,65,47.5,61,42,61,57,47,68,34.5,62,33.5,57,43.5,46,42,35.5,16,32.5], neck: [49,30] },
    blob: { k: 'Dibujos-Galvez/6', p: [2.5,52,15,37,32,21,48,2.5,62,9,80,29,92,50,82,67,62,85,40,90,20,79,8,67], neck: [48,80] },
    eye: { k: 'Dibujos-Galvez/6', c: [69,51,14,18.7], neck: [69,66] },
    beast: { k: 'KircheDerAngst/10', p: [7,71,14,62,28,58.5,34,63,43,71,41,80,30,85,20,85,9,83] },
    comb: { k: 'KircheDerAngst/5', p: [0,0,18,0,27,21,38,26,34,50,39,81,25,93,14,93,5,60,0,50] },
    eight: { k: 'KircheDerAngst/22', p: [4,2.5,34.5,3,34,28,4,27.5], turn: 1, own: 1 },
    ung: { k: 'KircheDerAngst/22', p: [12,34,27.5,33.5,27,82,11.5,82], turn: 1, own: 1 },
    netz: { k: 'KircheDerAngst/14', p: [0,59,19.5,60,19,67.5,0,72], own: 1 },
    de: { k: 'KircheDerAngst/14', p: [0,73,23,66.5,23.5,76,0,80], own: 1 },
    polka: { k: 'KircheDerAngst/14', p: [0,44.5,21,43.5,22,49.5,0,50], own: 1 },
    layers: { k: 'KircheDerAngst/14', p: [0,12,42,16,40,40,0,40.5], own: 1 },
    green: { k: 'KircheDerAngst/14', p: [0,90,25,87,25,100,0,100], own: 1 },
    stamp: { k: 'KircheDerAngst/14', c: [36.7,85.6,3.4,5.2], own: 1 }
  };
  var PAPER = ['#ece5d3', '#e3dac4', '#f1ede2', '#d9d2c2'], INK = '#14121c', PINK = '#ff8cf0', BLUE = '#7d8bff', RED = '#e8483f', KRAFT = '#b08a5b', TAU = Math.PI * 2;
  var FONTS = ['900 % "Arial Black", Impact, sans-serif', '700 % Georgia, "Times New Roman", serif', 'italic 700 % "Times New Roman", serif',
    '400 % "Roboto Mono", monospace', '700 % "Space Grotesk", sans-serif', '400 % Impact, "Arial Narrow", sans-serif'];

  window.vzCollage = function (canvas, pieces) {
    var g = canvas.getContext('2d'), store = {}, state = 1, scraps = [], base = null, raf = 0, job = 0, D = 1, W = 0, H = 0, S = 0, lifted = -1, done = true, plan = null, bag = [];
    function r() { state = state + 0x6D2B79F5 | 0; var t = Math.imul(state ^ state >>> 15, 1 | state); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    function R(a, b) { return a + (b - a) * r(); }
    function one(a) { return a[r() * a.length | 0]; }
    function mix(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = r() * (i + 1) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
    function sheetOf(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
    function piece(k) { return pieces.filter(function (p) { return p.key === k; })[0]; }
    function from(re) { return pieces.filter(function (p) { return re.test(p.key); }); }
    function isInk(p) { return /^(Aguadas|Dib|Kir)/.test(p.key); }

    /* ---- the edges ---- */
    function wave() {
      var a = [1, 2.3, 5.1, 11, 23].map(function (f, i) { return [f * R(.8, 1.3), R(0, 7), 1 / (1 + i * .9)]; });
      return function (t) { return a.reduce(function (s, w) { return s + Math.sin(t * w[0] + w[1]) * w[2]; }, 0) / 2.2; };
    }
    /* out: the paper; inn: the print, which a tear leaves short so the white of the paper shows */
    function edge(pts, torn) {
      var out = [], inn = [], n = pts.length, u = S / 800, area = 0;
      pts.forEach(function (p, i) { var q = pts[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; });
      var way = area > 0 ? 1 : -1;
      pts.forEach(function (p, i) {
        var q = pts[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len * way, ny = dx / len * way; // inwards
        if (!torn(i)) { out.push(p); inn.push(p); return; }
        var a = wave(), b = wave(), steps = Math.max(2, len / (3 * u) | 0), white = R(2, 9) * u;
        for (var s = 0; s < steps; s++) {
          var t = s / steps, end = Math.min(1, t * 8, (1 - t) * 8), o = (a(t * len / (60 * u)) * 5 * end + R(-.9, .9)) * u;
          var w = Math.max(0, b(t * len / (45 * u)) * .9 + .55) * white * (.3 + .7 * end) + R(0, .9) * u;
          out.push([p[0] + dx * t + nx * o, p[1] + dy * t + ny * o]); inn.push([p[0] + dx * t + nx * (o + w), p[1] + dy * t + ny * (o + w)]);
        }
      });
      return { out: out, inn: inn };
    }
    function line(c, pts) { c.beginPath(); pts.forEach(function (p, i) { if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.closePath(); }
    function box(pts) {
      var x = pts.map(function (p) { return p[0]; }), y = pts.map(function (p) { return p[1]; }), x0 = Math.min.apply(0, x), y0 = Math.min.apply(0, y);
      return { x: x0, y: y0, w: Math.max.apply(0, x) - x0, h: Math.max.apply(0, y) - y0 };
    }

    /* ---- the print: its own colour, newspaper grey or coarse dots ---- */
    function rgb(hex) { return [1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16); }); }
    var grain = null;
    function grainOf(x, w, h) { // the grain of the paper, one tile for all
      if (!grain) {
        grain = sheetOf(256, 256); var n = grain.getContext('2d'), im = n.createImageData(256, 256), d = im.data;
        for (var i = 0; i < d.length; i += 4) { var v = Math.random() < .5 ? 0 : 255; d[i] = d[i + 1] = v; d[i + 2] = v * .8; d[i + 3] = Math.random() * 20; }
        n.putImageData(im, 0, 0);
      }
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = x.createPattern(grain, 'repeat'); x.fillRect(0, 0, w, h); x.restore();
    }
    function print(c, tone, ink, size) {
      var x = c.getContext('2d'), w = c.width, i, l, n;
      if (tone !== 'own') {
        var im = x.getImageData(0, 0, w, c.height), d = im.data, k = rgb(ink || INK), p = rgb(PAPER[2]), hist = new Uint32Array(256), sum = 0, lo = 0, hi = 255;
        for (i = 0; i < d.length; i += 16) if (d[i + 3]) { hist[(d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) | 0]++; sum++; }
        for (n = 0; lo < 255 && (n += hist[lo]) < sum * .03;) lo++;
        for (n = 0; hi > 0 && (n += hist[hi]) < sum * .12;) hi--;
        if (hi - lo < 40) { lo = Math.max(0, lo - 30); hi = Math.min(255, hi + 30); }
        var cell = Math.PI / (size * D) * .71, reach = w + c.height, sines = new Float32Array(reach * 2);
        if (tone === 'dots') for (i = 0; i < reach * 2; i++) sines[i] = Math.sin((i - c.height) * cell);
        for (i = 0; i < d.length; i += 4) {
          if (!d[i + 3]) continue;
          l = ((d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) - lo) / (hi - lo); l = l < 0 ? 0 : l > 1 ? 1 : l;
          if (tone === 'dots') {
            var px = i / 4 % w, py = i / 4 / w | 0; // sines is counted from -height
            l = (l * 1.1 - .5 - .25 * (sines[px + py + c.height] + sines[px - py + c.height])) * 5 + .5; l = l < 0 ? 0 : l > 1 ? 1 : l;
          } else l = l * l * (3 - 2 * l);
          d[i] = k[0] + (p[0] - k[0]) * l; d[i + 1] = k[1] + (p[1] - k[1]) * l; d[i + 2] = k[2] + (p[2] - k[2]) * l;
        }
        x.putImageData(im, 0, 0);
      }
      grainOf(x, w, c.height);
    }

    /* ---- one scrap: cut, printed, turned and with its shadow, ready to paste ---- */
    function scrap(o) { // pts around 0,0; x, y; a: angle; torn(i); draw(ctx); tone; ink; paper; key
      var e = edge(o.pts, o.torn || function () { return false; }), b = box(e.out), m = Math.ceil(4 * D), co = Math.cos(o.a), si = Math.sin(o.a);
      function lay() { return e.out.map(function (p) { return [o.x + p[0] * co - p[1] * si, o.y + p[0] * si + p[1] * co]; }); }
      var world = lay(), wb = box(world), pad = Math.ceil(16 * D), rim = 3 * D; // no scrap is cut by the rim of the canvas
      o.x += Math.max(0, rim - wb.x) - Math.max(0, wb.x + wb.w - W + rim * 2); o.y += Math.max(0, rim - wb.y) - Math.max(0, wb.y + wb.h - H + rim * 2); world = lay(); wb = box(world);
      var ox = Math.floor(wb.x) - pad, oy = Math.floor(wb.y) - pad, path = new Path2D(), size = R(2.6, 4.2), one_ = { c: null, x: ox, y: oy, path: path, key: o.key || null };
      world.forEach(function (p, i) { path[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); path.closePath();
      one_.render = function () { // the slow part, left for just before it falls
        var tone = o.tone || 'own', flat_ = sheetOf(b.w + m * 2, b.h + m * 2), f = flat_.getContext('2d', { willReadFrequently: tone !== 'own' });
        f.translate(m - b.x, m - b.y); f.save(); line(f, e.inn); f.clip(); o.draw(f); f.restore();
        print(flat_, tone, o.ink, size);
        var c = sheetOf(wb.w + pad * 2, wb.h + pad * 2), x = c.getContext('2d'); x.translate(-ox, -oy); x.save();
        x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = (o.high ? 11 : 6) * D; x.shadowOffsetX = 1.5 * D; x.shadowOffsetY = (o.high ? 4 : 2) * D;
        x.fillStyle = o.paper || '#f3efe6'; x.fill(path); x.restore();
        x.save(); x.translate(o.x, o.y); x.rotate(o.a); x.imageSmoothingQuality = 'high'; x.drawImage(flat_, b.x - m, b.y - m); x.restore();
        one_.c = c; one_.render = null;
      };
      scraps.push(one_);
    }

    /* ---- kinds of scrap. Sizes in parts of S, places in parts of the sheet ---- */
    function place(x, y) { return [W * x, H * y]; }
    function shape(kind, w, h) {
      function j(v) { return R(-v, v); }
      if (kind === 'round') { var n = 44, a = []; for (var i = 0; i < n; i++) a.push([Math.cos(i / n * TAU) * w / 2, Math.sin(i / n * TAU) * h / 2]); return a; }
      if (kind === 'wedge') return [[-w / 2, -h * R(.03, .12)], [w / 2, -h / 2], [w / 2 + j(w * .08), h / 2], [-w / 2, h * R(.03, .12)]];
      var q = kind === 'loose' ? .13 : .025;
      return [[-w / 2 + j(w * q), -h / 2 + j(h * q)], [w / 2 + j(w * q), -h / 2 + j(h * q)], [w / 2 + j(w * q), h / 2 + j(h * q)], [-w / 2 + j(w * q), h / 2 + j(h * q)]];
    }
    function sides(how) { var t = [0, 1, 2, 3].map(function () { return r() < how; }); return function (i) { return t[i % 4]; }; }
    function part(p, x, y, w, h, a, o) { // a fragment of a piece
      o = o || {}; var im = store[p.key]; if (!im) return; w *= S; h *= S;
      var iw = im.naturalWidth, ih = im.naturalHeight, k = Math.max(w / iw, h / ih) * R(1.15, o.close || 2.1), sw = iw * k, sh = ih * k;
      var dx = -w / 2 - (sw - w) * R(.08, .92), dy = -h / 2 - (sh - h) * R(.08, .92), turn = !o.still && r() < .25 ? Math.PI : 0, xy = place(x, y);
      scrap({ pts: shape(o.kind || 'loose', w, h), x: xy[0], y: xy[1], a: a, key: p.key, torn: sides(o.torn === undefined ? .6 : o.torn), tone: o.tone, ink: o.ink, high: o.high,
        draw: function (c) { c.rotate(turn); c.imageSmoothingQuality = 'high'; c.drawImage(im, dx - sw * .1, dy - sh * .1, sw * 1.2, sh * 1.2); } });
    }
    function cut(name, x, y, size, a, o) { // a figure cut out; returns where a point of the picture falls
      o = o || {}; var f = CUT[name], im = store[f.k]; if (!im) return null;
      var iw = im.naturalWidth, ih = im.naturalHeight, pts = [], i, n = 40, flip = o.flip ? -1 : 1;
      if (f.c) for (i = 0; i < n; i++) pts.push([(f.c[0] + f.c[2] * Math.cos(i / n * TAU)) / 100 * iw, (f.c[1] + f.c[3] * Math.sin(i / n * TAU)) / 100 * ih]);
      else for (i = 0; i < f.p.length; i += 2) pts.push([f.p[i] / 100 * iw, f.p[i + 1] / 100 * ih]);
      var b = box(pts), k = size * S / Math.max(b.w, b.h), cx = b.x + b.w / 2, cy = b.y + b.h / 2, xy = place(x, y); if (f.turn) a -= Math.PI / 2;
      function put(q) { return [(q[0] - cx) * k * flip, (q[1] - cy) * k]; }
      if (o.hang) { var h = put([f.neck[0] / 100 * iw, f.neck[1] / 100 * ih]); xy = [o.hang[0] - h[0] * Math.cos(a) + h[1] * Math.sin(a), o.hang[1] - h[0] * Math.sin(a) - h[1] * Math.cos(a)]; }
      scrap({ pts: pts.map(put), x: xy[0], y: xy[1], a: a, key: f.k, tone: o.tone || (f.own ? 'own' : 'grey'), ink: o.ink, high: true,
        draw: function (c) { c.scale(flip, 1); c.imageSmoothingQuality = 'high'; c.drawImage(im, -cx * k, -cy * k, iw * k, ih * k); } });
      return function (q) { var t = put([q[0] / 100 * iw, q[1] / 100 * ih]); return [xy[0] + t[0] * Math.cos(a) - t[1] * Math.sin(a), xy[1] + t[0] * Math.sin(a) + t[1] * Math.cos(a)]; };
    }
    function flat(x, y, w, h, a, colour, o) { // plain coloured paper
      o = o || {}; var xy = place(x, y); w *= S; h *= S;
      scrap({ pts: shape(o.kind || 'straight', w, h), x: xy[0], y: xy[1], a: a, torn: sides(o.torn || 0), draw: function (c) { c.fillStyle = colour; c.fillRect(-w, -h, w * 2, h * 2); } });
    }
    function font(i, px) { return FONTS[i].replace('%', Math.round(px) + 'px'); }
    function pair() { return one([[PAPER[0], INK], [PAPER[2], INK], [INK, PAPER[2]], [INK, PAPER[0]], [PINK, INK], [BLUE, INK], [RED, PAPER[2]], [KRAFT, INK]]); }
    function type(text, x, y, size, a) { // a word or a letter, cut with its paper
      var px = size * S, i = r() * FONTS.length | 0, p = pair(), xy = place(x, y); g.font = font(i, px);
      var w = g.measureText(text).width + px * .3, h = px * R(.95, 1.15);
      scrap({ pts: shape('straight', w, h), x: xy[0], y: xy[1], a: a, paper: p[0], draw: function (c) {
        c.fillStyle = p[0]; c.fillRect(-w, -h, w * 2, h * 2); c.fillStyle = p[1]; c.font = font(i, px); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 0, px * .05); } });
    }
    function letters(text, x, y, size, slope) { // each letter from another place
      var xy = place(x, y), step = size * S * .8, c = Math.cos(slope), s = Math.sin(slope);
      text.split('').forEach(function (l, i) {
        var d = (i - (text.length - 1) / 2) * step, off = R(-.14, .14) * step;
        type(r() < .25 ? l.toLowerCase() : l, (xy[0] + d * c - off * s) / W, (xy[1] + d * s + off * c) / H, size * R(.8, 1.3), slope + R(-.2, .2));
      });
    }
    var words = []; pieces.forEach(function (p) { p.words.forEach(function (w) { if (words.indexOf(w) < 0) words.push(w); }); });
    function word(max) { return one(words.filter(function (w) { return w.length > 2 && w.length <= max; })).toUpperCase(); }
    function news(x, y, w, h, a) { // a poem of words drawn from a bag, as Tzara advised, set as newspaper
      var xy = place(x, y), px = R(.013, .019) * S, face = one([1, 3]), tint = one(PAPER); w *= S; h *= S;
      scrap({ pts: shape('loose', w, h), x: xy[0], y: xy[1], a: a, torn: sides(.7), draw: function (c) {
        c.fillStyle = tint; c.fillRect(-w, -h, w * 2, h * 2); c.fillStyle = INK; c.font = font(face, px).replace('700', '400');
        for (var t = -h * .62; t < h * .7; t += px * 1.35) { var s = ''; while (c.measureText(s).width < w * 1.2) s += one(words).toLowerCase() + ' '; c.fillText(s, -w * .6, t); } } });
    }
    function ink() { return one([INK, INK, INK, '#8a2f86', '#2d2f9c']); }
    function strip(x, y, len, a, p) { part(p, x, y, len, R(.035, .085), a, { kind: 'straight', torn: .3, close: 1.3, tone: one(['own', 'own', 'grey']) }); }

    /* ---- the four ways ---- */
    var painted = from(/^(Pintura|42x31|Anamorfosis)\//), drawn = from(/^(Aguadas|Dibujos-Galvez|KircheDerAngst)\//), pale = from(/^(Aguadas\/(1|5|7)|KircheDerAngst\/(2|17|19|20|21))$/);
    function ground(p) {
      var w = W / S * .95, h = H / S * .93, a = R(-.012, .012);
      if (p) part(p, .5, .5, w, h, a, { kind: 'straight', torn: .6, close: 1.25, still: 1, tone: r() < .5 ? 'grey' : 'own' });
      else flat(.5, .5, w, h, a, one([PAPER[0], PAPER[3], KRAFT, '#8f93a8', '#23203a']), { torn: .6 });
    }
    var WAYS = {
      figures: { n: [4, 3], cuts: function () { return [one(['torso', 'cubist', 'torso']), one(['face', 'goggles', 'eye', 'blob', 'house']), one(['wheel', 'wheel2']), one(['town', 'comb', 'bike']), one(['cubes', 'totem', 'beast', 'cave', 'house']), one(['eyes', 'mouth', 'polka', 'dots'])]; },
        go: function (P, I, C) {
          var left = r() < .5 ? 1 : -1, cx = .5 + R(.02, .1) * left;
          ground(I[0]);
          part(P[0], .5 - .27 * left, R(.3, .45), R(.42, .56), R(.5, .62), R(-.12, .12), { torn: .8 });
          part(I[1], .5 + .3 * left, R(.5, .68), R(.36, .5), R(.4, .5), R(-.2, .2), { tone: one(['dots', 'grey']), ink: ink() });
          flat(.5 + .3 * left, R(.18, .3), R(.2, .36), R(.2, .34), R(-.3, .3), one([PINK, BLUE, RED, INK]), { torn: .4 });
          part(P[1], .5 + .33 * left, R(.14, .26), R(.28, .4), R(.2, .3), R(-.3, .3), { torn: .5 });
          cut(C[2], .5 - R(.28, .36) * left, R(.66, .76), R(.34, .46), R(0, 6));
          cut(C[3], .5 + R(-.1, .1), .88, R(.75, 1.05), R(-.08, .08), { tone: r() < .3 ? 'dots' : 'grey' });
          strip(.5 - .2 * left, R(.1, .2), R(.5, .7), R(-.5, .5), P[2]);
          var at = cut(C[0], cx, .68, R(.56, .68), R(-.07, .07), { flip: r() < .5, tone: C[0] === 'cubist' ? one(['own', 'grey']) : 'grey' });
          if (at) cut(C[1], 0, 0, C[1] === 'eye' ? .3 : C[1] === 'goggles' ? .36 : R(.4, .5), R(-.25, .25), { hang: at(CUT[C[0]].neck), tone: C[1] === 'blob' ? one(['grey', 'dots']) : 'grey', ink: C[1] === 'blob' ? ink() : INK });
          cut(C[5], cx + R(-.04, .04), R(.25, .5), R(.24, .34), R(-.35, .35));
          cut(C[4], .5 - R(.3, .38) * left, R(.2, .36), R(.24, .34), R(-.3, .3));
          part(P[3], .5 + R(.26, .4) * left, R(.72, .86), R(.14, .22), R(.12, .2), R(-.5, .5));
          letters(word(6), .5 + .22 * left, R(.84, .9), R(.075, .11), R(-.16, .16));
          news(.5 - R(.3, .4) * left, R(.48, .56), R(.12, .2), R(.09, .16), R(-.3, .3));
          type(one(['8', '&', '?', '!', 'R', 'K', 'Z']), .5 + R(.3, .42) * left, R(.36, .5), R(.12, .2), R(-.4, .4));
        } },
      papers: { n: [6, 4], cuts: function () { return [one(['wheel', 'eye', 'wheel2', 'stamp']), one(['netz', 'de']), one(['layers', 'net', 'green']), one(['polka', 'dots']), one(['eight', 'ung'])]; },
        go: function (P, I, C) {
          ground(r() < .6 ? I[0] : null);
          var tilt = R(-.09, .09), all = mix(P.concat(P.slice(0, 3), I.slice(1))), i = 0, cells = [], x, y;
          for (x = 0; x < 4; x++) for (y = 0; y < 3; y++) cells.push([x, y]);
          part(P[0], R(.25, .4), R(.35, .6), .55, .5, tilt, { kind: 'straight' }); part(P[1], R(.62, .76), R(.35, .6), .46, .56, tilt + R(-.06, .06), { kind: 'straight' });
          mix(cells).forEach(function (c, n) {
            var p = all[i++ % all.length], long = r() < .5, w = R(.2, .36), h = long ? R(.1, .16) : R(.18, .3), X = .12 + c[0] * .253 + R(-.05, .05), Y = .16 + c[1] * .34 + R(-.06, .06), a = tilt + R(-.07, .07) + (r() < .2 ? R(-.4, .4) : 0);
            if (n % 5 === 4) flat(X, Y, w * .7, h * .8, a, one([PINK, BLUE, RED, KRAFT, INK, PAPER[0]]), { torn: .4 });
            else part(p, X, Y, w, h, a, { kind: r() < .7 ? 'straight' : 'loose', torn: .5, tone: isInk(p) ? one(['grey', 'dots', 'own']) : one(['own', 'own', 'own', 'grey']), ink: ink() });
            if (n === 5) cut(C[2], R(.2, .8), R(.2, .8), R(.28, .4), tilt + R(-.1, .1));
          });
          for (i = 0; i < 3; i++) strip(R(.2, .8), R(.15, .85), R(.4, .8), tilt + (i % 2 ? Math.PI / 2 : 0) + R(-.05, .05), P[i + 2]);
          cut(C[0], R(.3, .7), R(.35, .65), C[0] === 'stamp' ? .14 : R(.26, .36), R(0, 6), { ink: ink() });
          cut(C[1], R(.2, .8), R(.2, .8), R(.2, .3), tilt + R(-.15, .15)); cut(C[3], R(.15, .85), R(.15, .85), R(.2, .34), tilt + R(-.1, .1)); cut(C[4], R(.2, .8), R(.2, .8), R(.2, .28), tilt + R(-.1, .1));
          news(R(.15, .4), R(.6, .85), R(.16, .26), R(.1, .16), tilt); news(R(.6, .85), R(.15, .4), R(.12, .2), R(.1, .18), tilt + R(-.2, .2));
          type(word(9), R(.35, .65), R(.75, .9), R(.06, .1), tilt); type(word(6), R(.2, .8), R(.1, .3), R(.04, .06), tilt + R(-.1, .1));
        } },
      chance: { n: [7, 6], cuts: function () { return [one(['wheel', 'eye', 'cave', 'beast', 'totem', 'house']), one(['mouth', 'eyes', 'stamp', 'face'])]; },
        go: function (P, I, C) {
          ground(null);
          var all = mix(P.concat(I, P.slice(0, 3))), cells = [], wide = W > H * 1.15, cols = wide ? 4 : 3, rows = wide ? 3 : 4, n = 0, x, y;
          for (x = 0; x < cols; x++) for (y = 0; y < rows; y++) cells.push([x, y]);
          mix(cells).forEach(function (c, i) {
            var X = .05 + (c[0] + .5 + R(-.24, .24)) / cols * .9, Y = .05 + (c[1] + .5 + R(-.24, .24)) / rows * .9, s = R(.15, .33), a = R(-.3, .3) + (r() < .25 ? R(-.5, .5) : 0);
            if (i === 4) { cut(C[0], X, Y, R(.3, .42), R(-.5, .5), { tone: one(['grey', 'dots']), ink: ink() }); return; }
            if (i === 9) { cut(C[1], X, Y, C[1] === 'stamp' ? .13 : R(.22, .3), R(-.5, .5)); return; }
            if (i === 7 || (i === 2 && r() < .6)) { flat(X, Y, s, s * R(.7, 1.2), a, one([INK, PINK, BLUE, RED]), { torn: 1 }); return; }
            var p = all[n++ % all.length];
            part(p, X, Y, s * R(.9, 1.15), s * R(.8, 1.15), a, { torn: 1, tone: isInk(p) ? one(['grey', 'dots', 'grey']) : one(['own', 'own', 'grey']), ink: ink() });
          });
          type(word(5), R(.15, .85), R(.12, .9), R(.03, .05), R(-.6, .6)); news(R(.2, .8), R(.2, .8), R(.1, .16), R(.06, .1), R(-.6, .6));
        } },
      burst: { n: [7, 4], cuts: function () { return [one(['face', 'goggles', 'blob', 'eye', 'house']), one(['wheel', 'wheel2']), one(['town', 'bike', 'cubes']), one(['eyes', 'netz', 'mouth']), one(['cave', 'beast', 'totem'])]; },
        go: function (P, I, C) {
          var cx = R(.4, .6), cy = R(.42, .58), n = r() < .5 ? 9 : 11, a0 = R(0, 6), all = mix(P.concat(I.slice(1), P.slice(0, 2)));
          ground(r() < .5 ? I[0] : null);
          mix([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].slice(0, n)).forEach(function (k, i) {
            var a = a0 + k / n * TAU + R(-.12, .12), reach = Math.min(W * .56 / Math.max(.01, Math.abs(Math.cos(a))), H * .56 / Math.max(.01, Math.abs(Math.sin(a)))) / S, len = reach * R(.8, 1.02);
            var X = cx + Math.cos(a) * len * .5 * S / W, Y = cy + Math.sin(a) * len * .5 * S / H, p = all[i % all.length];
            if (i % 5 === 3) flat(X, Y, len, R(.12, .3), a, one([PINK, BLUE, RED, INK, PAPER[0]]), { kind: 'wedge' });
            else part(p, X, Y, len, R(.22, .44), a, { kind: 'wedge', torn: .3, still: 1, tone: isInk(p) ? one(['grey', 'dots']) : one(['own', 'own', 'grey']), ink: ink() });
          });
          var b = a0 + R(0, 1);
          cut(C[1], cx + Math.cos(b) * .24, cy + Math.sin(b) * .24, R(.36, .48), R(0, 6));
          cut(C[2], cx - Math.cos(b) * .22, cy - Math.sin(b) * .28, R(.4, .6), R(-.5, .5));
          strip(cx, cy + R(-.15, .15), R(.7, 1), R(-.8, .8), P[5]);
          cut(C[0], cx, cy, C[0] === 'eye' ? .34 : R(.44, .56), R(-.4, .4), { tone: C[0] === 'blob' ? one(['grey', 'dots']) : 'grey', ink: C[0] === 'blob' ? ink() : INK });
          cut(C[3], cx + R(-.06, .06), cy + R(-.1, .14), R(.22, .32), R(-.5, .5)); cut(C[4], R(.12, .88), one([.2, .8]), R(.2, .28), R(-.5, .5));
          letters(word(8), .5 + R(-.1, .1), one([.14, .86]), R(.07, .1), R(-.25, .25));
          type(one(['R', 'K', '8', '!', 'Z', '&']), one([.12, .88]), R(.3, .7), R(.16, .26), R(-.5, .5)); news(one([.18, .82]), one([.2, .8]), R(.13, .2), R(.09, .14), R(-.5, .5));
        } }
    };

    /* ---- making it ---- */
    function load(p, big) {
      if (store[p.key]) return Promise.resolve();
      return new Promise(function (ok) {
        var im = new Image();
        im.onload = function () { store[p.key] = im; (im.decode ? im.decode() : Promise.resolve()).then(ok, ok); };
        im.onerror = ok; im.src = big ? p.big : p.src;
      });
    }
    function build() { // the same plan gives the same collage at any size
      state = plan.seed + 1; scraps = []; lifted = -1; D = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.width = Math.round(canvas.clientWidth * D); H = canvas.height = Math.round(canvas.clientHeight * D); S = Math.sqrt(W * H) * .94;
      WAYS[plan.way].go(plan.P, plan.I, plan.C);
      base = sheetOf(W, H);
    }
    function settle(i) { var s = scraps[i]; base.getContext('2d').drawImage(s.c, s.x, s.y); }
    function look() {
      g.clearRect(0, 0, W, H); g.drawImage(base, 0, 0);
      var s = scraps[lifted], k = 1.045; if (!s) return;
      g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 22 * D; g.shadowOffsetY = 10 * D;
      g.drawImage(s.c, s.x - s.c.width * (k - 1) / 2, s.y - s.c.height * (k - 1) / 2 - 3 * D, s.c.width * k, s.c.height * k); g.restore();
    }
    function paste(calm) { // one after another, let fall on the sheet
      cancelAnimationFrame(raf);
      if (calm) { scraps.forEach(function (s, i) { if (s.render) s.render(); settle(i); }); done = true; look(); return; }
      var gap = Math.min(85, 1900 / scraps.length), drop = 210, next = 0, ready = 0, starts = []; done = false;
      raf = requestAnimationFrame(function f(now) {
        while (next < ready && now - starts[next] >= drop) settle(next++);
        g.clearRect(0, 0, W, H); g.drawImage(base, 0, 0);
        for (var i = next; i < ready && now > starts[i]; i++) {
          var s = scraps[i], q = Math.min(1, (now - starts[i]) / drop), e = 1 - Math.pow(1 - q, 3), k = 1.28 - .28 * e;
          g.save(); g.globalAlpha = Math.min(1, q * 2.5); g.translate(s.x + s.c.width / 2, s.y + s.c.height / 2); g.rotate((1 - e) * (i % 2 ? .12 : -.12));
          g.drawImage(s.c, -s.c.width * k / 2, -s.c.height * k / 2, s.c.width * k, s.c.height * k); g.restore();
        }
        if (ready < scraps.length && ready < next + 4) { scraps[ready].render(); starts.push(ready ? Math.max(now, starts[ready - 1] + gap) : now); ready++; } // one a frame, never all at once
        if (next < scraps.length) raf = requestAnimationFrame(f); else { done = true; look(); }
      });
    }
    return {
      make: function (calm, force) { // a new one; answers with the pieces in it
        var mine = ++job, seed = force && force.seed || Math.random() * 1e9 | 0; state = seed;
        if (!bag.length) bag = mix(Object.keys(WAYS));
        var way = force && force.way || bag.shift(), w = WAYS[way], C = w.cuts(), P = mix(painted).slice(0, w.n[0]), I = [one(pale)].concat(mix(drawn).slice(0, w.n[1]));
        var small = canvas.clientWidth < 600, keys = C.map(function (c) { return CUT[c].k; });
        return Promise.all(keys.map(function (k) { var p = piece(k); return p ? load(p, !small) : null; })
          .concat(P.concat(I).filter(function (p) { return keys.indexOf(p.key) < 0; }).map(function (p) { return load(p); }))).then(function () {
          if (mine !== job || !canvas.clientWidth) return null;
          plan = { way: way, C: C, P: P, I: I, seed: seed }; build(); paste(calm);
          var used = []; scraps.forEach(function (s) { if (s.key && used.indexOf(s.key) < 0) used.push(s.key); });
          return { way: way, used: used, seed: seed };
        });
      },
      redraw: function () { if (plan && canvas.clientWidth) { var whole = done; build(); paste(whole); } },
      at: function (x, y) { // the scrap under a point, the ground apart
        if (done) for (var i = scraps.length - 1; i > 0; i--) if (g.isPointInPath(scraps[i].path, x * D, y * D)) return scraps[i].key ? i : -1;
        return -1;
      },
      key: function (i) { return scraps[i] ? scraps[i].key : null; },
      lift: function (i) { if (i !== lifted && done && base) { lifted = i; look(); } },
      stop: function () { job++; cancelAnimationFrame(raf); if (!done) { done = true; plan = null; } }
    };
  };
})();
