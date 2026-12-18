/* About: a solid made of points, turning slowly. Press it and the points burst from that spot and
   gather into another shape. Where the mouse passes it melts and flows like lava, then
   sets again in its shape. On touch screens a press melts it whole, and the next shape comes out of the lava. The points are worked out here,
   nothing is downloaded. Without WebGL or scripts a still drawing is shown instead. */
(function () {
  'use strict';
  var ROOM = 1.7; // the canvas is this much larger than the button, so the points have where to fly
  var box = document.querySelector('.ab-solid');
  if (!box) return;
  function drawing() { box.innerHTML = '<img src="./assets/works/works-still.svg" alt="" width="600" height="600">'; }
  var cv = document.createElement('canvas'), gl = cv.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl || !window.IntersectionObserver) { drawing(); return; }
  var still = matchMedia('(prefers-reduced-motion: reduce)');
  var MOUSE = matchMedia('(hover: hover) and (pointer: fine)').matches; // without a mouse a press melts instead of bursting
  var FLOW = MOUSE && !!gl.getExtension('OES_texture_float') && gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) > 0;
  var N = 64000, FEW = 22000, LAST = MOUSE ? 4 : 3; // points, and seconds a change takes

  var VS = (FLOW ? '#define FLOW\n' : '') + (MOUSE ? '' : '#define POUR\n') + 'attribute vec4 a0, a1; attribute float r; uniform vec2 hit; uniform float t, b, born, px, room, melt, pass; varying float liq; varying vec3 col; varying float al;' +
    'float h(float n){ return fract(sin(n * 91.7) * 4375.5); }' +
    'vec3 turn(vec3 v){ float c = cos(t * .32), s = sin(t * .32); v = vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s); return vec3(v.x, v.y * .9 - v.z * .436, v.z * .9 + v.y * .436); }' +
    // the flow at a spot: where the matter there has been carried (xy) and how hot it is (z)
    '\n#ifdef FLOW\nuniform sampler2D flow; vec3 at4(vec2 i){ return texture2D(flow, (clamp(i, 0., 63.) + .5) / 64.).xyz; }' +
    'vec3 carried(vec2 p){ vec2 g = (p / 3. + .5) * 64. - .5, i = floor(g), f = g - i; f = f * f * (3. - 2. * f); return mix(mix(at4(i), at4(i + vec2(1., 0.)), f.x), mix(at4(i + vec2(0., 1.)), at4(i + 1.), f.x), f.y); }\n#endif\n' +
    'void main(){ vec3 p = turn(a0.xyz), q = turn(a1.xyz); p += .004 * sin(t * (.6 + r) + r * 40. + vec3(0., 2., 4.)); float w = 0.;\n#ifdef POUR\n' +
    // touch: it melts from the finger outwards into one heavy drop that rolls, and runs out into the next shape
    ' float far = length(p.xy - hit), fly = 0., melted = smoothstep(0., 1., (b - far * .28) / .85), form = smoothstep(0., 1., (b - 1.25 - .3 * (.5 - .5 * q.y) - .15 * r) / 1.05);' +
    ' vec3 n = normalize(p + .5 * (vec3(h(r * 37.), h(r * 67.), h(r * 97.)) - .5)); float roll = 1. + .26 * sin(n.x * 2.4 + t * 2.6) + .2 * sin(n.y * 3.2 - t * 2.1 + 1.) + .12 * sin(n.z * 3.6 + t * 3.1);' +
    ' vec3 drop = n * .66 * roll * pow(h(r * 211. + a0.x), .5); drop.y -= .10 + .16 * smoothstep(.2, 0., abs(n.x - .25 * sin(t))) * max(0., -n.y);' +
    ' p.y -= .22 * melted * (1. - melted) * 4. * (.3 + r); p = mix(p, drop, melted); vec3 way = mix(p, q, form); way.xy += .16 * form * (1. - form) * 4. * vec2(sin(q.y * 3. + t * 2.), sin(q.x * 3. - t * 1.7)); p = way;' +
    ' w = smoothstep(0., .5, b - far * .28) * (1. - smoothstep(1.9, 2.95, b - .05 * r)); p += w * form * .07 * (vec3(h(r * 31.), h(r * 59.), h(r * 83.)) - .5);\n#else\n' +
    ' vec2 from = p.xy - hit; float far = length(from), m = max(0., b - far * .4);' +
    ' float o = smoothstep(0., 1., m / 1.7), form = smoothstep(0., 1., (m - 1.05 - r * .45) / 1.7), fly = o * (1. - form);' +
    ' vec3 dir = normalize(vec3(from + (vec2(h(r * 77. + a0.x * 9.), h(r * 53. + a0.y * 11.)) - .5) * .9, (h(r * 19. + a0.z * 5.) - .35) * 1.1));' +
    ' float g = o * (.9 + .7 * (r - .5)) * (1. - .5 * far); dir.xy = mat2(cos(g), sin(g), -sin(g), cos(g)) * dir.xy;' +
    ' p += dir * o * (.2 + .85 * h(r * 211. + a0.y * 3.)) * mix(1.2, .7, clamp(far, 0., 1.)); p = mix(p, q, form);\n#endif\n' +
    ' float e = clamp(born * 1.5 - r * .5, 0., 1.); e = 1. - pow(1. - e, 4.); p *= mix(1.5 + r, 1., e);' +
    '\n#ifdef FLOW\nif (melt > .5) { vec3 c = carried(p.xy / (1. - min(p.z, 2.) * .22)); w = clamp(c.z, 0., 1.);' +
    '  vec3 fat = vec3(h(r * 37. + a0.x * 3.), h(r * 67. + a0.y * 5.), h(r * 97. + a0.z * 7.)) - .5; p.xy += c.xy; p += fat * w * .13; }\n#endif\n' + // hot matter swells
    ' float k = 1. / (1. - min(p.z, 2.) * .22), tone = mix(a0.w, a1.w, form), near = clamp(.62 + .5 * p.z, .16, 1.); vec2 s = p.xy * k * .98 / room;' +
    ' gl_Position = vec4(s, 0., 1.); gl_PointSize = px * k * (.8 + .5 * tone);' +
    ' col = mix(mix(vec3(.36, .37, .86), vec3(.80, .82, 1.), tone * near), vec3(1., .55, .94), clamp((fly * .6 + w * .9) * step(.5, r) + .75 * step(.86, r), 0., 1.));' +
    ' al = (.16 + .7 * tone) * near * e * (1. - smoothstep(.6, .98, length(vec2(s.x, s.y * (s.y > 0. ? 1.38 : 1.)))));' +
    ' al *= 1. - .8 * smoothstep(.1, .6, w); liq = 0.; if (pass > .5) { liq = smoothstep(.03, .28, w) * e * (1. - fly); col = vec3(w, near, 0.); gl_PointSize = px * k * (3.4 + 3.2 * w)' + (MOUSE ? '' : ' * (1. + 1.1 * melted * (1. - form))') + '; if (liq < .01) gl_Position = vec4(2., 2., 0., 1.); } }';
  var FS = 'precision mediump float; varying vec3 col; varying float al, liq; void main(){ float d = length(gl_PointCoord - .5);' +
    ' if (liq > 0.) { float q = max(0., 1. - d * 2.); q *= q * liq * ' + (MOUSE ? '.05' : '.032') + '; gl_FragColor = vec4(q, q * col.x, q * col.y, 1.); return; }' +
    ' float m = smoothstep(.5, .3, d) * min(al, 1.); gl_FragColor = vec4(col * m, m); }';

  /* the lava: the hot points, drawn fat and soft on a smaller canvas, join in one mass; here it gets its skin and light */
  var LVS = 'attribute vec2 c; varying vec2 u; void main(){ u = c * .5 + .5; gl_Position = vec4(c, 0., 1.); }';
  var LFS = 'precision highp float; varying vec2 u; uniform sampler2D mass; uniform vec2 dot_;' +
    'float m(vec2 p){ return pow(texture2D(mass, p).r, .45); }' + // how high the mass stands
    'void main(){ vec3 c = texture2D(mass, u).rgb; float top = m(u), a = smoothstep(.22, .34, top); if (a < .004) discard;' +
    ' float heat = clamp(c.g / max(c.r, .004), 0., 1.), near = clamp(c.b / max(c.r, .004), 0., 1.); vec2 g = vec2(0.);' +
    ' for (int i = 1; i < 4; i++) { vec2 d = dot_ * float(i) * 1.6; g += vec2(m(u + vec2(d.x, 0.)) - m(u - vec2(d.x, 0.)), m(u + vec2(0., d.y)) - m(u - vec2(0., d.y))) / float(i); }' +
    ' vec3 n = normalize(vec3(-g * 2.1, .55)); float lit = clamp(dot(n, normalize(vec3(-.55, .7, .5))), 0., 1.), shine = pow(clamp(dot(n, normalize(vec3(-.35, .5, .9))), 0., 1.), 30.);' +
    // a dark crust where it is thin or cold, the glow in the thick and hot
    ' float glow = heat * .62 + smoothstep(.3, 1.3, top) * .5 - .16; vec3 k = mix(vec3(.10, .07, .30), vec3(.36, .30, .92), smoothstep(.1, .5, glow));' +
    ' k = mix(k, vec3(.93, .36, .80), smoothstep(.42, .8, glow)); k = mix(k, vec3(1., .70, .88), smoothstep(.8, 1., glow));' +
    ' k = k * (.2 + 1.05 * lit) + vec3(.10, .05, .30) * (1. - lit) + shine * .55 * vec3(.92, .88, 1.); a *= .94 * mix(.6, 1., near); gl_FragColor = vec4(k * a, a); }';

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
  ['hit', 'flow', 't', 'b', 'born', 'px', 'room', 'melt', 'pass'].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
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
    var hot = lava && lava.upload(), n = btn.clientWidth < 320 ? FEW : N;
    gl.useProgram(pr); gl.uniform1f(U.melt, hot ? 1 : 0); gl.uniform1f(U.b, hitAt < 0 ? 0 : T - hitAt); gl.uniform1f(U.room, ROOM); gl.uniform1f(U.t, T + 1.6);
    gl.uniform1f(U.born, still.matches ? 1 : Math.min(T / 1.8, 1)); gl.uniform1f(U.px, Math.max(1.5, w / ROOM / 300));
    gl.clearColor(0, 0, 0, 0);
    if (hot) lava.mass(w, h, n);
    gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT);
    if (hot) lava.skin();
    gl.drawArrays(gl.POINTS, 0, n);
  }
  /* the flow: a small thick fluid (64 x 64 cells over the shape) that the mouse stirs and heats. Each cell keeps
     how far its matter has been carried; as it cools it goes back to its place */
  function Lava() {
    var G = 64, S = 3, C = S / G, M = G * G, F = function () { return new Float32Array(M); };
    var u = F(), v = F(), u2 = F(), v2 = F(), pr_ = F(), div = F(), X = F(), Y = F(), heat = F(), heat2 = F(), out = new Float32Array(M * 4);
    var awake = false, mx = null, my = 0, ox = 0, oy = 0;
    function tex(type, w, h, filter) { var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, type, null);
      [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function (p) { gl.texParameteri(gl.TEXTURE_2D, p[0], p[1]); }); return t; }
    var flow = FLOW ? tex(gl.FLOAT, G, G, gl.NEAREST) : null, fb = gl.createFramebuffer(), soft = null, sw = 0, sh_ = 0, lp = gl.createProgram(), quad = gl.createBuffer();
    try { gl.attachShader(lp, sh(gl.VERTEX_SHADER, LVS)); gl.attachShader(lp, sh(gl.FRAGMENT_SHADER, LFS)); } catch (e) { return null; }
    gl.bindAttribLocation(lp, 5, 'c'); gl.linkProgram(lp); if (!gl.getProgramParameter(lp, gl.LINK_STATUS)) return null;
    var half = gl.getExtension('OES_texture_half_float'); // finer steps of mass, where the machine can
    if (!gl.getExtension('OES_texture_half_float_linear') || !gl.getExtension('EXT_color_buffer_half_float')) half = null;
    var uDot = gl.getUniformLocation(lp, 'dot_');
    gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 2, gl.FLOAT, false, 0, 0);

    function read(f, x, y) { // between cells
      x = Math.max(0, Math.min(G - 1.001, x)); y = Math.max(0, Math.min(G - 1.001, y));
      var i = x | 0, j = y | 0, a = x - i, b = y - j, k = j * G + i;
      return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + G] * (1 - a) + f[k + G + 1] * a) * b;
    }
    function step(dt) {
      var i, j, k, t, x, y, n, most = 0;
      if (mx !== null) { // the mouse drags and heats what is near its way
        var dx = mx - ox, dy = my - oy, len = Math.hypot(dx, dy), q = Math.min(1, 3.2 * dt / (len || 1)), ux = dx * q / dt, uy = dy * q / dt, L2 = len * len || 1;
        for (j = 1; j < G - 1; j++) for (i = 1; i < G - 1; i++) {
          x = (i + .5) * C - S / 2; y = (j + .5) * C - S / 2; t = Math.max(0, Math.min(1, ((x - ox) * dx + (y - oy) * dy) / L2));
          x -= ox + dx * t; y -= oy + dy * t; n = Math.exp(-(x * x + y * y) / .045); if (n < .01) continue;
          k = j * G + i; t = n * Math.min(1, len * 14);
          u[k] += (ux * .62 - u[k]) * t * .55; v[k] += (uy * .62 - v[k]) * t * .55;
          heat[k] = Math.min(1, heat[k] + n * (len * 6 + dt * .9));
        }
        ox = mx; oy = my;
      }
      for (j = 1; j < G - 1; j++) for (i = 1; i < G - 1; i++) { // carried by itself, thick, and the hot parts hang down
        k = j * G + i; x = i - u[k] * dt / C; y = j - v[k] * dt / C;
        u2[k] = read(u, x, y); v2[k] = read(v, x, y); heat2[k] = read(heat, x, y);
      }
      var drag = Math.exp(-1.9 * dt), cool = Math.exp(-.58 * dt);
      for (j = 1; j < G - 1; j++) for (i = 1; i < G - 1; i++) {
        k = j * G + i;
        u[k] = (u2[k] * .72 + (u2[k - 1] + u2[k + 1] + u2[k - G] + u2[k + G]) * .07) * drag;
        v[k] = (v2[k] * .72 + (v2[k - 1] + v2[k + 1] + v2[k - G] + v2[k + G]) * .07) * drag - heat2[k] * .5 * dt;
        heat[k] = (heat2[k] * .94 + (heat2[k - 1] + heat2[k + 1] + heat2[k - G] + heat2[k + G]) * .015) * cool;
      }
      for (j = 1; j < G - 1; j++) for (i = 1; i < G - 1; i++) { k = j * G + i; div[k] = (u[k + 1] - u[k - 1] + v[k + G] - v[k - G]) * .5; } // it does not shrink nor grow
      for (n = 0; n < 14; n++) for (j = 1; j < G - 1; j++) for (i = 1; i < G - 1; i++) { k = j * G + i; pr_[k] = (pr_[k - 1] + pr_[k + 1] + pr_[k - G] + pr_[k + G] - div[k]) * .25; }
      for (j = 1; j < G - 1; j++) for (i = 1; i < G - 1; i++) { k = j * G + i; u[k] -= (pr_[k + 1] - pr_[k - 1]) * .5; v[k] -= (pr_[k + G] - pr_[k - G]) * .5; }
      for (j = 0; j < G; j++) for (i = 0; i < G; i++) {
        k = j * G + i; x = i + X[k] / C; y = j + Y[k] / C; n = read(heat, x, y);
        t = Math.exp(-(.6 + 2.6 * Math.pow(1 - Math.min(1, n * 1.6), 2)) * dt); // hot it stays where it is, cool it returns
        X[k] = (X[k] + read(u, x, y) * dt) * t; Y[k] = (Y[k] + read(v, x, y) * dt) * t;
        most = Math.max(most, n, Math.abs(X[k]) * 4, Math.abs(Y[k]) * 4);
        out[k * 4] = X[k]; out[k * 4 + 1] = Y[k]; out[k * 4 + 2] = n;
      }
      if (most < .012 && mx === null) { awake = false; [u, v, pr_, X, Y, heat].forEach(function (f) { f.fill(0); }); }
    }
    if (FLOW) addEventListener('pointermove', function (e) {
      if (still.matches || !seen || e.pointerType !== 'mouse') return;
      var r = btn.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width * 2 - 1) / .98, y = (1 - (e.clientY - r.top) / r.height * 2) / .98;
      if (Math.hypot(x, y) > 1.3) { mx = null; return; }
      if (mx === null) { ox = x; oy = y; } mx = x; my = y; awake = true;
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', function () { mx = null; });
    return {
      step: function (dt) { if (awake) step(Math.max(.004, dt)); },
      upload: function () {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, flow);
        if (awake) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, G, G, 0, gl.RGBA, gl.FLOAT, out);
        return awake || (!MOUSE && hitAt >= 0);
      },
      mass: function (w, h, n) {
        w >>= 1; h >>= 1;
        if (sw !== w || sh_ !== h) { if (soft) gl.deleteTexture(soft); soft = tex(half ? half.HALF_FLOAT_OES : gl.UNSIGNED_BYTE, w, h, gl.LINEAR); sw = w; sh_ = h;
          gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, soft, 0);
          if (half && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { half = null; sw = 0; this.mass(w * 2, h * 2, n); return; }
          gl.bindTexture(gl.TEXTURE_2D, flow); }
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE);
        gl.uniform1f(U.pass, 1); gl.drawArrays(gl.POINTS, 0, n); gl.uniform1f(U.pass, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      },
      skin: function () {
        gl.useProgram(lp); gl.bindTexture(gl.TEXTURE_2D, soft); gl.uniform2f(uDot, 1.5 / sw, 1.5 / sh_); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.useProgram(pr); gl.bindTexture(gl.TEXTURE_2D, flow);
      }
    };
  }
  var lava = Lava();
  function settle() { if (hitAt >= 0 && T - hitAt >= LAST) { fill(b0, cur); hitAt = -1; } } // the new shape becomes the current one
  function loop(t) { raf = 0; if (t - last > 14) { var dt = Math.min((t - last) / 1000, .05); T += dt; last = t; if (lava) lava.step(dt); settle(); draw(); } go(); }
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
