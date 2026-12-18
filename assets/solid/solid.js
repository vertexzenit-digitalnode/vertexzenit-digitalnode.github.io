/* About: a solid made of points, turning slowly. Press it and the points burst from that spot and
   gather into another shape. The points are worked out here, nothing is downloaded. Without WebGL or
   scripts a still drawing is shown instead. */
(function () {
  'use strict';
  var ROOM = 1.7; // the canvas is this much larger than the button, so the points have where to fly
  var box = document.querySelector('.ab-solid');
  if (!box) return;
  function drawing() { box.innerHTML = '<img src="./assets/works/works-still.svg" alt="" width="600" height="600">'; }
  var cv = document.createElement('canvas'), gl = cv.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl || !window.IntersectionObserver) { drawing(); return; }
  var still = matchMedia('(prefers-reduced-motion: reduce)');
  var N = 44000, LAST = 2.1; // points, and seconds a change takes

  var VS = 'attribute vec4 a0, a1; attribute float r; uniform vec2 hit; uniform float t, b, born, px, room; varying vec3 col; varying float al;' +
    'float h(float n){ return fract(sin(n * 91.7) * 4375.5); }' +
    'vec3 turn(vec3 v){ float c = cos(t * .32), s = sin(t * .32); v = vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s); return vec3(v.x, v.y * .9 - v.z * .436, v.z * .9 + v.y * .436); }' +
    'void main(){ vec3 p = turn(a0.xyz), q = turn(a1.xyz); p += .004 * sin(t * (.6 + r) + r * 40. + vec3(0., 2., 4.));' +
    ' vec2 from = p.xy - hit; float far = length(from), m = b - far * .14;' +
    ' float o = 1. - pow(1. - clamp(m / .6, 0., 1.), 4.), form = smoothstep(0., 1., (m - .35 - r * .4) / .95), fly = o * (1. - form);' +
    ' vec3 dir = normalize(vec3(from + (vec2(h(r * 77. + a0.x * 9.), h(r * 53. + a0.y * 11.)) - .5) * .9, (h(r * 19. + a0.z * 5.) - .35) * 1.1));' +
    ' float g = fly * 1.1 * (r - .5); dir.xy = mat2(cos(g), sin(g), -sin(g), cos(g)) * dir.xy;' +
    ' p += dir * o * (.2 + .85 * h(r * 211. + a0.y * 3.)) * mix(1.2, .7, clamp(far, 0., 1.)); p = mix(p, q, form);' +
    ' float e = clamp(born * 1.5 - r * .5, 0., 1.); e = 1. - pow(1. - e, 4.); p *= mix(1.5 + r, 1., e);' +
    ' float k = 1. / (1. - min(p.z, 2.) * .22), tone = mix(a0.w, a1.w, form), near = clamp(.62 + .5 * p.z, .16, 1.); vec2 s = p.xy * k * .98 / room;' +
    ' gl_Position = vec4(s, 0., 1.); gl_PointSize = px * k * (.8 + .5 * tone);' +
    ' col = mix(mix(vec3(.36, .37, .86), vec3(.80, .82, 1.), tone * near), vec3(1., .55, .94), clamp(fly * .6 * step(.5, r) + .75 * step(.86, r), 0., 1.));' +
    ' al = (.16 + .7 * tone) * near * e * (1. - smoothstep(.6, .98, length(vec2(s.x, s.y * (s.y > 0. ? 1.38 : 1.))))); }';
  var FS = 'precision mediump float; varying vec3 col; varying float al; void main(){ float d = length(gl_PointCoord - .5);' +
    ' float m = smoothstep(.5, .3, d) * min(al, 1.); gl_FragColor = vec4(col * m, m); }';

  /* the shapes: each returns a point [x, y, z, brightness], bright on the edges and faint on the faces */
  var PHI = (1 + Math.sqrt(5)) / 2, TAU = Math.PI * 2, rnd = Math.random;
  function poly(verts, R) {
    var m = Math.hypot.apply(null, verts[0]); verts = verts.map(function (v) { return v.map(function (c) { return c / m * R; }); });
    function far(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
    var min = 9, E = [], F = [];
    verts.forEach(function (a, i) { verts.forEach(function (b, j) { if (j > i) min = Math.min(min, far(a, b)); }); });
    function near(a, b) { return far(a, b) < min * 1.01; }
    verts.forEach(function (a, i) { verts.forEach(function (b, j) { if (j > i && near(a, b)) { E.push([a, b]);
      verts.forEach(function (c, k) { if (k > j && near(a, c) && near(b, c)) F.push([a, b, c]); }); } }); });
    return function () {
      if (!F.length || rnd() < .6) { var e = E[rnd() * E.length | 0], t = rnd(); return [0, 1, 2].map(function (i) { return e[0][i] + (e[1][i] - e[0][i]) * t + (rnd() - .5) * .014; }).concat(.9); }
      var f = F[rnd() * F.length | 0], u = Math.sqrt(rnd()), v = rnd();
      return [0, 1, 2].map(function (i) { return f[0][i] * (1 - u) + f[1][i] * u * (1 - v) + f[2][i] * u * v; }).concat(.25);
    };
  }
  function signs(list) { // every change of sign
    var out = {}; list.forEach(function (v) { for (var i = 0; i < 8; i++) { var q = [0, 1, 2].map(function (k) { return v[k] ? v[k] * (i >> k & 1 ? -1 : 1) : 0; }); out[q.join()] = q; } });
    return Object.keys(out).map(function (k) { return out[k]; });
  }
  function grid(v, n) { return Math.round(v / TAU * n) / n * TAU; }
  var SHAPES = {
    tetrahedron: poly([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], .98),
    cube: poly(signs([[1, 1, 1]]), .95),
    octahedron: poly(signs([[1, 0, 0], [0, 1, 0], [0, 0, 1]]), .95),
    icosahedron: poly(signs([[0, 1, PHI], [1, PHI, 0], [PHI, 0, 1]]), .9),
    dodecahedron: poly(signs([[1, 1, 1], [0, 1 / PHI, PHI], [1 / PHI, PHI, 0], [PHI, 0, 1 / PHI]]), .9),
    sphere: function () { // parallels and meridians
      var a = rnd() * TAU, b = Math.acos(2 * rnd() - 1); if (rnd() < .5) b = grid(b, 24); else a = grid(a, 18);
      return [.85 * Math.sin(b) * Math.cos(a), .85 * Math.cos(b), .85 * Math.sin(b) * Math.sin(a), .6]; },
    torus: function () {
      var a = rnd() * TAU, b = rnd() * TAU; if (rnd() < .5) a = grid(a, 36); else b = grid(b, 12);
      var R = .62 + .28 * Math.cos(b); return [R * Math.cos(a), R * Math.sin(a), .28 * Math.sin(b), .6]; },
    knot: function () {
      var t = rnd() * TAU, b = rnd() * TAU, d = .075 * Math.cos(b), R = .54 + .25 * Math.cos(3 * t);
      return [(R + d) * Math.cos(2 * t), (R + d) * Math.sin(2 * t), .34 * Math.sin(3 * t) + .075 * Math.sin(b), .6]; }
  };
  var bag = [], now = '';
  function pick() { // all of them in random order before any repeats
    if (!bag.length) { bag = Object.keys(SHAPES).sort(function () { return rnd() - .5; }); if (bag[0] === now) bag.push(bag.shift()); }
    return (now = bag.shift());
  }
  function points(name) { var f = SHAPES[name], d = new Float32Array(N * 4); for (var i = 0; i < N; i++) d.set(f(), i * 4); return d; }

  function sh(type, code) { var s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  try {
    var pr = gl.createProgram(), U = {}; gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
  } catch (e) { drawing(); return; }
  ['hit', 't', 'b', 'born', 'px', 'room'].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
  function attr(name, len, data) { var l = gl.getAttribLocation(pr, name), b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, len, gl.FLOAT, false, 0, 0); return b; }
  function fill(b, data) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data); }
  var cur = points(pick()), b0 = attr('a0', 4, cur), b1 = attr('a1', 4, cur);
  attr('r', 1, new Float32Array(N).map(rnd));
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  var btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'ab-points'; btn.setAttribute('aria-label', 'A turning shape made of points. Press to change it');
  btn.appendChild(cv); box.textContent = ''; box.appendChild(btn);

  var T = 0, hitAt = -1, last = performance.now(), raf = 0, seen = true;
  cv.addEventListener('webglcontextlost', function () { seen = false; drawing(); });
  function draw() {
    var d = Math.min(devicePixelRatio || 1, 2), w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(U.b, hitAt < 0 ? 0 : T - hitAt); gl.uniform1f(U.room, ROOM); gl.uniform1f(U.t, T + 1.6);
    gl.uniform1f(U.born, still.matches ? 1 : Math.min(T / 1.8, 1)); gl.uniform1f(U.px, Math.max(1.5, w / ROOM / 300));
    gl.drawArrays(gl.POINTS, 0, btn.clientWidth < 320 ? N >> 1 : N);
  }
  function settle() { if (hitAt >= 0 && T - hitAt >= LAST) { fill(b0, cur); hitAt = -1; } } // the new shape becomes the current one
  function loop(t) { raf = 0; if (t - last > 14) { T += Math.min((t - last) / 1000, .05); last = t; settle(); draw(); } go(); }
  function go() { if (!raf && seen && !document.hidden && !still.matches) raf = requestAnimationFrame(loop); }
  btn.addEventListener('click', function (e) {
    if (still.matches) { cur = points(pick()); fill(b0, cur); fill(b1, cur); draw(); return; } // calm: a plain change
    if (T < 1.4 || hitAt >= 0) return; // let it come together first
    var r = btn.getBoundingClientRect(), key = e.detail === 0; // from the keyboard: from the middle
    gl.uniform2f(U.hit, key ? 0 : ((e.clientX - r.left) / r.width * 2 - 1) / .98, key ? 0 : (1 - (e.clientY - r.top) / r.height * 2) / .98);
    cur = points(pick()); fill(b1, cur); hitAt = T; go();
  });
  new IntersectionObserver(function (e) { seen = e[0].isIntersecting; last = performance.now(); go(); }).observe(cv);
  document.addEventListener('visibilitychange', function () { last = performance.now(); go(); });
  still.addEventListener('change', function () { draw(); go(); });
  addEventListener('resize', draw); draw(); go();
})();
