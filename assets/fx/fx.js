/* Two effects for the whole site, without libraries: a trail of nodes that follows the mouse, and pages
   that disintegrate when a tab of the menu is pressed.

   The page is redrawn on a canvas (text, images, canvases, hairlines), every lit pixel becomes a point, and
   the points fly off from the pressed tab. The next page does the same backwards. All pages share the same
   dark ground, so the jump between them is not seen. */
(function () {
  'use strict';
  var root = document.documentElement;
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FLAG = 'vz-fx-in';
  function show() { root.classList.remove('fx-hide'); }
  if (calm) { show(); return; }

  /* ---------- the page as pixels ---------- */
  function capture() {
    var W = root.clientWidth, H = window.innerHeight;
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var g = cv.getContext('2d', { willReadFrequently: true });
    function seen(r) { return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < H && r.right > 0 && r.left < W; }
    function media(el, r, w, h, fit, alpha) {
      var k = fit === 'cover' ? Math.max(r.width / w, r.height / h) : fit === 'contain' ? Math.min(r.width / w, r.height / h) : 0;
      var dw = k ? w * k : r.width, dh = k ? h * k : r.height;
      g.save(); g.globalAlpha = alpha; g.beginPath(); g.rect(r.left, r.top, r.width, r.height); g.clip();
      try { g.drawImage(el, r.left + (r.width - dw) / 2, r.top + (r.height - dh) / 2, dw, dh); } catch (e) { /* not drawable */ }
      g.restore();
    }
    function text(node, cs) {
      var s = node.data, re = /\S+/g, m, range = document.createRange();
      g.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
      g.fillStyle = cs.color;
      if ('letterSpacing' in g) g.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
      while ((m = re.exec(s))) {
        range.setStart(node, m.index); range.setEnd(node, m.index + m[0].length);
        var r = range.getBoundingClientRect();
        if (!seen(r)) continue;
        var w = cs.textTransform === 'uppercase' ? m[0].toUpperCase() : m[0];
        g.fillText(w, r.left, r.top + g.measureText(w).fontBoundingBoxAscent);
      }
    }
    (function walk(el) {
      for (var n = el.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3) { if (n.data.trim()) text(n, getComputedStyle(el)); continue; }
        if (n.nodeType !== 1 || /^(SCRIPT|STYLE|NOSCRIPT|DIALOG)$/.test(n.tagName)) continue;
        var cs = getComputedStyle(n);
        if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
        var r = n.getBoundingClientRect();
        if (n.tagName === 'IFRAME') {                           // a player cannot be read: it goes as a dark block
          if (seen(r)) { g.fillStyle = '#2b2654'; g.fillRect(r.left, r.top, r.width, r.height); } continue;
        }
        if (seen(r)) {
          if (!/, 0\)$|^transparent$/.test(cs.backgroundColor)) { g.fillStyle = cs.backgroundColor; g.fillRect(r.left, r.top, r.width, r.height); }
          if (n.tagName === 'IMG' && n.complete && n.naturalWidth) media(n, r, n.naturalWidth, n.naturalHeight, cs.objectFit, +cs.opacity);
          if (n.tagName === 'CANVAS' && n.width) { var still = stills.get(n); if (still) media(still, r, still.width, still.height, 'fill', +cs.opacity); }
          [['Top', r.left, r.top, r.width, 0], ['Bottom', r.left, r.bottom, r.width, 1], ['Left', r.left, r.top, 0, 0], ['Right', r.right, r.top, 0, 1]].forEach(function (b) {
            var w = parseFloat(cs['border' + b[0] + 'Width']);
            if (!w || cs['border' + b[0] + 'Style'] === 'none') return;
            g.fillStyle = cs['border' + b[0] + 'Color'];
            if (b[3]) g.fillRect(b[1], b[2] - b[4] * w, b[3], w); else g.fillRect(b[1] - b[4] * w, b[2], w, r.height);
          });
        }
        if (n.tagName !== 'svg') walk(n);
      }
    })(document.body);
    return { W: W, H: H, px: g.getImageData(0, 0, W, H).data };
  }

  function toPoints(c, limit) {
    var lit = 0, i, n = c.W * c.H, px = c.px, x, y;
    function on(i) { return px[i + 3] > 20 && (px[i] + px[i + 1] + px[i + 2]) * px[i + 3] > 60 * 255; }
    for (i = 0; i < n; i++) if (on(i * 4)) lit++;
    var step = Math.max(1, Math.ceil(Math.sqrt(lit / limit)));
    var out = new Float32Array(Math.ceil(c.W / step) * Math.ceil(c.H / step) * 3), col = new Uint8Array(out.length / 3 * 4), k = 0;
    for (y = 0; y < c.H; y += step) for (x = 0; x < c.W; x += step) {
      i = (y * c.W + x) * 4; if (!on(i)) continue;
      out[k * 3] = x + step / 2; out[k * 3 + 1] = y + step / 2; out[k * 3 + 2] = Math.random();
      col[k * 4] = px[i]; col[k * 4 + 1] = px[i + 1]; col[k * 4 + 2] = px[i + 2]; col[k * 4 + 3] = px[i + 3]; k++;
    }
    return { n: k, step: step, pos: out.subarray(0, k * 3), col: col.subarray(0, k * 4) };
  }

  /* ---------- the points in flight ---------- */
  var VS = 'attribute vec3 a; attribute vec4 c; uniform vec2 res, o; uniform float t, size, back, far; varying vec4 v;' +
    'float h(float n){ return fract(sin(n) * 43758.5453); }' +
    'void main(){ vec2 p = a.xy; float r = a.z, d = distance(p, o) / far;' +
    ' float s = clamp((t - d * .45 - r * .18) / .37, 0., 1.); s = mix(s, 1. - s, back); float e = s * s * (3. - 2. * s) * s;' +
    ' vec2 q = p * .009; vec2 flow = vec2(sin(q.y * 2.1 + r * 2.) + sin(q.x * 1.3 - q.y), cos(q.x * 1.9 - r * 2.) + sin(q.y * 1.7 + q.x));' +
    ' float g = h(r * 91.7 + p.x) * 6.2832; vec2 away = normalize(p - o + .01);' +
    ' p += e * (flow * 70. + vec2(cos(g), sin(g)) * (30. + 130. * r) + away * 90. + vec2(0., -40.));' +
    ' gl_Position = vec4(p.x / res.x * 2. - 1., 1. - p.y / res.y * 2., 0., 1.); gl_PointSize = max(1., size * (1. - .35 * s));' +
    ' vec3 k = mix(c.rgb, vec3(1., .55, .94), smoothstep(0., .25, s) * (1. - smoothstep(.25, .9, s)) * .7);' +
    ' v = vec4(k, 1.) * c.a * (1. - smoothstep(.45, 1., s)); }';
  var FS = 'precision mediump float; varying vec4 v; void main(){ gl_FragColor = v; }';

  function fly(pts, W, H, origin, back, ms, done) {
    var cv = document.createElement('canvas'), dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.className = 'fx-page'; cv.setAttribute('aria-hidden', 'true'); cv.width = W * dpr; cv.height = H * dpr;
    cv.style.cssText = 'position:fixed;left:0;top:0;width:' + W + 'px;height:' + H + 'px;z-index:9999;pointer-events:none';
    var gl = cv.getContext('webgl', { antialias: false, premultipliedAlpha: true });
    if (!gl) return false;
    var pr = gl.createProgram();
    [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(function (s) { var o = gl.createShader(s[0]); gl.shaderSource(o, s[1]); gl.compileShader(o); gl.attachShader(pr, o); });
    gl.bindAttribLocation(pr, 0, 'a'); gl.bindAttribLocation(pr, 1, 'c'); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, pts.pos, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, pts.col, gl.STATIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 0, 0);
    function U(n) { return gl.getUniformLocation(pr, n); }
    gl.uniform2f(U('res'), W, H); gl.uniform2f(U('o'), origin[0], origin[1]); gl.uniform1f(U('size'), pts.step * dpr); gl.uniform1f(U('back'), back ? 1 : 0);
    gl.uniform1f(U('far'), Math.hypot(Math.max(origin[0], W - origin[0]), Math.max(origin[1], H - origin[1])));
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.viewport(0, 0, cv.width, cv.height);
    var ut = U('t'), t0 = 0;
    function draw(t) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform1f(ut, t); gl.drawArrays(gl.POINTS, 0, pts.n); }
    draw(0); root.appendChild(cv); root.classList.add('fx-hide');
    requestAnimationFrame(function f(now) {
      if (!t0) t0 = now;
      var t = Math.min(1, (now - t0) / ms); draw(t);
      if (t < 1) requestAnimationFrame(f); else { done(cv); }
    });
    return true;
  }

  /* a WebGL canvas can only be read in the frame it was drawn, and some skip frames: look for up to 8 */
  var stills = new Map();
  function snap(limit, cb) {
    var tries = 0, probe = document.createElement('canvas'), pg = probe.getContext('2d', { willReadFrequently: true });
    probe.width = probe.height = 24; stills.clear();
    var wait = [].filter.call(document.body.querySelectorAll('canvas'), function (c) { var r = c.getBoundingClientRect(); return c.width && r.width && r.bottom > 0 && r.top < window.innerHeight; });
    requestAnimationFrame(function first() { requestAnimationFrame(function look() {
      wait = wait.filter(function (c) {
        var k = document.createElement('canvas'), q = Math.min(1, window.innerWidth / c.width); k.width = Math.max(1, c.width * q); k.height = Math.max(1, c.height * q);
        try { k.getContext('2d').drawImage(c, 0, 0, k.width, k.height); } catch (e) { return false; }
        pg.clearRect(0, 0, 24, 24); pg.drawImage(k, 0, 0, 24, 24);
        var d = pg.getImageData(0, 0, 24, 24).data; for (var i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 45) { stills.set(c, k); return false; }
        return true;
      });
      if (wait.length && ++tries < 8) { requestAnimationFrame(look); return; }
      var c = capture(), p = toPoints(c, limit);
      stills.clear(); cb(c, p);
    }); });
  }
  var LIMIT = window.innerWidth < 768 ? 60000 : 160000, going = false;

  function leave(url, x, y) {
    if (going) return; going = true;
    var pre = document.createElement('link'); pre.rel = 'prefetch'; pre.href = url; document.head.appendChild(pre);
    var gone = false, go = function () { if (gone) return; gone = true; try { sessionStorage.setItem(FLAG, '1'); } catch (e) { /* private mode */ } location.href = url; };
    setTimeout(go, 1300);                                      // never hold the visitor
    try { snap(LIMIT, function (c, p) { if (!fly(p, c.W, c.H, [x, y], false, 560, go)) go(); }); } catch (e) { go(); }
  }
  function arrive() {
    var came = false; try { came = !!sessionStorage.getItem(FLAG); sessionStorage.removeItem(FLAG); } catch (e) { /* private mode */ }
    if (!came) { show(); return; }
    var safe = setTimeout(show, 2500), ready = document.fonts ? document.fonts.ready : Promise.resolve();
    Promise.race([ready, new Promise(function (r) { setTimeout(r, 400); })]).then(function () { setTimeout(function () {
      try {
        snap(LIMIT, function (c, p) {
          clearTimeout(safe);
          if (!fly(p, c.W, c.H, [c.W / 2, 0], true, 500, function (cv) { show(); requestAnimationFrame(function () { cv.remove(); }); })) show();
        });
      } catch (e) { show(); }
    }, 120); });
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('.navbar a[href]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank') return;
    if (a.origin !== location.origin || a.pathname === location.pathname) return;
    e.preventDefault();
    var r = a.getBoundingClientRect();
    leave(a.href, e.clientX || r.left + r.width / 2, e.clientY || r.top + r.height / 2);
  });
  window.addEventListener('pageshow', function (e) {          // back button: the page returns as it was left
    if (e.persisted) { going = false; show(); document.querySelectorAll('.fx-page').forEach(function (c) { c.remove(); }); }
  });
  arrive();

  /* ---------- the mouse: nodes joined by lines, like the solid in Works ---------- */
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  var PINK = '#ff8cf0', LILAC = '#b7bde8', BLUE = '#7d8bff', REACH = 95, GAP = 34;
  // nothing is drawn over the pieces, nor over the solid in Works, where the nodes are the works themselves
  var QUIET = '.vg-frame, .vz-stage, .vz-preview figure, .pj-hero, main img, iframe, dialog';
  var cv = document.createElement('canvas'), g = cv.getContext('2d'), D = Math.min(window.devicePixelRatio || 1, 2);
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9998;pointer-events:none';
  root.appendChild(cv);
  function size() { cv.width = window.innerWidth * D; cv.height = window.innerHeight * D; g.setTransform(D, 0, 0, D, 0, 0); }
  size(); window.addEventListener('resize', size);
  var nodes = [], raf = 0, last = 0, lx = null, ly = 0, way = 0;

  function frame(now) {
    raf = 0; var dt = Math.min(.05, Math.max(.001, (now - last) / 1000)), i, j, a, b, d; last = now;
    g.clearRect(0, 0, window.innerWidth, window.innerHeight);
    nodes = nodes.filter(function (n) { n.life -= .75 * dt; n.x += n.vx * dt; n.y += n.vy * dt; return n.life > 0; });
    g.lineWidth = 1; g.strokeStyle = BLUE;
    for (i = 0; i < nodes.length; i++) for (j = i + 1; j < nodes.length; j++) {
      a = nodes[i]; b = nodes[j]; d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < REACH) { g.globalAlpha = (1 - d / REACH) * Math.min(a.life, b.life); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
    }
    nodes.forEach(function (n) { g.globalAlpha = n.life; g.fillStyle = n.hot ? PINK : LILAC; g.beginPath(); g.arc(n.x, n.y, n.hot ? 2.4 : 1.9, 0, 7); g.fill(); });
    g.globalAlpha = 1;
    if (nodes.length) raf = requestAnimationFrame(frame);      // nothing runs while the mouse is still
  }
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse' || going) return;
    var x = e.clientX, y = e.clientY, el = e.target.closest ? e.target : null;
    if (lx !== null) way += Math.hypot(x - lx, y - ly);
    lx = x; ly = y;
    if (way < GAP || nodes.length > 80) return;
    way = 0;
    if (el && el.closest(QUIET)) return;
    nodes.push({ x: x, y: y, vx: (Math.random() - .5) * 18, vy: (Math.random() - .5) * 18, life: 1, hot: !!(el && el.closest('a, button')) });
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }, { passive: true });
})();
