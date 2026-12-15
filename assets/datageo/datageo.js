/*
 * PlasmaGeo · VertexZenit:DigitalNode
 * (c) 2026 José Antonio Vertedor Romero · CC BY 4.0
 *
 * WebGL2 host for plasmageo.frag. In TouchDesigner the uniforms are driven by audio
 * analysis (level, bass, mid, high, hits). Here the same chain is fed by the pointer:
 *   - horizontal position  -> morph between the five polyhedra
 *   - vertical position    -> camera pitch
 *   - pointer speed        -> "level": energy, glow, inner-mesh noise, spin
 *   - click / tap / flick  -> "hit": pulse, echo shells, 45° turn, hue step
 * With no input it keeps moving slowly on its own.
 */
(function () {
  'use strict';

  var canvas = document.getElementById('plasmageo');
  if (!canvas) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return;

  var TAU = Math.PI * 2;
  var SHADER_URL = canvas.getAttribute('data-shader') || './assets/plasmageo/plasmageo.frag';

  var VERT = '#version 300 es\n' +
    'in vec2 aPos;\nout vec2 vUV;\n' +
    'void main(){ vUV = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }';

  // ---------------------------------------------------------------- input state
  var pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, speed: 0, lastMove: 0, active: false };
  var lastPX = null, lastPY = null, lastPT = 0;

  function onMove(clientX, clientY) {
    var r = canvas.getBoundingClientRect();
    var nx = (clientX - r.left) / Math.max(r.width, 1);
    var ny = (clientY - r.top) / Math.max(r.height, 1);
    var now = performance.now();
    if (lastPX !== null) {
      var dt = Math.max((now - lastPT) / 1000, 1 / 240);
      var v = Math.hypot(nx - lastPX, ny - lastPY) / dt;       // screen widths per second
      pointer.speed = Math.max(pointer.speed, Math.min(v / 2.5, 1.5));
    }
    lastPX = nx; lastPY = ny; lastPT = now;
    pointer.tx = Math.min(Math.max(nx, 0), 1);
    pointer.ty = Math.min(Math.max(ny, 0), 1);
    pointer.lastMove = now;
    pointer.active = true;
  }

  window.addEventListener('mousemove', function (e) { onMove(e.clientX, e.clientY); }, { passive: true });
  window.addEventListener('touchmove', function (e) {
    if (e.touches.length) onMove(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });
  window.addEventListener('pointerdown', function (e) {
    var r = canvas.getBoundingClientRect();
    if (e.clientY >= r.top && e.clientY <= r.bottom) { onMove(e.clientX, e.clientY); triggerHit(1.0); }
  }, { passive: true });

  // ---------------------------------------------------------------- CHOP-like chain
  // lag(): TouchDesigner Lag CHOP, separate rise and fall times in seconds
  function lag(cur, target, up, down, dt) {
    var tau = target > cur ? up : down;
    return tau <= 0 ? target : cur + (target - cur) * (1 - Math.exp(-dt / tau));
  }
  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }

  var S = {
    level: 0, bass: 0, mid: 0, high: 0,
    hitEnv: 0, hits: 0, lastHit: 0,
    shape: 2, shapeLag: 2, shapeF: 2, cagemix: 1,
    polyRot: 0, hue: 0,
    echoA: [2, 0], echoB: [2, 0], echoC: [2, 0], echoD: [2, 0],
    spinRate: -0.35, tiltRate: 0.22, coreSpin: 0, coreTilt: 0,
    warpPhase: 0,
    inAmt: 0.04, inFreq: 1.1, inAmtF: 0.04, inFreqF: 1.1,
    camYaw: 0, camPitch: 0.22
  };
  var HUE_BASE = 2.75;    // green, as in the TouchDesigner version

  function triggerHit(strength) {
    var now = performance.now();
    if (now - S.lastHit < 180) return;            // debounce, like the trigger CHOP thresholds
    S.lastHit = now;
    S.hitEnv = Math.max(S.hitEnv, strength);
    S.hits += 1;
  }

  function update(dt, now) {
    // pointer smoothing and decay of the speed impulse
    pointer.x = lag(pointer.x, pointer.tx, 0.25, 0.25, dt);
    pointer.y = lag(pointer.y, pointer.ty, 0.25, 0.25, dt);
    pointer.speed *= Math.exp(-dt / 0.25);

    var idle = (now - pointer.lastMove) / 1000;
    // gentle autonomous motion when nobody is touching it
    var auto = pointer.active ? clamp01((idle - 4) / 3) : 1;
    var autoX = 0.5 + 0.42 * Math.sin(now / 1000 * 0.11);
    var autoY = 0.5 + 0.25 * Math.sin(now / 1000 * 0.07 + 1.3);
    var px = pointer.x * (1 - auto) + autoX * auto;
    var py = pointer.y * (1 - auto) + autoY * auto;
    if (auto > 0.5 && now - S.lastHit > 3800) triggerHit(0.6);   // idle pulse

    // "audio" bands from the pointer
    var lvlRaw = clamp01(pointer.speed + 0.12 + 0.06 * Math.sin(now / 1000 * 0.9));
    S.level = lag(S.level, lvlRaw, 0.08, 0.5, dt);
    S.bass  = lag(S.bass, clamp01(S.level * 0.9 + S.hitEnv * 0.4), 0.05, 0.4, dt);
    S.high  = lag(S.high, clamp01(pointer.speed * 1.2), 0.03, 0.25, dt);
    S.mid   = lag(S.mid, clamp01(1 - py), 0.2, 0.2, dt);
    if (pointer.speed > 0.9) triggerHit(0.8);     // a fast flick hits like a bass onset

    // hit envelope (trigger CHOP: attack 0.01, decay 0.6)
    S.hitEnv = Math.max(0, S.hitEnv - dt / 0.6);

    // shape: x position morphs tetra -> octa -> cube -> icosa -> dodeca
    S.shape = px * 4;
    S.cagemix = clamp01(0.5 + 1.2 * (S.mid - 0.5));
    S.shapeLag = lag(S.shapeLag, S.shape, 1.2, 1.2, dt);
    S.shapeF = lag(S.shapeF, S.shapeLag, 0.3, 0.3, dt);   // stands in for the half-gauss filter

    // every hit turns the glass 45° (poly_steps gain 0.7854, poly_rot lag 0.6)
    S.polyRot = lag(S.polyRot, S.hits * 0.7854, 0.6, 0.6, dt);
    S.hue = lag(S.hue, S.hits * 0.2, 0.35, 0.35, dt);

    // echo shells: the same shape and yaw, more and more delayed
    var pairs = [[S.echoA, 0.4], [S.echoB, 0.8], [S.echoC, 1.2], [S.echoD, 1.6]];
    for (var i = 0; i < 4; i++) {
      var e = pairs[i][0], l = pairs[i][1];
      e[0] = lag(e[0], S.shapeF, l, l, dt);
      e[1] = lag(e[1], S.polyRot, l, l, dt);
    }

    // inner mesh spin and tilt
    S.spinRate = lag(S.spinRate, -(0.35 + 0.9 * S.level + 2.2 * S.hitEnv), 0.15, 0.6, dt);
    S.tiltRate = lag(S.tiltRate, 0.22 + 0.8 * Math.min(S.high, 1), 0.15, 0.6, dt);
    S.coreSpin += S.spinRate * dt;
    S.coreTilt += S.tiltRate * dt;

    S.warpPhase += (0.15 + 1.5 * S.level) * dt;

    S.inAmt  = lag(S.inAmt, 0.04 + 0.22 * S.level + 0.25 * S.hitEnv, 0.35, 1.0, dt);
    S.inFreq = lag(S.inFreq, 1.1 + 1.0 * Math.min(S.bass, 1.2), 0.35, 1.0, dt);
    S.inAmtF = lag(S.inAmtF, S.inAmt, 0.2, 0.2, dt);
    S.inFreqF = lag(S.inFreqF, S.inFreq, 0.2, 0.2, dt);

    // camera: slow orbit plus pitch from the vertical position
    S.camYaw = S.warpPhase * 0.2 + (px - 0.5) * 0.9;
    S.camPitch = lag(S.camPitch, 0.22 + (0.5 - py) * 0.9, 0.3, 0.3, dt);
  }

  // ---------------------------------------------------------------- GL setup
  function compile(type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(sh) || 'shader compile error');
    }
    return sh;
  }

  var prog, U = {}, running = false, visible = true, inView = true;
  var scale = 0.5, maxScale = 0.75, minScale = 0.3;
  var frameTimes = [];
  var startT = performance.now(), prevT = startT;

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(2, Math.round(canvas.clientWidth * dpr * scale));
    var h = Math.max(2, Math.round(canvas.clientHeight * dpr * scale));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }

  function setU(name, a, b, c, d) {
    var loc = U[name];
    if (loc === undefined) { loc = U[name] = gl.getUniformLocation(prog, name); }
    if (loc === null) return;
    if (d !== undefined) gl.uniform4f(loc, a, b, c, d);
    else if (c !== undefined) gl.uniform3f(loc, a, b, c);
    else if (b !== undefined) gl.uniform2f(loc, a, b);
    else gl.uniform1f(loc, a);
  }

  function frame(now) {
    if (!running) return;
    var dt = Math.min((now - prevT) / 1000, 0.1);
    prevT = now;

    // adaptive resolution: keep the frame time near 30 ms
    frameTimes.push(dt);
    if (frameTimes.length >= 20) {
      var avg = frameTimes.reduce(function (s, v) { return s + v; }, 0) / frameTimes.length;
      frameTimes.length = 0;
      if (avg > 0.040 && scale > minScale) scale = Math.max(minScale, scale * 0.85);
      else if (avg < 0.022 && scale < maxScale) scale = Math.min(maxScale, scale * 1.1);
    }

    update(dt, now);
    resize();
    gl.viewport(0, 0, canvas.width, canvas.height);

    var t = (now - startT) / 1000;
    var lvl = S.level, hit = S.hitEnv, bass = S.bass, high = S.high;
    setU('uRes', canvas.width, canvas.height);
    setU('uTime', t);
    setU('uSpeed', 1.0);
    setU('uCount', 3 + 5 * lvl);
    setU('uIntensity', 0.8 + 0.6 * lvl);
    setU('uGlow', 0.7 + 0.8 * lvl);
    setU('uHue', (HUE_BASE + S.hue) % TAU + 0.6 * hit + 0.5 * (high - 0.5 * Math.min(bass, 1)));
    setU('uEnergy', 0.1 + Math.min(bass, 1.2));
    setU('uFlicker', Math.min(1, 0.2 + 1.2 * high));
    setU('uSize', 1 + 0.03 * hit);
    setU('uShake', 0.15 + 0.8 * hit);
    setU('uGrain', 0.03);
    setU('uTouch', 0, 0, 0);
    setU('uCenter', 0, 0);
    setU('uCamRot', S.camYaw, S.camPitch);
    setU('uCamDist', 3.6);
    setU('uSteps', scale < 0.4 ? 12 : 20);
    setU('uShape', S.shapeF);
    setU('uPolyRot', S.polyRot % TAU, 0.35);
    setU('uCoreSpin', S.coreSpin);
    setU('uCoreTilt', S.coreTilt);
    setU('uTipGain', 0.35);
    setU('uEdgeGlow', 0.6 + 0.8 * hit);
    setU('uWaveAmp', 0.035 + 0.09 * lvl + 0.05 * hit);
    setU('uWaveFreq', 1.5 + 3.0 * clamp01((high - 0.08) / 0.6));
    setU('uWaveHarm', clamp01((S.mid - 0.4) / 0.6));
    setU('uCageSize', 1.22 + 0.06 * Math.min(bass, 1.4));
    setU('uCageRot', (-t * 0.15 - 0.5 * S.polyRot) % TAU, 0.45 + 0.3 * Math.sin(t * 0.2));
    setU('uCageWave', 0.004 + 0.028 * Math.min(high, 1));
    setU('uCageMix', S.cagemix);
    setU('uCageEcho', hit);
    setU('uInNoise', S.inAmtF);
    setU('uInNoiseFreq', S.inFreqF);
    setU('uInNoisePhase', S.warpPhase * 0.6);
    setU('uEchoA', S.echoA[0], S.echoA[1] % TAU);
    setU('uEchoB', S.echoB[0], S.echoB[1] % TAU);
    setU('uEchoC', S.echoC[0], S.echoC[1] % TAU);
    setU('uEchoD', S.echoD[0], S.echoD[1] % TAU);
    setU('uEchoScale', 1.25, 1.5, 1.62, 1.82);
    setU('uEchoGain', 0.6, 0.22, 0.0, 0.0);
    setU('uEchoPulse', hit);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    requestAnimationFrame(frame);
  }

  function setRunning(on) {
    on = on && visible && inView;
    if (on === running) return;
    running = on;
    if (on) { prevT = performance.now(); requestAnimationFrame(frame); }
  }

  fetch(SHADER_URL)
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
    .then(function (fragSrc) {
      prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fragSrc));
      gl.bindAttribLocation(prog, 0, 'aPos');
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);

      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      document.addEventListener('visibilitychange', function () {
        visible = !document.hidden; setRunning(true);
      });
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (entries) {
          inView = entries[0].isIntersecting; setRunning(true);
        }).observe(canvas);
      }
      canvas.classList.add('is-running');
      setRunning(true);
    })
    .catch(function (err) {
      // keep the static background image if anything fails
      if (window.console) console.warn('PlasmaGeo disabled:', err.message || err);
      canvas.parentNode && canvas.parentNode.removeChild(canvas);
    });
})();
