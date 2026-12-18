/* About: the portrait as a cloud of points. It faces the visitor; now and then a wave runs
   through it, and a click bursts it from that spot gathers it into a solid, a different one each
   time, and brings the face back. Without WebGL, the photo
   is shown instead, and only then downloaded. */
(function () {
  'use strict';
  var ROOM = 1.7; // the canvas is this much larger than the portrait, so the points have where to fly
  var box = document.querySelector('.ab-photo'), src = box && box.getAttribute('data-points');
  if (!src) return;
  var alt = box.getAttribute('data-alt') || '';
  function photo() {
    if (box.querySelector('img')) return;
    var i = new Image(); i.alt = alt; i.width = 1280; i.height = 720; i.src = box.getAttribute('data-photo');
    box.textContent = ''; box.appendChild(i);
  }
  var cv = document.createElement('canvas'), gl = cv.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl || !window.fetch || !window.IntersectionObserver) { photo(); return; }
  var still = matchMedia('(prefers-reduced-motion: reduce)');

  var VS = 'attribute vec3 p0; attribute vec2 a; attribute vec3 g0; uniform vec2 hit; uniform float t, wave, born, px, burst, room, spin; varying vec3 col; varying float al;' +
    'float h(float n){ return fract(sin(n * 91.7) * 4375.5); }' +
    'void main(){ float r = a.y; vec3 p = p0 * 2.04794; vec3 q = p;' +
    // the wave: a front that climbs the face, pushes the points out and lights them
    ' float d = (p.y - wave) / .07; float w = exp(-d * d);' +
    ' q.z += w * (.05 + .13 * r * r); q.x += w * .05 * (h(floor(p.y * 46.) + floor(t * 9.)) - .5);' +
    ' q += .004 * sin(t * (.6 + r) + r * 40. + vec3(0., 2., 4.));' +
    // birth: from a scattered cloud to the portrait
    ' float e = clamp(born * 1.5 - r * .5, 0., 1.); e = 1. - pow(1. - e, 4.);' +
    ' vec3 s = vec3(h(r * 255. + p.x * 13.) - .5, h(r * 99. + p.y * 17.) - .5, h(r * 31. + p.x * 7.) - .5) * 2.6; q = mix(s, q, e);' +
    // the burst: out from the spot that was pressed, nearest points first, then back one by one
    ' vec2 from = p.xy - hit; float far = length(from), b = burst - far * .16;' +
    ' float out1 = 1. - pow(1. - clamp(b / .7, 0., 1.), 4.), form = smoothstep(0., 1., (b - .5 - r * .4) / 1.), back = smoothstep(0., 1., (b - 3.3 - r * .6) / 1.3);' +
    ' float f = out1 * (1. - form), away = out1 * (1. - back), solid = form * (1. - back); w *= 1. - away;' +
    ' vec3 dir = normalize(vec3(from + (vec2(h(r * 77. + p.x * 9.), h(r * 53. + p.y * 11.)) - .5) * .9, (h(r * 19. + p.x * 5.) - .35) * 1.1));' +
    ' float ang = f * (1. - out1 * .5) * 1.2 * (r - .5); dir.xy = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * dir.xy;' +
    ' vec3 home = q; q += dir * out1 * (.25 + .95 * h(r * 211. + p.y * 3.)) * mix(1.25, .7, clamp(far, 0., 1.));' +
    // the solid turns on its own axis
    ' vec3 s3 = g0; float c1 = cos(spin), s1 = sin(spin); s3 = vec3(s3.x * c1 + s3.z * s1, s3.y, s3.z * c1 - s3.x * s1); s3 = vec3(s3.x, s3.y * .9 - s3.z * .436, s3.z * .9 + s3.y * .436);' +
    ' q = mix(mix(q, s3, form), home, back);' +
    ' float k = 1. / (1. - min(q.z, 2.) * .22); vec2 o = q.xy * k * .98 / room; gl_Position = vec4(o, 0., 1.);' +
    ' gl_PointSize = px * k * (.75 + .6 * a.x + .9 * w);' +
    ' vec3 c = mix(vec3(.22,.20,.62), vec3(.52,.54,1.), smoothstep(.08,.5,a.x)); c = mix(c, vec3(.93,.94,1.), smoothstep(.5,.95,a.x));' +
    ' col = mix(c, vec3(1.,.55,.94), clamp(w * .9 + f * .55 * step(.55, r) + solid * .8 * step(.82, r), 0., 1.)); al = (.28 + .72 * a.x + .3 * w) * e; al = mix(al, (.35 + .5 * a.x) * (.75 + .6 * q.z), solid);' +
    ' al *= 1. - smoothstep(.6, .98, length(vec2(o.x, o.y * (o.y > 0. ? 1.38 : 1.)))); }';
  var FS = 'precision mediump float; varying vec3 col; varying float al; void main(){ float d = length(gl_PointCoord - .5);' +
    ' float m = smoothstep(.5, .3, d) * min(al, 1.); gl_FragColor = vec4(col * m, m); }';

  /* the solids: points on the edges and, fewer, on the faces. Each returns a list of n points in a radius of about .8 */
  var PHI = (1 + Math.sqrt(5)) / 2, rnd = Math.random;
  function poly(verts, R) {
    var m = Math.sqrt(verts[0].reduce(function (a, c) { return a + c * c; }, 0)); verts = verts.map(function (v) { return v.map(function (c) { return c / m * R; }); });
    function far(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
    var min = 9, E = [], F = [];
    verts.forEach(function (a, i) { verts.forEach(function (b, j) { if (j > i) min = Math.min(min, far(a, b)); }); });
    function near(a, b) { return far(a, b) < min * 1.01; }
    verts.forEach(function (a, i) { verts.forEach(function (b, j) { if (j > i && near(a, b)) { E.push([a, b]);
      verts.forEach(function (c, k) { if (k > j && near(a, c) && near(b, c)) F.push([a, b, c]); }); } }); });
    return function () {
      if (!F.length || rnd() < .6) { var e = E[rnd() * E.length | 0], t = rnd(); return [0, 1, 2].map(function (i) { return e[0][i] + (e[1][i] - e[0][i]) * t + (rnd() - .5) * .016; }); }
      var f = F[rnd() * F.length | 0], u = Math.sqrt(rnd()), v = rnd();
      return [0, 1, 2].map(function (i) { return f[0][i] * (1 - u) + f[1][i] * u * (1 - v) + f[2][i] * u * v; });
    };
  }
  function signs(list) { // every change of sign
    var out = []; list.forEach(function (v) { for (var i = 0; i < 8; i++) { var q = [v[0] * (i & 1 ? -1 : 1), v[1] * (i & 2 ? -1 : 1), v[2] * (i & 4 ? -1 : 1)];
      if (!out.some(function (o) { return o[0] === q[0] && o[1] === q[1] && o[2] === q[2]; })) out.push(q); } }); return out;
  }
  var SOLIDS = {
    tetrahedron: poly([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], .95),
    cube: poly(signs([[1, 1, 1]]), .95),
    octahedron: poly(signs([[1, 0, 0], [0, 1, 0], [0, 0, 1]]), .92),
    icosahedron: poly(signs([[0, 1, PHI], [1, PHI, 0], [PHI, 0, 1]]), .88),
    dodecahedron: poly(signs([[1, 1, 1], [0, 1 / PHI, PHI], [1 / PHI, PHI, 0], [PHI, 0, 1 / PHI]]), .88),
    sphere: function () { // parallels and meridians
      var a = rnd() * 6.2832, b = Math.acos(2 * rnd() - 1); if (rnd() < .5) b = Math.round(b / Math.PI * 12) / 12 * Math.PI; else a = Math.round(a / 6.2832 * 18) / 18 * 6.2832;
      return [.82 * Math.sin(b) * Math.cos(a), .82 * Math.cos(b), .82 * Math.sin(b) * Math.sin(a)]; },
    torus: function () {
      var a = rnd() * 6.2832, b = rnd() * 6.2832; if (rnd() < .5) a = Math.round(a / 6.2832 * 36) / 36 * 6.2832; else b = Math.round(b / 6.2832 * 12) / 12 * 6.2832;
      var R = .6 + .27 * Math.cos(b); return [R * Math.cos(a), R * Math.sin(a), .27 * Math.sin(b)]; },
    knot: function () {
      var t = rnd() * 6.2832, b = rnd() * 6.2832, d = .07, R = .52 + .24 * Math.cos(3 * t);
      return [R * Math.cos(2 * t) + d * Math.cos(b) * Math.cos(2 * t), R * Math.sin(2 * t) + d * Math.cos(b) * Math.sin(2 * t), .32 * Math.sin(3 * t) + d * Math.sin(b)]; }
  };
  var bag = [], before = '';
  function pickSolid() { // all of them in random order before any repeats
    if (!bag.length) { bag = Object.keys(SOLIDS).sort(function () { return rnd() - .5; }); if (bag[0] === before) bag.push(bag.shift()); }
    return (before = bag.shift());
  }

  function sh(type, code) { var s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }

  fetch(src).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(function (buf) {
    var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
    var n = buf.byteLength / 8, U = {};
    ['hit', 't', 'wave', 'born', 'px', 'burst', 'room', 'spin'].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
    var P = gl.getAttribLocation(pr, 'p0'), A = gl.getAttribLocation(pr, 'a');
    gl.enableVertexAttribArray(P); gl.vertexAttribPointer(P, 3, gl.SHORT, true, 8, 0);
    gl.enableVertexAttribArray(A); gl.vertexAttribPointer(A, 2, gl.UNSIGNED_BYTE, true, 8, 6);
    var G = gl.getAttribLocation(pr, 'g0'), gbuf = gl.createBuffer(), goal = new Float32Array(n * 3);
    gl.bindBuffer(gl.ARRAY_BUFFER, gbuf); gl.bufferData(gl.ARRAY_BUFFER, goal, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(G); gl.vertexAttribPointer(G, 3, gl.FLOAT, false, 12, 0);
    function aim(name) { var f = SOLIDS[name]; for (var i = 0; i < n; i++) { var v = f(); goal[i * 3] = v[0]; goal[i * 3 + 1] = v[1]; goal[i * 3 + 2] = v[2]; }
      gl.bindBuffer(gl.ARRAY_BUFFER, gbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, goal); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'ab-points'; btn.setAttribute('aria-label', alt + (still.matches ? '' : '. Press to scatter the points'));
    btn.appendChild(cv); box.textContent = ''; box.appendChild(btn);
    cv.addEventListener('webglcontextlost', function () { seen = false; photo(); });

    var T = 0, hitAt = -99, last = performance.now(), raf = 0, seen = true;
    function size() { var d = Math.min(devicePixelRatio || 1, 2), w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h); return w; }
    function draw() {
      var w = size(), q = still.matches, c = (T - 5) % 11;
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(U.burst, q ? 99 : T - hitAt); gl.uniform1f(U.room, ROOM); gl.uniform1f(U.spin, .5 + (T - hitAt) * .75);
      gl.uniform1f(U.t, q ? 0 : T); gl.uniform1f(U.wave, q || c < 0 || c > 3 ? 9 : -1.15 + c * .8);
      gl.uniform1f(U.born, q ? 1 : Math.min(T / 2.4, 1)); gl.uniform1f(U.px, Math.max(1.5, w / ROOM / 300));
      gl.drawArrays(gl.POINTS, 0, btn.clientWidth < 320 ? n >> 1 : n); // the points are in random order: half is enough on a phone
    }
    function loop(now) {
      raf = 0;
      var busy = T < 2.6 || T - hitAt < 5.4 || (T - 5) % 11 < 3; // 60 frames a second while something happens, 30 at rest
      if (now - last < (busy ? 15 : 31)) { go(); return; }
      T += Math.min((now - last) / 1000, .05); last = now; draw(); go(); }
    function go() { if (!raf && seen && !document.hidden && !still.matches) raf = requestAnimationFrame(loop); }
    btn.addEventListener('click', function (e) {
      if (still.matches || T < 2.4 || T - hitAt < 5.4) return; // let it come together first
      var r = btn.getBoundingClientRect(), key = e.detail === 0; // from the keyboard: the middle of the face
      gl.uniform2f(U.hit, key ? 0 : ((e.clientX - r.left) / r.width * 2 - 1) / .98, key ? 0 : (1 - (e.clientY - r.top) / r.height * 2) / .98);
      aim(pickSolid()); hitAt = T; go();
    });
    new IntersectionObserver(function (e) { seen = e[0].isIntersecting; last = performance.now(); go(); }).observe(cv);
    document.addEventListener('visibilitychange', function () { last = performance.now(); go(); });
    still.addEventListener('change', function () { draw(); go(); });
    addEventListener('resize', draw); draw(); go();
  }).catch(function (e) { photo(); if (window.console) console.warn('portrait:', e.message); });
})();
