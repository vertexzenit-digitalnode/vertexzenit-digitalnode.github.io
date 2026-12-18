/* Two effects, without libraries: pages that break up in a glitch when a tab of the menu is pressed, a
   different one each time, whole on the first change of a visit and brief after that; and, on the home
   page only, a trail of nodes that follows the mouse.

   The page is redrawn on a canvas (text, images, canvases, hairlines) and a shader breaks that picture.
   The next page comes together with the same fault, backwards. All pages share the same dark ground,
   so the jump between them is not seen. */
(function () {
  'use strict';
  var root = document.documentElement;
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FLAG = 'vz-fx-in', SEEN = 'vz-fx-seen', OUT = [620, 240], IN = [560, 220]; // ms: the first glitch of the visit, and the next ones
  function show() { root.classList.remove('fx-hide'); }
  if (calm) { show(); return; }

  /* ---------- the page as pixels ---------- */
  function capture() {
    var W = root.clientWidth, H = window.innerHeight;
    var cv = document.createElement('canvas'), D2 = Math.min(window.devicePixelRatio || 1, 2); cv.width = W * D2; cv.height = H * D2;
    var g = cv.getContext('2d'); g.scale(D2, D2);
    function seen(r) { return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < H && r.right > 0 && r.left < W; }
    function media(el, r, w, h, fit, alpha) {
      var k = fit === 'cover' ? Math.max(r.width / w, r.height / h) : fit === 'contain' ? Math.min(r.width / w, r.height / h) : 0;
      var dw = k ? w * k : r.width, dh = k ? h * k : r.height;
      g.save(); g.globalAlpha = alpha; g.beginPath(); g.rect(r.left, r.top, r.width, r.height); g.clip();
      try { g.drawImage(el, r.left + (r.width - dw) / 2, r.top + (r.height - dh) / 2, dw, dh); } catch (e) { /* not drawable */ }
      g.restore();
    }
    function text(node, cs) {
      var s = node.data, re = /[^\s\-–—]+[\-–—]*|[\-–—]+/g, m, range = document.createRange();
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
    var over = []; // what floats over the page, such as the menu, is drawn last
    function walk(el, only) {
      for (var n = only || el.firstChild; n; n = only ? null : n.nextSibling) {
        if (n.nodeType === 3) { if (n.data.trim()) text(n, getComputedStyle(el)); continue; }
        if (n.nodeType !== 1 || /^(SCRIPT|STYLE|NOSCRIPT|DIALOG)$/.test(n.tagName)) continue;
        var cs = getComputedStyle(n);
        if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
        if (!only && cs.position === 'fixed' && +cs.zIndex > 0) { over.push(n); continue; }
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
    }
    walk(document.body);
    over.forEach(function (n) { walk(n.parentNode, n); });
    return { W: W, H: H, cv: cv };
  }

  /* ---------- the glitches: one shader, five ways to break. k goes from 0 (the page) to 1 (nothing) ---------- */
  var KINDS = 5; // 0 slices, 1 blocks, 2 drag, 3 lost sync, 4 mosaic
  var VS = 'attribute vec2 a; varying vec2 u; void main(){ u = vec2(a.x * .5 + .5, .5 - a.y * .5); gl_Position = vec4(a, 0., 1.); }';
  var FS = 'precision highp float; varying vec2 u; uniform sampler2D tex; uniform vec2 res, o; uniform float k, tick, seed; uniform int kind;' +
    'const vec3 BG = vec3(.008, .004, .031), PINK = vec3(1., .55, .94), BLUE = vec3(.49, .545, 1.);' +
    'float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031 + seed); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }' +
    'vec3 page(vec2 p){ if (p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1.) return BG; vec4 c = texture2D(tex, p); return c.rgb + BG * (1. - c.a); }' +
    'vec3 split(vec2 p, float d){ return vec3(page(p + vec2(d, 0.)).r, page(p).g, page(p - vec2(d, 0.)).b); }' +
    'float luma(vec3 c){ return dot(c, vec3(.3, .5, .2)); }' +
    'void main(){ vec2 px = u * res; vec3 c = BG;' +
    ' float near = 1. - clamp(distance(px, o) / length(res), 0., 1.), q = clamp(k * 1.3 - .3 * (1. - near), 0., 1.);' + // it starts at the pressed tab

    // slices: bands of several heights torn sideways, the colours apart
    ' if (kind == 0) { float b = floor(px.y / (h(vec2(floor(px.y / 90.), 3.)) < .5 ? 46. : 11.)), r = h(vec2(b, tick)), on = step(r, q * 1.5);' +
    '  float sh = (h(vec2(b, tick + 9.)) - .5) * on * (.06 + q * .9); c = split(vec2(u.x + sh, u.y), on * (.004 + .03 * q));' +
    '  float gone = step(.28 + .7 * h(vec2(b, 5.)), q); c = mix(c, BG, gone);' +
    '  c += gone * step(.93, h(vec2(b, tick + 2.))) * step(abs(u.x - h(vec2(b, tick))), .16 * (1. - q)) * mix(BLUE, PINK, h(vec2(b, 1.))) * .8; }' +

    // blocks: pieces of the page in the wrong place, as in a broken video file
    ' else if (kind == 1) { vec2 s = h(floor(px / 128.) + 7.) < .45 ? vec2(64., 32.) : vec2(128., 64.); vec2 b = floor(px / s); float on = step(h(b + tick * 3.1), q * 1.4);' +
    '  vec2 to = (vec2(h(b + tick), h(b + tick + 4.)) - .5) * on * (.1 + .7 * q); c = split(u + floor(to * res / 16.) * 16. / res, on * .012);' +
    '  vec3 flat_ = page((floor(px / 16.) + .5) * 16. / res + to); c = mix(c, flat_ * mix(BLUE, PINK, h(b)) * 1.5, on * step(.6, h(b + tick + 8.)));' +
    '  c = mix(c, BG, step(.25 + .72 * h(b + 2.), q)); }' +

    // drag: a front goes down the page and pulls every column into a long trail
    ' else if (kind == 2) { float w = floor(px.x / 3.), n = h(vec2(w, 1.)) * .22 + h(vec2(floor(w / 9.), 2.)) * .24, f = k * 1.7 - .04 - n, d = f - u.y;' +
    '  if (d < 0.) c = split(u, .02 * smoothstep(-.12, 0., d)); else { vec3 e = page(vec2(u.x, clamp(f, 0., 1.))); e = max(e, page(vec2(u.x, clamp(f - .03, 0., 1.))) * .8);' +
    '   float len = .12 + .5 * h(vec2(w, 4.)); c = mix(BG, e * mix(vec3(1.), mix(BLUE, PINK, h(vec2(floor(w / 5.), 6.))) * 1.3, smoothstep(0., .25, d)), smoothstep(len, 0., d) * step(f, 1.25)); } }' +

    // lost sync: the picture rolls and bends like an analogue signal, then shuts to a line
    ' else if (kind == 3) { float shut = smoothstep(.62, .96, k), open = 1. - shut, y = (u.y - .5) / max(open * open, .004) + .5, in_ = step(0., y) * step(y, 1.);' +
    '  float roll = smoothstep(.12, .6, k), yy = fract(y + roll * roll * 1.6), bend = sin(yy * 9. + tick * .9) * .03 + (h(vec2(floor(yy * res.y / 3.), tick)) - .5) * .09;' +
    '  bend += step(.9, h(vec2(floor(yy * 14.), tick))) * .22; c = split(vec2(u.x + bend * smoothstep(0., .5, k), yy), .016 * smoothstep(0., .4, k));' +
    '  c *= 1. - .45 * smoothstep(0., .3, k) * step(.5, fract(px.y / 4.)); c += (h(px + tick) - .5) * .16 * roll; c *= in_;' +
    '  float half_ = .5 * (1. - smoothstep(.9, 1., k)); c += shut * exp(-pow((u.y - .5) * res.y / 2.2, 2.)) * step(abs(u.x - .5), half_) * mix(BLUE, PINK, u.x) * .9; c = max(c, BG); }' +

    // mosaic: the page loses resolution by zones, down to a few big cells that go out
    ' else { vec2 zone = (floor(px / 128.) + .5) * 128.; q = clamp(k * 1.3 - .3 * distance(zone, o) / length(res), 0., 1.); float z = h(floor(px / 256.) + 1.), s = pow(2., floor(clamp(q * 1.5 + z * .5 - .12, 0., 1.) * 6.) + 1.); s = q < .04 ? 1. : s; vec2 b = floor(px / s); vec2 m = (b + .5) * s / res;' +
    '  vec3 e = page(m); if (s > 4.) { vec2 j = vec2(s) * .25 / res; e = max(max(page(m + j), page(m - j)), max(page(m + vec2(j.x, -j.y)), page(m + vec2(-j.x, j.y)))); }' +
    '  float l = floor(luma(e) * 5. + .5) / 5.; vec3 t = mix(BLUE * .55, mix(PINK, vec3(.95), step(.7, l)), smoothstep(.1, .6, l)) * l * 1.3; c = mix(e, t, step(8., s));' +
    '  c = mix(c, BG, step(.3 + .68 * h(b + s), q)); }' +
    ' gl_FragColor = vec4(mix(c, BG, smoothstep(.94, 1., k)), 1.); }';

  function breakUp(shot, kind, origin, back, ms, done) {
    var W = shot.W, H = shot.H, cv = document.createElement('canvas');
    cv.className = 'fx-page'; cv.setAttribute('aria-hidden', 'true'); cv.width = shot.cv.width; cv.height = shot.cv.height;
    cv.style.cssText = 'position:fixed;left:0;top:0;width:' + W + 'px;height:' + H + 'px;z-index:9999;pointer-events:none';
    var gl = cv.getContext('webgl', { antialias: false, alpha: false });
    if (!gl) return false;
    var pr = gl.createProgram();
    [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(function (s) { var o = gl.createShader(s[0]); gl.shaderSource(o, s[1]); gl.compileShader(o); gl.attachShader(pr, o); });
    gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, shot.cv);
    [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (p) { gl.texParameteri(gl.TEXTURE_2D, p[0], p[1]); });
    function U(n) { return gl.getUniformLocation(pr, n); }
    gl.uniform2f(U('res'), W, H); gl.uniform2f(U('o'), origin[0], origin[1]); gl.uniform1i(U('kind'), kind); gl.uniform1f(U('seed'), Math.random() * .9);
    gl.viewport(0, 0, cv.width, cv.height);
    var uk = U('k'), ut = U('tick'), t0 = 0;
    function draw(t) { gl.uniform1f(uk, back ? 1 - t : t); gl.uniform1f(ut, Math.floor(t * ms / 70)); gl.drawArrays(gl.TRIANGLES, 0, 3); } // the faults jump 14 times a second
    draw(0); root.appendChild(cv); root.classList.add('fx-hide');
    requestAnimationFrame(function f(now) {
      if (!t0) t0 = now;
      var t = Math.min(1, (now - t0) / ms); draw(t);
      if (t < 1) requestAnimationFrame(f); else done(cv);
    });
    return true;
  }
  function pickKind() { // all of them in random order before any repeats
    var left = []; try { left = (sessionStorage.getItem('vz-fx-left') || '').split('').filter(Boolean); } catch (e) { /* private mode */ }
    if (!left.length) for (var i = 0; i < KINDS; i++) left.splice(Math.random() * (left.length + 1) | 0, 0, String(i));
    var it = left.shift(); try { sessionStorage.setItem('vz-fx-left', left.join('')); } catch (e) { /* private mode */ }
    return +it;
  }

  /* a WebGL canvas can only be read in the frame it was drawn, and some skip frames: look for up to 8 */
  var stills = new Map();
  function snap(cb) {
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
      var c = capture(); stills.clear(); cb(c);
    }); });
  }
  var going = false;

  function leave(url, x, y) {
    if (going) return; going = true;
    var kind = pickKind(), brief = 0;
    try { brief = sessionStorage.getItem(SEEN) ? 1 : 0; sessionStorage.setItem(SEEN, '1'); } catch (e) { /* private mode */ }
    var pre = document.createElement('link'); pre.rel = 'prefetch'; pre.href = url; document.head.appendChild(pre);
    var gone = false, go = function () { if (gone) return; gone = true; try { sessionStorage.setItem(FLAG, 'k' + kind + brief); } catch (e) { /* private mode */ } location.href = url; };
    setTimeout(go, 1300);                                      // never hold the visitor
    try { snap(function (c) { if (!breakUp(c, kind, [x, y], false, OUT[brief], go)) go(); }); } catch (e) { go(); }
  }
  function arrive() {
    var came = ''; try { came = sessionStorage.getItem(FLAG) || ''; sessionStorage.removeItem(FLAG); } catch (e) { /* private mode */ }
    if (!came) { show(); return; }
    var safe = setTimeout(show, 2500), ready = document.fonts ? document.fonts.ready : Promise.resolve();
    Promise.race([ready, new Promise(function (r) { setTimeout(r, 400); })]).then(function () { setTimeout(function () {
      try {
        snap(function (c) {
          clearTimeout(safe);
          if (!breakUp(c, +came.charAt(1) || 0, [c.W / 2, 0], true, IN[+came.charAt(2) || 0], function (cv) { show(); requestAnimationFrame(function () { cv.remove(); }); })) show();
        });
      } catch (e) { show(); }
    }, came.charAt(2) === '1' ? 40 : 120); });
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

  /* ---------- the mouse, on the home page only: nodes joined by lines, like the solid in Works ---------- */
  if (!document.getElementById('datageo') || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  var PINK = '#ff8cf0', LILAC = '#b7bde8', BLUE = '#7d8bff', REACH = 95, GAP = 34;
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
    nodes.push({ x: x, y: y, vx: (Math.random() - .5) * 18, vy: (Math.random() - .5) * 18, life: 1, hot: !!(el && el.closest('a, button')) });
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }, { passive: true });
})();
