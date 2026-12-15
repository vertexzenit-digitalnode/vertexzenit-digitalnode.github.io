#version 300 es
// ---------------------------------------------------------------------------------------
// DataGEO  ·  VertexZenit:DigitalNode
// (c) 2026 José Antonio Vertedor Romero  ·  https://vertexzenit-digitalnode.github.io
// Licence: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/) - free to download,
// use and adapt with attribution.
//
// Polyhedral glass (tetra / octa / cube / icosa / dodeca) with a raymarched volume haze,
// delayed wireframe echo shells and a geodesic inner mesh. Original code by the author,
// loosely inspired by the idea of a plasma globe. Written as a GLSL TOP for TouchDesigner,
// where the uniforms are driven by audio analysis; this WebGL2 version is driven by the
// pointer (see datageo.js).
//
// Web version, lighter than the TouchDesigner one:
//  - the inner geodesic mesh is computed once per frame on the CPU (uGeoA / uGeoB)
//    instead of once per pixel;
//  - fewer samples in the glass span and in the echo-shell searches;
//  - unused parts of the original (bolts, cage, solid core) removed.
// ---------------------------------------------------------------------------------------
precision highp float;
precision highp int;

in vec2 vUV;
out vec4 fragColor;

uniform vec2  uRes;        // output resolution in pixels
uniform float uTime;
uniform float uSpeed;
uniform float uHue;
uniform float uSize;
uniform float uShake;
uniform float uGrain;
uniform vec2  uCamRot;     // camera orbit: x = yaw, y = pitch (radians)
uniform float uCamDist;    // camera distance
uniform float uSteps;      // haze volume steps (quality / cost)
uniform float uShape;      // 0 tetrahedron, 1 octahedron, 2 cube, 3 icosahedron, 4 dodecahedron
uniform vec2  uPolyRot;    // glass rotation: x = yaw, y = tilt (radians)
uniform float uEdgeGlow;   // glow of the glass edges
uniform float uInNoise;    // inner mesh noise amount (only used for its screen footprint)
uniform float uCageWave;   // ripple of the inner mesh
uniform vec2  uEchoA;      // first echo shell: shape, yaw (delayed copy of the main solid)
uniform vec2  uEchoB;      // second echo shell: shape, yaw (more delayed)
uniform vec4  uEchoScale;  // size of the shells (x glass size)
uniform vec4  uEchoGain;   // brightness of the shells
uniform float uEchoPulse;  // shells breathe out on hits
uniform float uCageEcho;   // expanding echo of the inner mesh on hits (0..1)
uniform vec2  uCore;       // inner mesh: x = radius, y = echo radius (world units)
uniform vec3  uGeoA[42];   // inner mesh vertices in view space (12 corners + 30 edge midpoints)
uniform vec3  uGeoB[42];   // echo copy of the inner mesh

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

float fbm2(vec3 p)          // two octaves
{
    float v = 0.5 * noise3(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    v += 0.25 * noise3(p);
    return v / 0.75;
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

// ---------------------------------------------------------------- 3D scene

const float FOCAL = 1.2;
const float PHI   = 1.61803399;
const vec3  L1    = vec3(-0.5824, 0.7280, 0.3610);   // normalize(-0.6, 0.75, 0.35)
const vec3  L2    = vec3(0.8135, -0.2712, 0.4881);   // normalize(0.75, -0.25, 0.45)

vec3  gRo, gRt, gUp, gFw;   // camera
float gR;                   // glass size (world units)
mat3  gPolyInv;             // inverse rotation of the glass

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

vec2 sphIntersect(vec3 ro, vec3 rd, float r)
{
    float b = dot(ro, rd);
    float c = dot(ro, ro) - r * r;
    float h = b * b - c;
    if (h < 0.0) return vec2(-1.0);
    h = sqrt(h);
    return vec2(-b - h, -b + h);
}

// Glass span: fixed steps to find the first entry and the first exit after it,
// a minimum search for edges thinner than one step, then bisection.
vec2 glassSpan(vec3 ro, vec3 rd, float t0, float t1)
{
    const int N = 24;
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
        for (int k = 0; k < 10; k++)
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
    for (int k = 0; k < 9; k++)
    {
        float m = 0.5 * (a + b);
        if (sdGlass(ro + rd * m) > 0.0) a = m; else b = m;
    }
    float tout = t1;
    if (exited)
    {
        for (int k = 0; k < 9; k++)
        {
            float m = 0.5 * (c + e);
            if (sdGlass(ro + rd * m) <= 0.0) c = m; else e = m;
        }
        tout = 0.5 * (c + e);
    }
    return vec2(0.5 * (a + b), tout);
}

// ---- inner geodesic mesh (icosahedron subdivided once: 120 edges). Vertices arrive in
// view space from the CPU; each pixel takes the nearest edge and is shaded once.
const ivec2 GEOE[120] = ivec2[120](
    ivec2(0,12), ivec2(0,14), ivec2(0,16), ivec2(0,18), ivec2(0,20), ivec2(1,15), ivec2(1,16), ivec2(1,17),
    ivec2(1,23), ivec2(1,30), ivec2(2,26), ivec2(2,27), ivec2(2,35), ivec2(2,36), ivec2(2,37), ivec2(3,32),
    ivec2(3,34), ivec2(3,36), ivec2(3,38), ivec2(3,40), ivec2(4,24), ivec2(4,25), ivec2(4,33), ivec2(4,34),
    ivec2(4,35), ivec2(5,13), ivec2(5,14), ivec2(5,15), ivec2(5,22), ivec2(5,25), ivec2(6,28), ivec2(6,29),
    ivec2(6,37), ivec2(6,38), ivec2(6,39), ivec2(7,17), ivec2(7,18), ivec2(7,19), ivec2(7,28), ivec2(7,31),
    ivec2(8,30), ivec2(8,31), ivec2(8,39), ivec2(8,40), ivec2(8,41), ivec2(9,22), ivec2(9,23), ivec2(9,32),
    ivec2(9,33), ivec2(9,41), ivec2(10,19), ivec2(10,20), ivec2(10,21), ivec2(10,26), ivec2(10,29), ivec2(11,12),
    ivec2(11,13), ivec2(11,21), ivec2(11,24), ivec2(11,27), ivec2(12,13), ivec2(12,14), ivec2(12,20), ivec2(12,21),
    ivec2(13,14), ivec2(13,24), ivec2(13,25), ivec2(14,15), ivec2(14,16), ivec2(15,16), ivec2(15,22), ivec2(15,23),
    ivec2(16,17), ivec2(16,18), ivec2(17,18), ivec2(17,30), ivec2(17,31), ivec2(18,19), ivec2(18,20), ivec2(19,20),
    ivec2(19,28), ivec2(19,29), ivec2(20,21), ivec2(21,26), ivec2(21,27), ivec2(22,23), ivec2(22,25), ivec2(22,33),
    ivec2(23,30), ivec2(23,41), ivec2(24,25), ivec2(24,27), ivec2(24,35), ivec2(25,33), ivec2(26,27), ivec2(26,29),
    ivec2(26,37), ivec2(27,35), ivec2(28,29), ivec2(28,31), ivec2(28,39), ivec2(29,37), ivec2(30,31), ivec2(30,41),
    ivec2(31,39), ivec2(32,33), ivec2(32,34), ivec2(32,40), ivec2(32,41), ivec2(33,34), ivec2(34,35), ivec2(34,36),
    ivec2(35,36), ivec2(36,37), ivec2(36,38), ivec2(37,38), ivec2(38,39), ivec2(38,40), ivec2(39,40), ivec2(40,41));

vec3 geoPt(int set, int i) { return (set == 0) ? uGeoA[i] : uGeoB[i]; }

// Thin grey glass rods lit like thin cylinders (Kajiya-Kay): a sharp glint only where the
// rod is perpendicular to the half vector, so glints slide along the edges as the mesh turns.
void wireSphere(inout vec3 col, vec2 p, vec2 c0, float R, float amp, float gain, float zc0, int set)
{
    float Rm = R * (1.0 + amp) * (1.0 + 1.2 * uInNoise);  // largest radius the noise can reach
    float rp = FOCAL * Rm / max(zc0 - Rm, 1e-3);
    if (length(p - c0) > rp + 0.03) return;               // outside its screen footprint
    float best = 1e9;
    vec3  bp = vec3(0.0, 0.0, zc0), bT = vec3(1.0, 0.0, 0.0);
    for (int k = 0; k < 120; k++)
    {
        vec3 va = geoPt(set, GEOE[k].x);
        vec3 vb = geoPt(set, GEOE[k].y);
        vec2 a  = FOCAL * va.xy / max(va.z, 1e-3);
        vec2 b  = FOCAL * vb.xy / max(vb.z, 1e-3);
        vec2 ab = b - a;
        float h  = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-8), 0.0, 1.0);
        float dd = length(p - a - ab * h);
        if (dd < best) { best = dd; bp = mix(va, vb, h); bT = vb - va; }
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

vec3 echoEdges(vec3 x, float off, float shp, mat3 Minv, float sc, vec3 tint)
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

vec3 echoShell(vec3 ro, vec3 rd, float S, float shp, float yaw, float gain, vec3 tint)
{
    if (gain < 0.01) return vec3(0.0);
    float sc   = gR * S;
    mat3  Minv = transpose(rotY(yaw) * rotX(uPolyRot.y));
    vec2  tb   = sphIntersect(ro, rd, 1.12 * sc);
    if (tb.y <= 0.0) return vec3(0.0);
    float lo = max(tb.x, 0.0), hi = tb.y;
    for (int k = 0; k < 14; k++)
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
        return echoEdges(xs, length(xm - xs), shp, Minv, sc, tint) * gain;
    }
    float a = max(tb.x, 0.0), b = tm;
    for (int k = 0; k < 10; k++) { float m = 0.5 * (a + b); if (echoG(ro + rd * m, shp, Minv, sc) > 1.0) a = m; else b = m; }
    float tf = 0.5 * (a + b);
    return echoEdges(ro + rd * tf, 0.0, shp, Minv, sc, tint) * gain;   // front edges only: cleaner
}

void main()
{
    vec2 p   = (vUV - 0.5) * uRes / uRes.y;
    float t  = uTime * uSpeed;

    p  += uShake * 0.012 * vec2(noise1(t * 0.8, 1.0) - 0.5, noise1(t * 0.7, 2.0) - 0.5);
    gR  = uSize;
    gPolyInv = transpose(rotY(uPolyRot.x) * rotX(uPolyRot.y));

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
        // ---- volumetric haze inside the glass
        int   ns   = int(clamp(uSteps, 4.0, 32.0));
        float dt   = (tout - tin) / float(ns);
        float jit  = hash13(vec3(gl_FragCoord.xy, floor(uTime * 24.0)));
        vec3  acc  = vec3(0.0);
        for (int i = 0; i < 32; i++)
        {
            if (i >= ns) break;
            vec3  x  = ro + rd * (tin + (float(i) + jit) * dt);
            float lx = length(x);
            float rr = lx / glassR(x / max(lx, 1e-4));
            vec3  q  = x / gR * 1.7 + vec3(0.0, 0.0, t * 0.06);
            float s1 = smoothstep(0.35, 0.80, fbm2(q + vec3(0.0, 0.0, 3.0)));
            float s2 = smoothstep(0.40, 0.80, fbm2(q * 1.8 + vec3(7.0, 2.0, 1.0)));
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

    vec2  c0  = proj(vec3(0.0));
    float zc0 = toView(vec3(0.0)).z;

    // ---- outer echoes: the main polyhedron repeated as delayed wireframe shells
    float hs = 1.0 + 0.06 * uEchoPulse;
    col += echoShell(ro, rd, uEchoScale.x * hs,                             uEchoA.x, uEchoA.y, uEchoGain.x, tint);
    col += echoShell(ro, rd, uEchoScale.y * hs * (1.0 + 0.02 * uEchoPulse), uEchoB.x, uEchoB.y, uEchoGain.y, tint);

    // ---- inner geodesic mesh, with an expanding echo on hits
    float iA = 2.0 * uCageWave;
    wireSphere(col, p, c0, uCore.x, iA, 1.0, zc0, 0);
    if (uCageEcho > 0.02)
        wireSphere(col, p, c0, uCore.y, iA * 0.5, 0.7 * uCageEcho * uCageEcho, zc0, 1);

    col = 1.0 - exp(-col * 1.25);
    col = hueShift(col, uHue);
    float g = hash13(vec3(gl_FragCoord.xy, floor(uTime * 24.0)));
    col += (g - 0.5) * uGrain;

    fragColor = vec4(max(col, 0.0), 1.0);
}
