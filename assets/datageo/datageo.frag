#version 300 es
// ---------------------------------------------------------------------------------------
// PlasmaGeo  ·  VertexZenit:DigitalNode
// (c) 2026 José Antonio Vertedor Romero  ·  https://vertexzenit-digitalnode.github.io
// Licence: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/) - free to download,
// use and adapt with attribution.
//
// Polyhedral glass (tetra / octa / cube / icosa / dodeca) with a raymarched volume haze,
// delayed wireframe echo shells and a geodesic inner mesh. Original code by the author,
// loosely inspired by the idea of a plasma globe. Written as a GLSL TOP for TouchDesigner,
// where the uniforms are driven by audio analysis; this WebGL2 port drives them with the
// mouse (see plasmageo.js).
// ---------------------------------------------------------------------------------------
precision highp float;
precision highp int;

in vec2 vUV;
uniform vec2  uRes;        // output resolution in pixels
uniform float uTime;
uniform float uSpeed;
uniform float uCount;
uniform float uIntensity;
uniform float uGlow;
uniform float uHue;
uniform float uEnergy;
uniform float uFlicker;
uniform float uSize;
uniform float uShake;
uniform float uGrain;
uniform vec3  uTouch;
uniform vec2  uCenter;
uniform vec2  uCamRot;     // camera orbit: x = yaw, y = pitch (radians)
uniform float uCamDist;    // camera distance (3.0 frames like the 2D version)
uniform float uSteps;      // haze volume steps (quality / cost)
uniform float uShape;      // 0 tetrahedron, 1 octahedron, 2 cube, 3 icosahedron, 4 dodecahedron
uniform vec2  uPolyRot;    // glass rotation: x = yaw, y = tilt (radians)
uniform float uCoreTilt;   // inner mesh tilt angle
uniform float uCoreSpin;   // pyramid rotation around the vertical axis
uniform float uTipGain;    // brightness of the bolt endpoints on the glass
uniform float uEdgeGlow;   // glow of the glass and core edges
uniform float uWaveAmp;    // sound-trace amplitude (fraction of the trace length)
uniform float uWaveFreq;   // sound-trace cycles along each trace
uniform float uWaveHarm;   // weight of the 2nd/3rd harmonics
uniform float uCageSize;   // outer cage radius (x glass size)
uniform vec2  uCageRot;    // outer cage rotation: yaw, tilt
uniform float uCageWave;   // vibration of the cage edges
uniform float uCageMix;    // 0 cube cage, 1 octahedron cage
uniform float uInNoise;     // inner mesh: noise displacement amount (fraction of radius)
uniform float uInNoiseFreq; // inner mesh: noise frequency
uniform float uInNoisePhase;// inner mesh: noise evolution (advances faster with louder audio)
uniform vec2  uEchoA;      // first echo shell: shape, yaw (delayed copy of the main solid)
uniform vec2  uEchoB;      // second echo shell: shape, yaw (more delayed)
uniform vec2  uEchoC;      // third echo shell: shape, yaw
uniform vec2  uEchoD;      // fourth echo shell: shape, yaw
uniform vec4  uEchoScale;  // size of the four shells (x glass size)
uniform vec4  uEchoGain;   // brightness of the four shells: fades from the nearest to the farthest
uniform float uEchoPulse;  // shells breathe out on hits
uniform float uCageEcho;   // expanding echo cage on hits (0..1)

out vec4 fragColor;

const float PI  = 3.14159265359;
const float TAU = 6.28318530718;

float hash11(float p)
{
    p = fract(p * 0.1031);
    p *= p + 33.33;
    p *= p + p;
    return fract(p);
}

float hash13(vec3 p3)
{
    p3 = fract(p3 * 0.1031);
    p3 += dot(p3, p3.zyx + 31.32);
    return fract((p3.x + p3.y) * p3.z);
}

float noise1(float x, float seed)
{
    float i = floor(x);
    float f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    float o = seed * 17.13;
    return mix(hash11(i + o), hash11(i + 1.0 + o), f);
}

float noise3(vec3 x)
{
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash13(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash13(i + vec3(1.0, 1.0, 1.0));
    return mix(mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
               mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y), f.z);
}

float fbm3(vec3 p, int octaves)
{
    float v = 0.0;
    float a = 0.5;
    float norm = 0.0;
    for (int i = 0; i < octaves; i++)
    {
        v += a * noise3(p);
        norm += a;
        p = p * 2.03 + vec3(1.7, 9.2, 3.1);
        a *= 0.5;
    }
    return v / norm;
}

vec2 rot2(vec2 v, float a)
{
    float c = cos(a);
    float s = sin(a);
    return vec2(c * v.x - s * v.y, s * v.x + c * v.y);
}

vec3 hueShift(vec3 c, float a)
{
    float Y = dot(c, vec3(0.299, 0.587, 0.114));
    float I = dot(c, vec3(0.596, -0.274, -0.322));
    float Q = dot(c, vec3(0.211, -0.523, 0.312));
    float ca = cos(a);
    float sa = sin(a);
    float I2 = ca * I - sa * Q;
    float Q2 = sa * I + ca * Q;
    return vec3(Y + 0.956 * I2 + 0.621 * Q2,
                Y - 0.272 * I2 - 0.647 * Q2,
                Y - 1.106 * I2 + 1.703 * Q2);
}

vec3 bolt(vec2 p, vec2 a, vec2 b, float seed, float t, float wscale, float energy)
{
    vec2  ab = b - a;
    float L  = max(length(ab), 1e-4);
    vec2  dv = ab / L;
    vec2  nv = vec2(-dv.y, dv.x);
    vec2  pa = p - a;
    float s  = dot(pa, dv) / L;
    float v  = dot(pa, nv);

    float sc  = clamp(s, 0.0, 1.0);
    float env = sin(PI * sc);

    float w1 = (noise1(s * 1.9 + t * 0.55, seed) - 0.5) * 2.0 * 0.14 * L * pow(env, 0.8);
    float w2 = (noise1(s * 11.0 + t * 6.0 * (1.0 + 1.5 * energy), seed + 3.7) - 0.5) * 2.0
             * (0.0055 + 0.010 * energy) * pow(env, 0.5);
    float d = abs(v - (w1 + w2));

    float w0 = mix(0.0036, 0.0013, sc) * wscale;
    float wg = mix(0.020, 0.010, sc) * wscale;
    float core = exp(-d * d / (w0 * w0));
    float gl   = exp(-d * d / (wg * wg));

    float ends = smoothstep(-0.03, 0.02, s) * (1.0 - smoothstep(0.97, 1.03, s));
    float fl   = 1.0 - uFlicker * 0.25 * noise1(t * 30.0, seed + 9.1);

    vec3 cCore = mix(vec3(0.85, 0.92, 1.0), vec3(1.0, 0.75, 0.95), pow(sc, 4.0) * 0.6);
    vec3 cGlow = mix(vec3(0.28, 0.33, 1.0), vec3(0.90, 0.30, 0.90), pow(sc, 3.0) * 0.7);
    return (cCore * core * 1.2 + cGlow * gl * 0.38 * uGlow) * ends * fl;
}


vec3 contact(vec2 p, vec2 e, vec2 inward, float depth)
{
    vec2  q  = p - e;
    vec2  nv = vec2(-inward.y, inward.x);
    float lp = dot(q, inward);
    float pp = dot(q, nv);
    float lw = (lp > 0.0) ? 0.040 : 0.022;
    float body = exp(-(pp * pp / (0.024 * 0.024) + lp * lp / (lw * lw)));
    float halo = exp(-dot(q, q) / (0.07 * 0.07));
    float tip  = exp(-pp * pp / (0.0035 * 0.0035)) * smoothstep(0.09, 0.0, lp) * smoothstep(-0.004, 0.006, lp);
    return (vec3(1.0, 0.30, 0.80) * body * 1.9
          + vec3(0.90, 0.25, 0.90) * halo * 0.30
          + vec3(1.0, 0.85, 1.0) * tip * 0.9) * depth;
}


vec3 spike(vec2 p, vec2 dv)
{
    vec2  nv = vec2(-dv.y, dv.x);
    float sa = dot(p, dv);
    float pe = dot(p, nv);
    float k  = clamp(sa / 0.070, 0.0, 1.0);
    float wd = 0.022 * (1.0 - k) + 0.0008;
    float sp = exp(-pe * pe / (wd * wd)) * smoothstep(0.02, 0.04, sa) * (1.0 - k);
    return vec3(0.55, 0.50, 1.0) * sp * 1.5;
}


// ---------------------------------------------------------------- 3D scene

const float FOCAL = 1.2;
const float PHI   = 1.61803399;
const vec3  L1    = vec3(-0.5824, 0.7280, 0.3610);   // normalize(-0.6, 0.75, 0.35)
const vec3  L2    = vec3(0.8135, -0.2712, 0.4881);   // normalize(0.75, -0.25, 0.45)

vec3  gRo, gRt, gUp, gFw;   // camera
float gR;                   // glass size (world units)
float gCs;                  // pyramid size
mat3  gPolyInv, gCoreInv;   // inverse rotations of the glass and the pyramid

mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }

vec3 toView(vec3 x)
{
    vec3 v = x - gRo;
    return vec3(dot(v, gRt), dot(v, gUp), dot(v, gFw));
}

vec2 proj(vec3 x)
{
    vec3 v = toView(x);
    return FOCAL * v.xy / max(v.z, 1e-3);
}

// ---- polyhedra: largest dot product between a direction and the face normals
float mdTetra(vec3 n)
{
    return max(max(dot(n, vec3(1.0, 1.0, 1.0)), dot(n, vec3(1.0, -1.0, -1.0))),
               max(dot(n, vec3(-1.0, 1.0, -1.0)), dot(n, vec3(-1.0, -1.0, 1.0)))) / sqrt(3.0);
}
float mdCube(vec3 n) { vec3 a = abs(n); return max(a.x, max(a.y, a.z)); }
float mdOcta(vec3 n) { vec3 a = abs(n); return (a.x + a.y + a.z) / sqrt(3.0); }
float mdDodeca(vec3 n)
{
    vec3 a = abs(n);
    vec3 c = normalize(vec3(0.0, 1.0, PHI));
    return max(max(dot(a, c), dot(a, c.zxy)), dot(a, c.yzx));
}
float mdIcosa(vec3 n)
{
    vec3 a = abs(n);
    vec3 c = normalize(vec3(0.0, 1.0 / PHI, PHI));
    float m = max(max(dot(a, c), dot(a, c.zxy)), dot(a, c.yzx));
    return max(m, (a.x + a.y + a.z) / sqrt(3.0));
}
// radius in a direction; every solid has its vertices at 1.1
float polyR(int k, vec3 n)
{
    if (k <= 0) return 0.3667 / mdTetra(n);
    if (k == 1) return 0.6351 / mdOcta(n);
    if (k == 2) return 0.6351 / mdCube(n);
    if (k == 3) return 0.8741 / mdIcosa(n);
    return 0.8741 / mdDodeca(n);
}

float glassR(vec3 n)
{
    n = gPolyInv * n;
    float s = clamp(uShape, 0.0, 4.0);
    int   i = int(floor(s));
    float f = smoothstep(0.0, 1.0, fract(s));   // eased blend over the whole interval
    float r = polyR(i, n);
    // blend the face planes (1/r), not the radii: in-between shapes stay faceted
    if (f > 0.0 && i < 4) r = 1.0 / mix(1.0 / r, 1.0 / polyR(i + 1, n), f);
    return gR * r;
}

float sdGlass(vec3 x)
{
    float l = length(x);
    return l - glassR(x / max(l, 1e-4));
}

vec3 glassNormal(vec3 x, float h)
{
    const vec2 k = vec2(1.0, -1.0);
    return normalize(k.xyy * sdGlass(x + k.xyy * h) + k.yyx * sdGlass(x + k.yyx * h)
                   + k.yxy * sdGlass(x + k.yxy * h) + k.xxx * sdGlass(x + k.xxx * h));
}

// ---- dark glass pyramid (square base), exact SDF by Inigo Quilez
float sdPyramid(vec3 p, float h)
{
    float m2 = h * h + 0.25;
    p.xz = abs(p.xz);
    p.xz = (p.z > p.x) ? p.zx : p.xz;
    p.xz -= 0.5;
    vec3 q = vec3(p.z, h * p.y - 0.5 * p.x, h * p.x + 0.5 * p.y);
    float s = max(-q.x, 0.0);
    float t = clamp((q.y - 0.5 * p.z) / (m2 + 0.25), 0.0, 1.0);
    float a = m2 * (q.x + s) * (q.x + s) + q.y * q.y;
    float b = m2 * (q.x + 0.5 * t) * (q.x + 0.5 * t) + (q.y - m2 * t) * (q.y - m2 * t);
    float d2 = min(q.y, -q.x * m2 - q.y * 0.5) > 0.0 ? 0.0 : min(a, b);
    return sqrt((d2 + q.z * q.z) / m2) * sign(max(q.z, -p.y));
}

float sdCore(vec3 x)
{
    vec3 q = abs(gCoreInv * x) - vec3(gCs * 0.92);     // small cube, slightly rounded edges
    return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - gCs * 0.08;
}

vec3 coreNormal(vec3 x, float h)
{
    const vec2 k = vec2(1.0, -1.0);
    return normalize(k.xyy * sdCore(x + k.xyy * h) + k.yyx * sdCore(x + k.yyx * h)
                   + k.yxy * sdCore(x + k.yxy * h) + k.xxx * sdCore(x + k.xxx * h));
}

vec2 sphIntersect(vec3 ro, vec3 rd, float r)
{
    float b = dot(ro, rd);
    float c = dot(ro, ro) - r * r;
    float h = b * b - c;
    if (h < 0.0) return vec2(-1.0);
    h = sqrt(h);
    return vec2(-b - h, -b + h);
}

// Robust glass span: fixed steps to find the first entry and the first exit after it,
// a minimum search for edges thinner than one step, then bisection.
vec2 glassSpan(vec3 ro, vec3 rd, float t0, float t1)
{
    const int N = 64;
    float dt = (t1 - t0) / float(N);
    float tp = t0;
    float fp = sdGlass(ro + rd * t0);
    float a = 0.0, b = 0.0, c = 0.0, e = 0.0;
    float tm = t0, fm = fp;
    bool found = false, exited = false;
    for (int i = 1; i <= N; i++)
    {
        float tc = t0 + dt * float(i);
        float fc = sdGlass(ro + rd * tc);
        if (fc < fm) { fm = fc; tm = tc; }
        if (!found && fp > 0.0 && fc <= 0.0) { a = tp; b = tc; found = true; }
        if (found && !exited && fp <= 0.0 && fc > 0.0) { c = tp; e = tc; exited = true; }
        tp = tc; fp = fc;
    }
    if (!found)
    {
        if (fm > dt) return vec2(-1.0);
        float lo = max(tm - dt, t0), hi = min(tm + dt, t1);
        for (int k = 0; k < 14; k++)
        {
            float m1 = lo + (hi - lo) / 3.0;
            float m2 = hi - (hi - lo) / 3.0;
            if (sdGlass(ro + rd * m1) < sdGlass(ro + rd * m2)) hi = m2; else lo = m1;
        }
        float tmid = 0.5 * (lo + hi);
        if (sdGlass(ro + rd * tmid) > 0.0) return vec2(-1.0);
        a = max(tm - dt, t0); b = tmid;
        c = tmid; e = min(tm + dt, t1); exited = true;
    }
    for (int k = 0; k < 10; k++)
    {
        float m = 0.5 * (a + b);
        if (sdGlass(ro + rd * m) > 0.0) a = m; else b = m;
    }
    float tout = t1;
    if (exited)
    {
        for (int k = 0; k < 10; k++)
        {
            float m = 0.5 * (c + e);
            if (sdGlass(ro + rd * m) <= 0.0) c = m; else e = m;
        }
        tout = 0.5 * (c + e);
    }
    return vec2(0.5 * (a + b), tout);
}

// ---- sound traces: thin oscilloscope-like waves instead of noisy bolts
float waveY(float s, float L, float seed, float t)
{
    float env = pow(sin(PI * clamp(s, 0.0, 1.0)), 0.9);
    float f   = uWaveFreq * clamp(L / 0.35, 0.2, 1.4);   // cycles follow the visible length
    float ph  = seed * 6.2831;
    float y = sin(TAU * f * s - t * 3.0 + ph)
            + uWaveHarm * 0.55 * sin(TAU * 2.0 * f * s - t * 5.3 + ph * 1.7)
            + uWaveHarm * 0.30 * sin(TAU * 3.0 * f * s + t * 7.1 + ph * 2.3);
    return y * env * uWaveAmp * min(L, 0.35) * mix(0.5, 1.0, smoothstep(0.05, 0.3, L));
}

vec3 soundBolt(vec2 p, vec2 a, vec2 b, float seed, float t, float wscale)
{
    vec2  ab = b - a;
    float L  = max(length(ab), 1e-4);
    vec2  dv = ab / L;
    vec2  nv = vec2(-dv.y, dv.x);
    vec2  pa = p - a;
    float s  = dot(pa, dv) / L;
    float v  = dot(pa, nv);
    if (s < -0.05 || s > 1.05 || abs(v) > uWaveAmp * 1.9 * L + 0.05) return vec3(0.0);

    float sc = clamp(s, 0.0, 1.0);
    vec3 cCore = mix(vec3(0.85, 0.95, 1.0), vec3(1.0, 0.80, 0.95), pow(sc, 3.0) * 0.6);
    vec3 cGlow = mix(vec3(0.30, 0.35, 1.0), vec3(0.90, 0.30, 0.90), pow(sc, 3.0) * 0.7);
    vec3 acc = vec3(0.0);
    for (int k = 0; k < 3; k++)
    {
        float amp = (k == 0) ? 1.0 : ((k == 1) ? 0.55 : -0.75);
        float ks  = seed + float(k) * 0.37;
        float tk  = t + float(k) * 0.4;
        float y0  = waveY(s, L, ks, tk) * amp;
        float y1  = waveY(s + 0.002, L, ks, tk) * amp;
        float sl  = (y1 - y0) / (0.002 * L);
        float dd  = abs(v - y0) / sqrt(1.0 + sl * sl);        // true distance: constant line width
        float w0  = 0.0012 * wscale;
        float core = exp(-dd * dd / (w0 * w0));
        float glow = exp(-dd / (0.008 * wscale));
        acc += (cCore * core * 1.4 + cGlow * glow * 0.16 * uGlow) * ((k == 0) ? 1.0 : 0.55);
    }
    float ends = smoothstep(-0.02, 0.02, s) * (1.0 - smoothstep(0.98, 1.02, s));
    float fl   = 1.0 - uFlicker * 0.2 * noise1(t * 30.0, seed + 9.1);
    return acc * ends * fl;
}

// ---- outer cage: wireframe cube + octahedron whose edges vibrate like strings
vec3 cageLine(vec2 p, vec3 A, vec3 B, float amp, float ph, float t, float zc0, vec3 tint)
{
    vec3  vA = toView(A), vB = toView(B);
    vec2  a  = FOCAL * vA.xy / max(vA.z, 1e-3);
    vec2  b  = FOCAL * vB.xy / max(vB.z, 1e-3);
    vec2  ab = b - a;
    float L  = max(length(ab), 1e-4);
    vec2  dv = ab / L;
    vec2  pa = p - a;
    float s  = dot(pa, dv) / L;
    float v  = dot(pa, vec2(-dv.y, dv.x));
    if (s < -0.02 || s > 1.02 || abs(v) > amp * L + 0.04) return vec3(0.0);
    float sc = clamp(s, 0.0, 1.0);
    float A0 = amp * L;
    float y0 = A0 * sin(PI * sc) * sin(TAU * 3.0 * sc - t * 4.0 + ph);
    float s1 = clamp(s + 0.003, 0.0, 1.0);
    float y1 = A0 * sin(PI * s1) * sin(TAU * 3.0 * s1 - t * 4.0 + ph);
    float sl = (y1 - y0) / (0.003 * L);
    float dd = abs(v - y0) / sqrt(1.0 + sl * sl);
    float zm = mix(vA.z, vB.z, sc);
    float wz = zc0 / max(zm, 1e-3);
    float w0 = 0.0010 * wz;
    float fade = mix(1.0, 0.30, smoothstep(zc0 - 0.6, zc0 + 1.0, zm));   // back edges dimmer
    float core = exp(-dd * dd / (w0 * w0));
    float glow = exp(-dd / (0.006 * wz));
    return (vec3(0.92, 0.95, 1.0) * core + tint * glow * 0.18) * fade;
}

vec3 cage(vec2 p, float R, mat3 M, float amp, float gain, float t, float zc0, vec3 tint)
{
    vec3 acc = vec3(0.0);
    float wc = (1.0 - uCageMix) * gain, wo = uCageMix * gain;
    if (wc > 0.01)
    {
        float h = R * 0.57735;
        for (int ax = 0; ax < 3; ax++)
        for (int j = 0; j < 4; j++)
        {
            float u = (mod(float(j), 2.0) < 1.0) ? -h : h;
            float w = (j < 2) ? -h : h;
            vec3 A = (ax == 0) ? vec3(-h, u, w) : ((ax == 1) ? vec3(u, -h, w) : vec3(u, w, -h));
            vec3 B = A; if (ax == 0) B.x = h; else if (ax == 1) B.y = h; else B.z = h;
            acc += cageLine(p, M * A, M * B, amp, float(ax * 4 + j) * 1.3, t, zc0, tint) * wc;
        }
    }
    if (wo > 0.01)
    {
        for (int pr = 0; pr < 3; pr++)
        for (int j = 0; j < 4; j++)
        {
            vec3 ea = (pr == 0) ? vec3(1, 0, 0) : ((pr == 1) ? vec3(0, 1, 0) : vec3(0, 0, 1));
            vec3 eb = (pr == 0) ? vec3(0, 1, 0) : ((pr == 1) ? vec3(0, 0, 1) : vec3(1, 0, 0));
            float sa = (mod(float(j), 2.0) < 1.0) ? -1.0 : 1.0;
            float sb = (j < 2) ? -1.0 : 1.0;
            acc += cageLine(p, M * (ea * sa * R), M * (eb * sb * R), amp, float(pr * 4 + j) * 2.1 + 0.7, t, zc0, tint) * wo;
        }
    }
    return acc;
}


// ---- inner wireframe cube, same line style as the cage
vec3 wireCube(vec2 p, float h, mat3 M, float amp, float t, float zc0, vec3 tint)
{
    vec3 acc = vec3(0.0);
    for (int ax = 0; ax < 3; ax++)
    for (int j = 0; j < 4; j++)
    {
        float u = (mod(float(j), 2.0) < 1.0) ? -h : h;
        float w = (j < 2) ? -h : h;
        vec3 A = (ax == 0) ? vec3(-h, u, w) : ((ax == 1) ? vec3(u, -h, w) : vec3(u, w, -h));
        vec3 B = A; if (ax == 0) B.x = h; else if (ax == 1) B.y = h; else B.z = h;
        acc += cageLine(p, M * A, M * B, amp, float(ax * 4 + j) * 0.9 + 4.0, t, zc0, tint);
    }
    return acc;
}


// ---- inner wireframe sphere: 4 meridians + 3 parallels, same line style as the cage;
// the rings ripple radially with the sound
vec3 spherePt(int ring, float a, float R, float amp, float t)
{
    vec3 q;
    if (ring < 4)
    {
        float ph = float(ring) * 0.7854;
        q = vec3(cos(a) * cos(ph), sin(a), cos(a) * sin(ph));
    }
    else
    {
        float lat = float(ring - 5) * 0.7854;
        q = vec3(cos(lat) * cos(a), sin(lat), cos(lat) * sin(a));
    }
    return q * R * (1.0 + amp * sin(6.0 * a - t * 4.0 + float(ring) * 1.3));
}

// Geodesic sphere (icosahedron subdivided once: 80 triangles) in the same thin-line style
// as the cage. Each pixel takes the nearest edge and is shaded once, so shared edges and
// vertices never double up. The mesh ripples radially with the sound.
const vec3 ICO[12] = vec3[12](
    vec3(-1.0,  PHI, 0.0), vec3( 1.0,  PHI, 0.0), vec3(-1.0, -PHI, 0.0), vec3( 1.0, -PHI, 0.0),
    vec3( 0.0, -1.0, PHI), vec3( 0.0,  1.0, PHI), vec3( 0.0, -1.0, -PHI), vec3( 0.0,  1.0, -PHI),
    vec3( PHI,  0.0, -1.0), vec3( PHI,  0.0, 1.0), vec3(-PHI,  0.0, -1.0), vec3(-PHI,  0.0, 1.0));
const ivec3 ICOF[20] = ivec3[20](
    ivec3(0, 11, 5), ivec3(0, 5, 1), ivec3(0, 1, 7), ivec3(0, 7, 10), ivec3(0, 10, 11),
    ivec3(1, 5, 9), ivec3(5, 11, 4), ivec3(11, 10, 2), ivec3(10, 7, 6), ivec3(7, 1, 8),
    ivec3(3, 9, 4), ivec3(3, 4, 2), ivec3(3, 2, 6), ivec3(3, 6, 8), ivec3(3, 8, 9),
    ivec3(4, 9, 5), ivec3(2, 4, 11), ivec3(6, 2, 10), ivec3(8, 6, 7), ivec3(9, 8, 1));

vec2 geoProj(vec3 dir, float R, mat3 M, float amp, float t, out vec3 vv)
{
    dir = normalize(dir);
    float nz = noise3(dir * uInNoiseFreq + vec3(1.7, 4.1, uInNoisePhase))
             + 0.5 * noise3(dir * uInNoiseFreq * 2.1 + vec3(8.3, 2.2, -uInNoisePhase * 1.3)) - 0.75;
    float r = R * (1.0 + amp * sin(7.0 * dot(dir, vec3(1.0, 1.3, 0.7)) - t * 4.0)) * (1.0 + 1.6 * uInNoise * nz);
    vv = toView(M * (dir * r));
    return FOCAL * vv.xy / max(vv.z, 1e-3);
}

void segMin(vec2 p, vec2 a, vec2 b, vec3 va, vec3 vb, inout float best, inout vec3 bp, inout vec3 bT)
{
    vec2  ab = b - a;
    float h  = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-8), 0.0, 1.0);
    float dd = length(p - a - ab * h);
    if (dd < best) { best = dd; bp = mix(va, vb, h); bT = vb - va; }
}

// Thin grey glass rods. Each rod is lit like a thin cylinder (Kajiya-Kay): it catches a
// sharp glint only where its direction is perpendicular to the half vector, so the glints
// slide along the edges as the mesh turns, while the body stays a dim neutral grey.
void wireSphere(inout vec3 col, vec2 p, vec2 c0, float R, mat3 M, float amp, float gain, float t, float zc0, vec3 tint)
{
    float Rm = R * (1.0 + amp) * (1.0 + 1.2 * uInNoise);  // largest radius the noise can reach
    float rp = FOCAL * Rm / max(zc0 - Rm, 1e-3);
    if (length(p - c0) > rp + 0.03) return;               // outside its screen footprint
    float best = 1e9;
    vec3  bp = vec3(0.0, 0.0, zc0), bT = vec3(1.0, 0.0, 0.0);
    for (int f = 0; f < 20; f++)
    {
        ivec3 F = ICOF[f];
        vec3  A = ICO[F.x], B = ICO[F.y], C = ICO[F.z];
        vec3  va, vb, vc, vab, vbc, vca;
        vec2 a  = geoProj(A, R, M, amp, t, va);
        vec2 b  = geoProj(B, R, M, amp, t, vb);
        vec2 c  = geoProj(C, R, M, amp, t, vc);
        vec2 ab = geoProj(A + B, R, M, amp, t, vab);
        vec2 bc = geoProj(B + C, R, M, amp, t, vbc);
        vec2 ca = geoProj(C + A, R, M, amp, t, vca);
        segMin(p, a, ab, va, vab, best, bp, bT);   segMin(p, ab, b, vab, vb, best, bp, bT);
        segMin(p, b, bc, vb, vbc, best, bp, bT);   segMin(p, bc, c, vbc, vc, best, bp, bT);
        segMin(p, c, ca, vc, vca, best, bp, bT);   segMin(p, ca, a, vca, va, best, bp, bT);
        segMin(p, ab, bc, vab, vbc, best, bp, bT); segMin(p, bc, ca, vbc, vca, best, bp, bT);
        segMin(p, ca, ab, vca, vab, best, bp, bT);
    }
    float wz   = zc0 / max(bp.z, 1e-3);
    float w0   = 0.00055 * wz;
    float fade = mix(1.0, 0.35, smoothstep(zc0 - 0.6 * R, zc0 + R, bp.z));   // back of the mesh dimmer

    vec3  T  = normalize(bT);
    vec3  V  = -normalize(bp);
    vec3  L1v = vec3(dot(L1, gRt), dot(L1, gUp), dot(L1, gFw));
    vec3  L2v = vec3(dot(L2, gRt), dot(L2, gUp), dot(L2, gFw));
    float s1 = sqrt(max(1.0 - pow(dot(T, normalize(L1v + V)), 2.0), 0.0));
    float s2 = sqrt(max(1.0 - pow(dot(T, normalize(L2v + V)), 2.0), 0.0));
    float glint = pow(s1, 90.0) * 1.6 + pow(s2, 40.0) * 0.35;
    float edge  = 1.0 - abs(dot(T, V));                    // rods seen side-on look a bit denser

    float core = exp(-best * best / (w0 * w0));
    float halo = exp(-best / (0.0028 * wz));
    vec3  grey = vec3(0.50, 0.52, 0.55);                   // neutral, slightly cool glass grey
    col *= 1.0 - 0.25 * core * fade * gain;                // the glass darkens what is behind a little
    col += (grey * core * (0.55 + 0.35 * edge)
          + vec3(1.0, 0.99, 0.97) * core * glint
          + vec3(0.75, 0.80, 0.90) * halo * (0.05 + 0.20 * glint)) * fade * gain;
}


// ---- echo shells: wireframe copies of the main polyhedron, drawn analytically.
// Every solid is convex and defined by its gauge G(x) = max_i dot(x, n_i) / c (G = 1 on the
// surface); the blend between two solids mixes the gauges, exactly like glassR. A ray finds
// the shell with a ternary search for the minimum of G plus bisection, and the edges are
// where the two largest plane values meet.
float polyG(int k, vec3 x)
{
    if (k <= 0) return mdTetra(x) / 0.3667;
    if (k == 1) return mdOcta(x) / 0.6351;
    if (k == 2) return mdCube(x) / 0.6351;
    if (k == 3) return mdIcosa(x) / 0.8741;
    return mdDodeca(x) / 0.8741;
}
float polySin(int k)   // sine of the dihedral-normal angle: converts plane gaps into distances
{
    if (k <= 1) return 0.943;
    if (k == 2) return 1.0;
    if (k == 3) return 0.667;
    return 0.894;
}
vec2 push2(vec2 t, float v) { return (v > t.x) ? vec2(v, t.x) : vec2(t.x, max(t.y, v)); }
vec2 top2(int k, vec3 x)
{
    vec2 t = vec2(-1e9);
    if (k <= 0)
    {
        t = push2(t, dot(x, vec3( 1.0,  1.0,  1.0)));
        t = push2(t, dot(x, vec3( 1.0, -1.0, -1.0)));
        t = push2(t, dot(x, vec3(-1.0,  1.0, -1.0)));
        t = push2(t, dot(x, vec3(-1.0, -1.0,  1.0)));
        return t * 0.57735;
    }
    if (k == 2)
    {
        t = push2(t, x.x); t = push2(t, -x.x); t = push2(t, x.y);
        t = push2(t, -x.y); t = push2(t, x.z); t = push2(t, -x.z);
        return t;
    }
    if (k == 1 || k == 3)
    {
        for (int j = 0; j < 8; j++)
        {
            vec3 sg = vec3(mod(float(j), 2.0) < 1.0 ? -1.0 : 1.0,
                           mod(floor(float(j) / 2.0), 2.0) < 1.0 ? -1.0 : 1.0,
                           (j < 4) ? -1.0 : 1.0);
            t = push2(t, dot(x, sg) * 0.57735);
        }
        if (k == 1) return t;
    }
    vec3 c = (k == 3) ? normalize(vec3(0.0, 1.0 / PHI, PHI)) : normalize(vec3(0.0, 1.0, PHI));
    for (int j = 0; j < 4; j++)
    {
        float sa = mod(float(j), 2.0) < 1.0 ? -1.0 : 1.0;
        float sb = (j < 2) ? -1.0 : 1.0;
        vec3 q = vec3(0.0, sa * c.y, sb * c.z);
        t = push2(t, dot(x, q));
        t = push2(t, dot(x, q.zxy));
        t = push2(t, dot(x, q.yzx));
    }
    return t;
}

float echoG(vec3 x, float shp, mat3 Minv, float sc)
{
    vec3  xl = Minv * x / sc;
    float s  = clamp(shp, 0.0, 4.0);
    int   i  = int(floor(s));
    float f  = smoothstep(0.0, 1.0, fract(s));
    float gg = polyG(i, xl);
    if (f > 0.0 && i < 4) gg = mix(gg, polyG(i + 1, xl), f);
    return gg;
}

vec3 echoEdges(vec3 x, float off, float shp, mat3 Minv, float sc, float zc0, vec3 tint)
{
    vec3  xl = Minv * x / sc;
    float s  = clamp(shp, 0.0, 4.0);
    int   i  = int(floor(s));
    float f  = smoothstep(0.0, 1.0, fract(s));
    vec2  ta = top2(i, xl);
    float dA = (ta.x - ta.y) / polySin(i) * sc;
    float dB = 1e9;
    if (f > 0.0 && i < 4) { vec2 tb2 = top2(i + 1, xl); dB = (tb2.x - tb2.y) / polySin(i + 1) * sc; }
    float z  = toView(x).z;
    float w  = 0.0009 * z / FOCAL;                         // ~1 px line, in world units
    float wA = sqrt(1.0 - f), wB = sqrt(f);                // both edge sets exist while blending
    float lA = sqrt(dA * dA + off * off), lB = sqrt(dB * dB + off * off);
    float core = max(exp(-lA * lA / (w * w)) * wA, exp(-lB * lB / (w * w)) * wB);
    float glow = max(exp(-lA / (6.0 * w)) * wA, exp(-lB / (6.0 * w)) * wB);
    return vec3(0.92, 0.95, 1.0) * core + tint * glow * 0.18;
}

vec3 echoShell(vec3 ro, vec3 rd, float S, float shp, float yaw, float gain, float zc0, vec3 tint)
{
    if (gain < 0.01) return vec3(0.0);
    float sc   = gR * S;
    mat3  Minv = transpose(rotY(yaw) * rotX(uPolyRot.y));
    vec2  tb   = sphIntersect(ro, rd, 1.12 * sc);
    if (tb.y <= 0.0) return vec3(0.0);
    float lo = max(tb.x, 0.0), hi = tb.y;
    for (int k = 0; k < 22; k++)
    {
        float m1 = lo + (hi - lo) / 3.0, m2 = hi - (hi - lo) / 3.0;
        if (echoG(ro + rd * m1, shp, Minv, sc) < echoG(ro + rd * m2, shp, Minv, sc)) hi = m2; else lo = m1;
    }
    float tm = 0.5 * (lo + hi);
    vec3  xm = ro + rd * tm;
    float gm = echoG(xm, shp, Minv, sc);
    if (gm >= 1.0)
    {
        // ray passes outside: test the nearest surface point (silhouette edges)
        vec3 xs = xm / gm;
        return echoEdges(xs, length(xm - xs), shp, Minv, sc, zc0, tint) * gain;
    }
    float a = max(tb.x, 0.0), b = tm;
    for (int k = 0; k < 14; k++) { float m = 0.5 * (a + b); if (echoG(ro + rd * m, shp, Minv, sc) > 1.0) a = m; else b = m; }
    float tf = 0.5 * (a + b);
    return echoEdges(ro + rd * tf, 0.0, shp, Minv, sc, zc0, tint) * gain;   // front edges only: cleaner
}


void main()
{
    vec2 res = uRes;
    vec2 p   = (vUV.st - 0.5) * res / res.y - uCenter;
    float t  = uTime * uSpeed;

    p  += uShake * 0.012 * vec2(noise1(t * 0.8, 1.0) - 0.5, noise1(t * 0.7, 2.0) - 0.5);
    gR  = uSize;
    gCs = 0.10 * gR * (1.0 + 0.15 * uEnergy);
    gPolyInv = transpose(rotY(uPolyRot.x) * rotX(uPolyRot.y));
    {
        // inner mesh: its own motion, independent from the glass and the echoes.
        // It spins (uCoreSpin) around an axis that wanders on its own (uCoreTilt).
        vec3  ax = normalize(vec3(0.75 * sin(uCoreTilt), 1.0, 0.75 * cos(uCoreTilt * 0.71 + 1.3)));
        float ca = cos(uCoreSpin), sa = sin(uCoreSpin);
        mat3  K  = mat3(0.0, ax.z, -ax.y,  -ax.z, 0.0, ax.x,  ax.y, -ax.x, 0.0);
        mat3  Rc = mat3(1.0) + sa * K + (1.0 - ca) * (K * K);   // Rodrigues: rotation about ax
        gCoreInv = transpose(Rc);
    }

    float cp = cos(uCamRot.y);
    gRo = uCamDist * vec3(sin(uCamRot.x) * cp, sin(uCamRot.y), cos(uCamRot.x) * cp);
    gFw = normalize(-gRo);
    gRt = normalize(cross(gFw, vec3(0.0, 1.0, 0.0)));
    gUp = cross(gRt, gFw);
    vec3 rd = normalize(gFw * FOCAL + gRt * p.x + gUp * p.y);
    vec3 ro = gRo;

    vec3  col  = vec3(0.012, 0.000, 0.035);
    float kR   = gR / 0.42;
    float dmin = length(ro - rd * dot(ro, rd));
    vec3  tint = vec3(0.85, 0.35, 0.95);                // plasma colour for edges and reflections

    // ---- pyramid core (sphere traced inside its bounding sphere)
    float coreT = -1.0;
    vec2  tcb = vec2(-1.0);                         // the core is a wireframe now: no solid
    if (tcb.y > 0.0)
    {
        float tt = max(tcb.x, 0.0);
        for (int i = 0; i < 48; i++)
        {
            float d = sdCore(ro + rd * tt);
            if (d < 0.0004 * gR) { coreT = tt; break; }
            tt += d;
            if (tt > tcb.y) break;
        }
    }

    // ---- glass: entry and exit points
    float RB = gR * 1.18;
    vec2  tb = sphIntersect(ro, rd, RB);
    bool  hit = false;
    float tin = 0.0, tout = 0.0;
    if (tb.y > 0.0)
    {
        vec2 sp = glassSpan(ro, rd, max(tb.x, 0.0), tb.y);
        if (sp.x > 0.0) { hit = true; tin = sp.x; tout = sp.y; }
    }

    if (hit)
    {
        // ---- volumetric haze between the glass and the pyramid
        float tend = (coreT > 0.0) ? min(tout, coreT) : tout;
        int   ns   = int(clamp(uSteps, 4.0, 64.0));
        float dt   = (tend - tin) / float(ns);
        float jit  = hash13(vec3(gl_FragCoord.xy, floor(uTime * 24.0)));
        vec3  acc  = vec3(0.0);
        for (int i = 0; i < 64; i++)
        {
            if (i >= ns) break;
            vec3  x  = ro + rd * (tin + (float(i) + jit) * dt);
            float lx = length(x);
            float rr = lx / glassR(x / max(lx, 1e-4));
            vec3  q  = x / gR * 1.7 + vec3(0.0, 0.0, t * 0.06);
            float s1 = smoothstep(0.35, 0.80, fbm3(q + vec3(0.0, 0.0, 3.0), 2));
            float s2 = smoothstep(0.40, 0.80, fbm3(q * 1.8 + vec3(7.0, 2.0, 1.0), 2));
            float shell = 0.3 + 1.5 * rr * rr;
            acc += (vec3(0.10, 0.10, 0.60) * s1 * s1 + vec3(0.50, 0.10, 0.52) * s2 * s2 * 0.5)
                   * shell * dt / gR;
        }
        col += acc * 0.40;
        col += vec3(0.55, 0.12, 0.60) * exp(-dmin / (0.08 * kR)) * 0.30;

        // ---- glass surface: fresnel, softbox reflections, glowing edges front and back
        vec3  xp   = ro + rd * tin;
        vec3  N    = glassNormal(xp, 0.002);
        vec3  Nw   = glassNormal(xp, 0.03 * gR);
        float edge = smoothstep(0.02, 0.20, 1.0 - dot(N, Nw));
        float ndv  = clamp(dot(N, -rd), 0.0, 1.0);
        float fres = pow(1.0 - ndv, 3.0);
        col += vec3(0.85, 0.25, 0.85) * fres * 0.40;
        col += tint * edge * 0.55 * uEdgeGlow;

        vec3  Rf  = reflect(rd, N);
        float sp1 = pow(max(dot(Rf, L1), 0.0), 160.0);
        float sb1 = smoothstep(0.85, 0.97, dot(Rf, L1));
        float sp2 = pow(max(dot(Rf, L2), 0.0), 60.0);
        col += vec3(1.0, 0.92, 1.0) * (sp1 * 1.4 + sb1 * 0.12) * (0.4 + 0.6 * fres + 0.2);
        col += vec3(0.60, 0.40, 1.0) * sp2 * 0.30;

        vec3  xb  = ro + rd * tout;
        vec3  Nb  = glassNormal(xb, 0.002);
        vec3  Nbw = glassNormal(xb, 0.03 * gR);
        float eb  = smoothstep(0.02, 0.20, 1.0 - dot(Nb, Nbw));
        float fb  = pow(1.0 - clamp(dot(Nb, rd), 0.0, 1.0), 4.0);
        col += vec3(0.50, 0.15, 0.55) * fb * 0.18;
        col += tint * eb * 0.22 * uEdgeGlow;            // back edges seen through the glass
    }
    col += vec3(0.50, 0.15, 0.55) * exp(-max(dmin - gR, 0.0) / (0.05 * kR)) * 0.08 * (hit ? 0.0 : 1.0);

    // ---- bolts: 3D endpoints on the glass, drawn in screen space with depth
    vec2  c0  = proj(vec3(0.0));
    float zc0 = toView(vec3(0.0)).z;
    float Rsc = FOCAL * gR / sqrt(max(uCamDist * uCamDist - gR * gR, 1e-3));
    vec3  fx  = vec3(0.0);
    int   n   = 0;   // bolts removed (was: int(clamp(uCount + 3.0 * uEnergy, 1.0, 12.0)))
    for (int i = 0; i < 12; i++)
    {
        if (i >= n) break;
        float fi = float(i);

        float life  = 2.4 + 2.6 * hash11(fi * 3.1 + 0.5);
        float tt    = t / life + hash11(fi * 7.7 + 1.3);
        float cyc   = floor(tt);
        float f     = fract(tt);
        float alpha = smoothstep(0.0, 0.12, f) * (1.0 - smoothstep(0.82, 1.0, f));

        float k1 = hash11(cyc * 13.7 + fi * 5.3);
        float k2 = hash11(cyc * 7.1  + fi * 11.9 + 3.0);
        float k3 = hash11(cyc * 3.3  + fi * 17.1 + 5.0);
        float k4 = hash11(cyc * 9.9  + fi * 2.7 + 8.0);

        float th = k1 * TAU + 0.5 * sin(t * 0.7 + fi * 2.0);
        float zc = (1.0 - 2.0 * k2) * 0.92;
        float sr = sqrt(1.0 - zc * zc);
        vec3 dir = vec3(sr * cos(th), zc, sr * sin(th));

        if (uTouch.z > 0.001)
        {
            vec2  tq  = uTouch.xy / Rsc;
            float tz  = sqrt(max(1.0 - dot(tq, tq), 0.0));
            vec3  tdv = normalize(gRt * tq.x + gUp * tq.y - gFw * tz + vec3(0.0, 0.0, 1e-4));
            dir = normalize(mix(dir, tdv, clamp(uTouch.z, 0.0, 1.0) * step(k4, 0.65)));
        }

        vec3  E     = dir * glassR(dir) * 0.97;
        vec3  vE    = toView(E);
        vec2  e     = FOCAL * vE.xy / max(vE.z, 1e-3);
        float back  = smoothstep(-0.3, 0.9, (vE.z - zc0) / gR);
        float depth = mix(1.0, 0.40, back);
        float wsc   = (zc0 / max(vE.z, 1e-3)) * mix(1.0, 1.6, back);
        vec2  ab    = e - c0;
        float Le    = length(ab);
        vec2  dv    = ab / max(Le, 1e-4);
        vec2  nv    = vec2(-dv.y, dv.x);
        float seed  = fi * 1.37 + cyc * 0.71;

        vec3 b = soundBolt(p, c0, e, seed, t, wsc) * alpha * depth
               + contact(p, e, -dv, depth) * alpha * uTipGain;

        if (k3 > 0.78)
        {
            float s0   = 0.5 + 0.25 * k4;
            float w1s  = waveY(s0, Le, seed, t);
            vec2  bs   = c0 + ab * s0 + nv * w1s;
            vec3  side = normalize(cross(dir, vec3(0.31, 0.83, 0.46)));
            vec3  dir2 = normalize(dir + ((k1 < 0.5) ? 0.35 : -0.35) * side);
            vec3  E2   = dir2 * glassR(dir2) * 0.97 * (0.90 + 0.10 * k2);
            vec3  vE2  = toView(E2);
            vec2  e2   = FOCAL * vE2.xy / max(vE2.z, 1e-3);
            vec2  in2  = normalize(bs - e2 + vec2(1e-5, 0.0));
            b += soundBolt(p, bs, e2, fi * 2.11 + cyc * 1.3, t, 0.75 * wsc) * alpha * depth;
            b += contact(p, e2, in2, depth * 0.85) * alpha * uTipGain;
        }
        fx += b;
    }
    float fmask = hit ? 1.0 : 1.0 - smoothstep(0.0, 0.06 * gR, dmin - gR);
    col += fx * fmask * uIntensity * (1.0 + 0.5 * uEnergy);

    // ---- light leaking around the pyramid
    vec2  pc  = p - c0;
    float rs  = length(pc);
    float rcs = FOCAL * 1.2 * gCs / max(zc0, 1e-3);
    if (false) col += (vec3(1.0, 0.40, 0.90) * exp(-max(rs - rcs, 0.0) / 0.03) * 0.8
          + vec3(0.60, 0.25, 1.0) * exp(-max(rs - rcs, 0.0) / 0.09) * 0.25) * uGlow;

    // ---- outer echoes: the main polyhedron repeated as delayed wireframe shells that
    // fade out from the nearest to the farthest
    float hs = 1.0 + 0.06 * uEchoPulse;
    col += echoShell(ro, rd, uEchoScale.x * hs,                          uEchoA.x, uEchoA.y, uEchoGain.x, zc0, tint);
    col += echoShell(ro, rd, uEchoScale.y * hs * (1.0 + 0.02 * uEchoPulse), uEchoB.x, uEchoB.y, uEchoGain.y, zc0, tint);
    col += echoShell(ro, rd, uEchoScale.z * hs * (1.0 + 0.04 * uEchoPulse), uEchoC.x, uEchoC.y, uEchoGain.z, zc0, tint);
    col += echoShell(ro, rd, uEchoScale.w * hs * (1.0 + 0.06 * uEchoPulse), uEchoD.x, uEchoD.y, uEchoGain.w, zc0, tint);

    // wireframe sphere, same style as the outer cage, with echo on hits
    mat3  iM = transpose(gCoreInv);
    float iR = gCs * 1.6;
    float iA = 2.0 * uCageWave;
    wireSphere(col, p, c0, iR, iM, iA, 1.0, t, zc0, tint);
    if (uCageEcho > 0.02)
        wireSphere(col, p, c0, iR * (1.0 + 0.6 * (1.0 - uCageEcho)), iM * rotY(0.3 * (1.0 - uCageEcho)),
                   iA * 0.5, 0.7 * uCageEcho * uCageEcho, t, zc0, tint);

    // ---- (unused) solid core shading, kept off by coreT = -1
    if (coreT > 0.0)
    {
        vec3  xc   = ro + rd * coreT;
        vec3  Nc   = coreNormal(xc, 0.0015 * gCs);
        vec3  Ncw  = coreNormal(xc, 0.04 * gCs);
        float edge = smoothstep(0.02, 0.25, 1.0 - dot(Nc, Ncw));
        float ndv  = clamp(dot(Nc, -rd), 0.0, 1.0);
        float F    = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
        vec3  Rf   = reflect(rd, Nc);
        float sp   = pow(max(dot(Rf, L1), 0.0), 220.0) * 1.6 + pow(max(dot(Rf, L2), 0.0), 70.0) * 0.4;
        float env  = 0.5 + 0.5 * Rf.y;                  // dim gradient reflection
        vec3 shade = vec3(0.010, 0.006, 0.022)
                   + tint * F * (0.25 + 0.35 * env)
                   + vec3(1.0, 0.95, 1.0) * sp
                   + tint * edge * 0.7 * uEdgeGlow;
        col = mix(col, shade, 0.88);                     // 12 % of the plasma shows through
    }

    col = 1.0 - exp(-col * 1.25);
    col = hueShift(col, uHue);
    float g = hash13(vec3(gl_FragCoord.xy, floor(uTime * 24.0)));
    col += (g - 0.5) * uGrain;

    fragColor = vec4(max(col, 0.0), 1.0);
}
