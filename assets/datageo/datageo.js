/*
 * DataGEO · VertexZenit:DigitalNode
 * (c) 2026 José Antonio Vertedor Romero · CC BY 4.0
 *
 * WebGL2 host for datageo.frag. In TouchDesigner the uniforms are driven by audio
 * analysis (level, bass, mid, high, hits). Here the same chain is fed by the pointer:
 *   - drag                 -> trackball rotation around the solid on both axes (with inertia)
 *   - pointer speed        -> "level": energy, inner-mesh noise, spin
 *   - click / tap          -> "hit": smooth morph to the next polyhedron, pulse, echo shells,
 *                             45° turn, hue step
 * With no input it keeps moving slowly on its own.
 *
 * Performance: the inner geodesic mesh is computed here once per frame, the frame rate
 * is capped at 30 fps, the resolution adapts to the frame time, and rendering stops when
 * the canvas is off screen or the tab is hidden.
 */
(function () {
  'use strict';

  var canvas = document.getElementById('datageo');
  if (!canvas) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false,
                                         powerPreference: 'high-performance' });
  if (!gl) return;

  var TAU = Math.PI * 2;
  var SHADER_URL = canvas.getAttribute('data-shader') || './assets/datageo/datageo.frag';
  var FPS = 30;

  var VERT = '#version 300 es\n' +
    'in vec2 aPos;\nout vec2 vUV;\n' +
    'void main(){ vUV = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }';

  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  // TouchDesigner Lag CHOP: separate rise and fall times in seconds
  function lag(cur, target, up, down, dt) {
    var tau = target > cur ? up : down;
    return tau <= 0 ? target : cur + (target - cur) * (1 - Math.exp(-dt / tau));
  }

  // ---------------------------------------------------------------- input
  var ptr = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, speed: 0, lastMove: -1e9, active: false };
  var drag = { on: false, id: null, sx: 0, sy: 0, lx: 0, ly: 0, t0: 0, moved: 0,
               yaw: 0, pitch: 0, vYaw: 0, vPitch: 0 };
  var lastPX = null, lastPY = null, lastPT = 0;

  function track(clientX, clientY) {
    var r = canvas.getBoundingClientRect();
    var nx = (clientX - r.left) / Math.max(r.width, 1);
    var ny = (clientY - r.top) / Math.max(r.height, 1);
    var now = performance.now();
    if (lastPX !== null) {
      var dt = Math.max((now - lastPT) / 1000, 1 / 240);
      var v = Math.hypot(nx - lastPX, ny - lastPY) / dt;        // screen widths per second
      ptr.speed = Math.max(ptr.speed, Math.min(v / 2.5, 1.5));
    }
    lastPX = nx; lastPY = ny; lastPT = now;
    if (!drag.on) { ptr.tx = clamp01(nx); ptr.ty = clamp01(ny); }
    ptr.lastMove = now;
    ptr.active = true;
  }

  canvas.addEventListener('pointerdown', function (e) {
    drag.on = true; drag.id = e.pointerId;
    drag.sx = drag.lx = e.clientX; drag.sy = drag.ly = e.clientY;
    drag.t0 = drag.lt = performance.now(); drag.moved = 0;
    drag.vYaw = drag.vPitch = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    canvas.classList.add('is-dragging');
    track(e.clientX, e.clientY);
  });
  canvas.addEventListener('pointermove', function (e) {
    track(e.clientX, e.clientY);
    if (!drag.on || e.pointerId !== drag.id) return;
    var r = canvas.getBoundingClientRect();
    var dx = (e.clientX - drag.lx) / Math.max(r.height, 1);
    var dy = (e.clientY - drag.ly) / Math.max(r.height, 1);
    drag.lx = e.clientX; drag.ly = e.clientY;
    drag.moved += Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 6 ? 1 : 0;
    // trackball: horizontal drag turns about the screen's vertical axis, vertical drag about
    // the screen's horizontal axis, whatever the current orientation (no limit on either)
    var aX = -dx * 3.2, aY = dy * 2.8;
    orbit(aX, aY);
    // velocity for the inertia, in radians per second, from the real time between events
    var tNow = performance.now(), edt = Math.max((tNow - drag.lt) / 1000, 1 / 120);
    drag.lt = tNow;
    var VMAX = 9;
    drag.vYaw = Math.max(-VMAX, Math.min(VMAX, aX / edt));
    drag.vPitch = Math.max(-VMAX, Math.min(VMAX, aY / edt));
  });
  function endDrag(e) {
    if (!drag.on || (e && e.pointerId !== drag.id)) return;
    var quick = performance.now() - drag.t0 < 350;
    if (drag.moved === 0 && quick) triggerHit(1.0);             // a click, not a drag
    if (performance.now() - drag.lt > 90) drag.vYaw = drag.vPitch = 0;  // held still: no throw
    drag.on = false; drag.id = null;
    canvas.classList.remove('is-dragging');
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  window.addEventListener('mousemove', function (e) { if (!drag.on) track(e.clientX, e.clientY); }, { passive: true });

  // ---------------------------------------------------------------- CHOP-like chain
  var S = {
    level: 0, bass: 0, mid: 0, high: 0,
    hitEnv: 0, hits: 0, lastHit: 0,
    shapeLag: 2, shapeF: 2,
    polyRot: 0, hue: 0,
    echoA: [2, 0], echoB: [2, 0],
    spinRate: -0.35, tiltRate: 0.22, coreSpin: 0, coreTilt: 0,
    warpPhase: 0,
    inAmt: 0.04, inFreq: 1.1, inAmtF: 0.04, inFreqF: 1.1
  };
  var HUE_BASE = 2.75;    // green, as in the TouchDesigner version

  // shape sequence: tetra 0 -> octa 1 -> cube 2 -> icosa 3 -> dodeca 4, then back (ping-pong),
  // so every step is a smooth morph between neighbouring solids
  var shapeStep = 2, shapeDir = 1;

  function triggerHit(strength) {
    var now = performance.now();
    if (now - S.lastHit < 180) return;
    S.lastHit = now;
    S.hitEnv = Math.max(S.hitEnv, strength);
    S.hits += 1;
    if (shapeStep + shapeDir > 4 || shapeStep + shapeDir < 0) shapeDir = -shapeDir;
    shapeStep += shapeDir;
  }

  function update(dt, now) {
    ptr.x = lag(ptr.x, ptr.tx, 0.25, 0.25, dt);
    ptr.y = lag(ptr.y, ptr.ty, 0.25, 0.25, dt);
    ptr.speed *= Math.exp(-dt / 0.25);

    // drag inertia
    if (!drag.on) {
      orbit(drag.vYaw * dt, drag.vPitch * dt);
      var damp = Math.exp(-dt / 0.45);
      drag.vYaw *= damp; drag.vPitch *= damp;
    }

    var idle = (now - ptr.lastMove) / 1000;
    var auto = ptr.active ? clamp01((idle - 4) / 3) : 1;          // autonomous motion when idle
    var autoX = 0.5 + 0.42 * Math.sin(now / 1000 * 0.11);
    var autoY = 0.5 + 0.25 * Math.sin(now / 1000 * 0.07 + 1.3);
    var px = ptr.x * (1 - auto) + autoX * auto;
    var py = ptr.y * (1 - auto) + autoY * auto;
    if (auto > 0.5 && now - S.lastHit > 6000) triggerHit(0.6);   // idle pulse

    // "audio" bands from the pointer
    var lvlRaw = clamp01(ptr.speed + 0.12 + 0.06 * Math.sin(now / 1000 * 0.9));
    S.level = lag(S.level, lvlRaw, 0.08, 0.5, dt);
    S.bass  = lag(S.bass, clamp01(S.level * 0.9 + S.hitEnv * 0.4), 0.05, 0.4, dt);
    S.high  = lag(S.high, clamp01(ptr.speed * 1.2), 0.03, 0.25, dt);
    S.mid   = lag(S.mid, clamp01(1 - py), 0.2, 0.2, dt);

    S.hitEnv = Math.max(0, S.hitEnv - dt / 0.6);                 // trigger CHOP decay 0.6 s

    // shape: each click morphs smoothly into the next solid (two chained lags = ease in-out)
    S.shapeLag = lag(S.shapeLag, shapeStep, 0.45, 0.45, dt);
    S.shapeF = lag(S.shapeF, S.shapeLag, 0.35, 0.35, dt);

    // every hit turns the glass 45° and steps the hue
    S.polyRot = lag(S.polyRot, S.hits * 0.7854, 0.6, 0.6, dt);
    S.hue = lag(S.hue, S.hits * 0.2, 0.35, 0.35, dt);

    // echo shells: the same shape and yaw, more and more delayed
    S.echoA[0] = lag(S.echoA[0], S.shapeF, 0.4, 0.4, dt);
    S.echoA[1] = lag(S.echoA[1], S.polyRot, 0.4, 0.4, dt);
    S.echoB[0] = lag(S.echoB[0], S.shapeF, 0.8, 0.8, dt);
    S.echoB[1] = lag(S.echoB[1], S.polyRot, 0.8, 0.8, dt);

    // inner mesh spin and tilt
    S.spinRate = lag(S.spinRate, -(0.35 + 0.9 * S.level + 2.2 * S.hitEnv), 0.15, 0.6, dt);
    S.tiltRate = lag(S.tiltRate, 0.22 + 0.8 * Math.min(S.high, 1), 0.15, 0.6, dt);
    S.coreSpin += S.spinRate * dt;
    S.coreTilt += S.tiltRate * dt;

    var dWarp = (0.15 + 1.5 * S.level) * dt;
    S.warpPhase += dWarp;
    rotBasis([0, 1, 0], dWarp * 0.2);                             // slow autonomous orbit about world Y

    S.inAmt  = lag(S.inAmt, 0.04 + 0.22 * S.level + 0.25 * S.hitEnv, 0.35, 1.0, dt);
    S.inFreq = lag(S.inFreq, 1.1 + 1.0 * Math.min(S.bass, 1.2), 0.35, 1.0, dt);
    S.inAmtF = lag(S.inAmtF, S.inAmt, 0.2, 0.2, dt);
    S.inFreqF = lag(S.inFreqF, S.inFreq, 0.2, 0.2, dt);

  }

  // ---------------------------------------------------------------- camera (trackball)
  // orthonormal basis: CR = right, CU = up, CF = forward (camera looks at the origin)
  var CR, CU, CF;
  (function () {
    var p = 0.22, cp = Math.cos(p);                                // start: yaw 0, pitch 0.22
    var ro = [0, Math.sin(p), cp];
    CF = [-ro[0], -ro[1], -ro[2]];
    CR = [1, 0, 0];
    CU = cross(CR, CF);
  })();
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function rodrigues(v, k, ang) {
    var c = Math.cos(ang), s = Math.sin(ang), kv = cross(k, v);
    var d = (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]) * (1 - c);
    return [v[0] * c + kv[0] * s + k[0] * d, v[1] * c + kv[1] * s + k[1] * d, v[2] * c + kv[2] * s + k[2] * d];
  }
  // turn the whole camera rig about axis k (through the origin)
  function rotBasis(k, ang) {
    if (!ang) return;
    CR = rodrigues(CR, k, ang); CU = rodrigues(CU, k, ang); CF = rodrigues(CF, k, ang);
    // re-orthonormalise to stop rounding drift
    CF = norm(CF); CR = norm(cross(CF, CU)); CU = cross(CR, CF);
  }
  // aX: about the screen's vertical axis; aY: about the screen's horizontal axis
  function orbit(aX, aY) {
    var u = CU.slice(), r = CR.slice();
    rotBasis(u, aX);
    rotBasis(r, -aY);
  }

  // ---------------------------------------------------------------- inner mesh on the CPU
  var PHI = 1.61803399;
  var ICO = [[-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0], [0, -1, PHI], [0, 1, PHI],
             [0, -1, -PHI], [0, 1, -PHI], [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]];
  var MIDS = [[0, 11], [5, 11], [0, 5], [1, 5], [0, 1], [1, 7], [0, 7], [7, 10], [0, 10], [10, 11],
              [5, 9], [1, 9], [4, 11], [4, 5], [2, 10], [2, 11], [6, 7], [6, 10], [1, 8], [7, 8],
              [3, 9], [4, 9], [3, 4], [2, 4], [2, 3], [2, 6], [3, 6], [6, 8], [3, 8], [8, 9]];
  var DIRS = [];
  (function () {
    function nrm(v) { var l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
    for (var i = 0; i < 12; i++) DIRS.push(nrm(ICO[i]));
    for (var j = 0; j < 30; j++) {
      var a = ICO[MIDS[j][0]], b = ICO[MIDS[j][1]];
      DIRS.push(nrm([a[0] + b[0], a[1] + b[1], a[2] + b[2]]));
    }
  })();
  var geoA = new Float32Array(42 * 3), geoB = new Float32Array(42 * 3);

  function fract(x) { return x - Math.floor(x); }
  function hash13(x, y, z) {
    x = fract(x * 0.1031); y = fract(y * 0.1031); z = fract(z * 0.1031);
    var d = x * (z + 31.32) + y * (y + 31.32) + z * (x + 31.32);
    x += d; y += d; z += d;
    return fract((x + y) * z);
  }
  function noise3(x, y, z) {
    var ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    var fx = x - ix, fy = y - iy, fz = z - iz;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    function m(a, b, t) { return a + (b - a) * t; }
    return m(m(m(hash13(ix, iy, iz), hash13(ix + 1, iy, iz), fx),
               m(hash13(ix, iy + 1, iz), hash13(ix + 1, iy + 1, iz), fx), fy),
             m(m(hash13(ix, iy, iz + 1), hash13(ix + 1, iy, iz + 1), fx),
               m(hash13(ix, iy + 1, iz + 1), hash13(ix + 1, iy + 1, iz + 1), fx), fy), fz);
  }

  // camera from the trackball basis, same as the shader
  function camera(dist) {
    return { ro: [-CF[0] * dist, -CF[1] * dist, -CF[2] * dist], fw: CF, rt: CR, up: CU };
  }

  // Rodrigues rotation about axis ax by angle a, then an optional extra yaw (applied first)
  function rotate(v, ax, ca, sa, extraYaw) {
    var x = v[0], y = v[1], z = v[2];
    if (extraYaw) {
      var c = Math.cos(extraYaw), s = Math.sin(extraYaw);
      var nx = c * x + s * z, nz = -s * x + c * z; x = nx; z = nz;
    }
    var cx = ax[1] * z - ax[2] * y, cy = ax[2] * x - ax[0] * z, cz = ax[0] * y - ax[1] * x;  // ax × v
    var ccx = ax[1] * cz - ax[2] * cy, ccy = ax[2] * cx - ax[0] * cz, ccz = ax[0] * cy - ax[1] * cx;
    return [x + sa * cx + (1 - ca) * ccx, y + sa * cy + (1 - ca) * ccy, z + sa * cz + (1 - ca) * ccz];
  }

  function buildMesh(out, cam, R, amp, t, extraYaw) {
    var tl = S.coreTilt;
    var ax = [0.75 * Math.sin(tl), 1.0, 0.75 * Math.cos(tl * 0.71 + 1.3)];
    var la = Math.hypot(ax[0], ax[1], ax[2]); ax = [ax[0] / la, ax[1] / la, ax[2] / la];
    var ca = Math.cos(S.coreSpin), sa = Math.sin(S.coreSpin);
    var f = S.inFreqF, ph = S.warpPhase * 0.6, amt = S.inAmtF;
    for (var i = 0; i < 42; i++) {
      var d = DIRS[i];
      var nz = noise3(d[0] * f + 1.7, d[1] * f + 4.1, d[2] * f + ph)
             + 0.5 * noise3(d[0] * f * 2.1 + 8.3, d[1] * f * 2.1 + 2.2, d[2] * f * 2.1 - ph * 1.3) - 0.75;
      var r = R * (1 + amp * Math.sin(7 * (d[0] + 1.3 * d[1] + 0.7 * d[2]) - t * 4)) * (1 + 1.6 * amt * nz);
      var w = rotate([d[0] * r, d[1] * r, d[2] * r], ax, ca, sa, extraYaw);
      var vx = w[0] - cam.ro[0], vy = w[1] - cam.ro[1], vz = w[2] - cam.ro[2];
      out[i * 3]     = vx * cam.rt[0] + vy * cam.rt[1] + vz * cam.rt[2];
      out[i * 3 + 1] = vx * cam.up[0] + vy * cam.up[1] + vz * cam.up[2];
      out[i * 3 + 2] = vx * cam.fw[0] + vy * cam.fw[1] + vz * cam.fw[2];
    }
  }

  // ---------------------------------------------------------------- GL
  var prog, U = {}, running = false, visible = true, inView = true;
  var scale = 0.6, maxScale = 0.85, minScale = 0.35;
  var samples = [], startT = performance.now(), prevT = startT, lastRender = 0;
  var introT = Infinity, INTRO_MS = 2800;

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 1);          // never above 1 device pixel
    var w = Math.max(2, Math.round(canvas.clientWidth * dpr * scale));
    var h = Math.max(2, Math.round(canvas.clientHeight * dpr * scale));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }

  function loc(name) {
    var l = U[name];
    if (l === undefined) l = U[name] = gl.getUniformLocation(prog, name);
    return l;
  }
  function setU(name, a, b, c, d) {
    var l = loc(name);
    if (l === null) return;
    if (d !== undefined) gl.uniform4f(l, a, b, c, d);
    else if (c !== undefined) gl.uniform3f(l, a, b, c);
    else if (b !== undefined) gl.uniform2f(l, a, b);
    else gl.uniform1f(l, a);
  }

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    if (now - lastRender < 1000 / FPS - 2) return;                 // 30 fps cap
    var dt = Math.min((now - prevT) / 1000, 0.1);
    prevT = now; lastRender = now;

    // adaptive resolution from the real interval between rendered frames
    samples.push(dt);
    if (samples.length >= 15) {
      var avg = samples.reduce(function (s, v) { return s + v; }, 0) / samples.length;
      samples.length = 0;
      if (avg > 1.35 / FPS && scale > minScale) scale = Math.max(minScale, scale * 0.85);
      else if (avg < 1.1 / FPS && scale < maxScale) scale = Math.min(maxScale, scale * 1.08);
    }

    update(dt, now);
    resize();
    gl.viewport(0, 0, canvas.width, canvas.height);

    var t = (now - startT) / 1000;
    var hit = S.hitEnv, high = S.high, bass = S.bass;
    var size = 1 + 0.03 * hit;
    // portrait screens (phones): move the camera back so the solid fits the narrow width
    var camDist = 3.6 * Math.max(1, 0.9 * canvas.clientHeight / Math.max(canvas.clientWidth, 1));
    // intro: the solid arrives from the depth (ease-out over INTRO_MS)
    var k = clamp01((now - introT) / INTRO_MS), ease = 1 - Math.pow(1 - k, 3);
    camDist *= 1 + 9 * (1 - ease);
    var cam = camera(camDist);
    var gCs = 0.10 * size * (1 + 0.15 * (0.1 + Math.min(bass, 1.2)));
    var iR = gCs * 1.6, iA = 2 * (0.004 + 0.028 * Math.min(high, 1));
    var echo = hit, iR2 = iR * (1 + 0.6 * (1 - echo));
    buildMesh(geoA, cam, iR, iA, t, 0);
    if (echo > 0.02) buildMesh(geoB, cam, iR2, iA * 0.5, t, 0.3 * (1 - echo));

    setU('uRes', canvas.width, canvas.height);
    setU('uTime', t);
    setU('uSpeed', 1.0);
    setU('uHue', (HUE_BASE + S.hue) % TAU + 0.6 * hit + 0.5 * (high - 0.5 * Math.min(bass, 1)));
    setU('uSize', size);
    setU('uShake', 0.15 + 0.8 * hit);
    setU('uGrain', 0.03);
    setU('uCamRt', CR[0], CR[1], CR[2]);
    setU('uCamUp', CU[0], CU[1], CU[2]);
    setU('uCamFw', CF[0], CF[1], CF[2]);
    setU('uCamDist', camDist);
    setU('uSteps', scale < 0.5 ? 8 : 12);
    setU('uShape', S.shapeF);
    setU('uPolyRot', S.polyRot % TAU, 0.35);
    setU('uEdgeGlow', 0.6 + 0.8 * hit);
    setU('uInNoise', S.inAmtF);
    setU('uCageWave', 0.004 + 0.028 * Math.min(high, 1));
    setU('uEchoA', S.echoA[0], S.echoA[1] % TAU);
    setU('uEchoB', S.echoB[0], S.echoB[1] % TAU);
    setU('uEchoScale', 1.25, 1.5, 1.62, 1.82);
    setU('uEchoGain', 0.6, 0.22, 0.0, 0.0);
    setU('uEchoPulse', hit);
    setU('uCageEcho', echo);
    setU('uCore', iR, iR2);
    gl.uniform3fv(loc('uGeoA[0]') || loc('uGeoA'), geoA);
    if (echo > 0.02) gl.uniform3fv(loc('uGeoB[0]') || loc('uGeoB'), geoB);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function setRunning(on) {
    on = on && visible && inView;
    if (on === running) return;
    running = on;
    if (on) { prevT = performance.now(); requestAnimationFrame(frame); }
  }

  function fail(err) {
    if (window.console) console.warn('DataGEO disabled:', (err && err.message) || err);
    if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
  }

  function start() {
    gl.useProgram(prog);
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    document.addEventListener('visibilitychange', function () { visible = !document.hidden; setRunning(true); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) { inView = entries[0].isIntersecting; setRunning(true); })
        .observe(canvas);
    }
    introT = performance.now();
    canvas.classList.add('is-running');
    setRunning(true);
  }

  fetch(SHADER_URL)
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
    .then(function (fragSrc) {
      // compile in the background where the browser allows it, so the page never freezes
      var par = gl.getExtension('KHR_parallel_shader_compile');
      var vs = gl.createShader(gl.VERTEX_SHADER); gl.shaderSource(vs, VERT); gl.compileShader(vs);
      var fs = gl.createShader(gl.FRAGMENT_SHADER); gl.shaderSource(fs, fragSrc); gl.compileShader(fs);
      prog = gl.createProgram();
      gl.attachShader(prog, vs); gl.attachShader(prog, fs);
      gl.bindAttribLocation(prog, 0, 'aPos');
      gl.linkProgram(prog);

      function check() {
        if (par && !gl.getProgramParameter(prog, par.COMPLETION_STATUS_KHR)) {
          setTimeout(function () { try { check(); } catch (e) { fail(e); } }, 50);
          return;
        }
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
          throw new Error(gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(prog) || 'link error');
        }
        start();
      }
      try { check(); } catch (e) { fail(e); }
    })
    .catch(fail);
})();
