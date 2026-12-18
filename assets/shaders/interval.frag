#version 300 es
// ---------------------------------------------------------------------------------------
// Interval  ·  VertexZenit:DigitalNode
// (c) 2026 José Antonio Vertedor-Romero  ·  https://vertexzenit-digitalnode.github.io
// Developers: José Antonio Vertedor-Romero, with Claude Code (Anthropic) as co-developer
// Licence: MIT (https://github.com/vertexzenit-digitalnode/vertexzenit-shaders)
//
// A solid reduced to evenly spaced hairline slices, front and back, on a black ground.
// Each click morphs it into the next solid (octahedron, cube, sphere, cylinder, torus,
// and back) and breaks the solid for a moment: bands of rows torn sideways, blocks
// quantised, channels split, bands inverted and columns dropped, at 24 steps a second;
// the ground, the waveform and the ruler stay intact around it.
// One slice at a time is read out in the accent colour, like a scanning register;
// a waveform and a ruler of ticks run along the bottom. Drag turns the camera.
// ---------------------------------------------------------------------------------------
precision highp float;

in vec2 vUV;
out vec4 fragColor;

uniform vec2  uRes;
uniform float uTime;
uniform float uLevel;
uniform float uHigh;
uniform vec3  uCamRt, uCamUp, uCamFw;
uniform float uCamDist;
uniform float uShape;       // 0..4, eased between integers by the host on each click
uniform float uEchoPulse;   // 1 on a click, decays to 0

const float FOCAL  = 1.2;
const float RB     = 1.25;                     // bounding sphere of every solid
const float RINGS  = 22.0;
const vec3  INK    = vec3(0.91, 0.925, 1.0);   // #e8ecff
const vec3  ACCENT = vec3(1.0, 0.549, 0.941);  // #ff8cf0
const vec3  GROUND = vec3(0.008, 0.004, 0.031);// #020108

float hash11(float n) { return fract(sin(n * 127.1) * 43758.5453); }

float lines(float v, float width) {
    float d  = abs(fract(v + 0.5) - 0.5);
    float fw = max(fwidth(v), 1e-5);
    return 1.0 - smoothstep(width * fw, (width + 1.0) * fw, d);
}

mat3 tilt(float a)  { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 spinY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }

// the five solids, all about one unit across
float sdOcta(vec3 p)  { p = abs(p); return (p.x + p.y + p.z - 1.05) * 0.57735; }
float sdBox(vec3 p)   { vec3 q = abs(p) - vec3(0.66); return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }
float sdSphere(vec3 p){ return length(p) - 0.92; }
float sdCyl(vec3 p)   { vec2 d = vec2(length(p.xz) - 0.70, abs(p.y) - 0.72); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)); }
float sdTorus(vec3 p) { vec2 q = vec2(length(p.xz) - 0.68, p.y); return length(q) - 0.30; }

float solid(int i, vec3 p) {
    if (i <= 0) return sdOcta(p);
    if (i == 1) return sdBox(p);
    if (i == 2) return sdSphere(p);
    if (i == 3) return sdCyl(p);
    return sdTorus(tilt(1.5708) * p);           // the torus stands up, so its slices cut rings
}

mat3 gObj;     // object orientation
int  gA, gB;   // the two solids being morphed
float gK;      // morph amount

float map(vec3 x) {
    vec3 p = gObj * x;
    return mix(solid(gA, p), solid(gB, p), gK);
}

vec3 normalAt(vec3 x) {
    vec2 e = vec2(0.002, 0.0);
    return normalize(vec3(map(x + e.xyy) - map(x - e.xyy), map(x + e.yxy) - map(x - e.yxy), map(x + e.yyx) - map(x - e.yyx)));
}

// slices of the solid at one surface point: line strength and slice index
vec2 slicesAt(vec3 x) {
    float v = ((gObj * x).y * 0.5 + 0.5) * RINGS;
    return vec2(lines(v, 0.35), floor(v + 0.5));
}

// the whole image at screen point p (frag is the pixel, for the dot grid); alpha is 1 on the solid
vec4 scene(vec2 p, vec2 frag) {
    vec3 ro = -uCamFw * uCamDist;
    vec3 rd = normalize(uCamFw * FOCAL + uCamRt * p.x + uCamUp * p.y);

    vec3 col = GROUND;
    vec2 g = abs(fract(frag / 24.0 + 0.5) - 0.5) * 24.0;          // faint dot grid, every 24 px
    col += INK * 0.035 * (1.0 - smoothstep(0.6, 1.2, length(g)));

    float scan = floor(mod(uTime * 3.0, RINGS + 1.0));
    float cov = 0.0;

    float b = dot(ro, rd), c = dot(ro, ro) - RB * RB, disc = b * b - c;
    if (disc > 0.0) {
        float sq = sqrt(disc);
        float t = max(-b - sq, 0.0), tEnd = -b + sq;
        bool hit = false;
        for (int i = 0; i < 64; i++) {                             // front surface
            float d = map(ro + rd * t);
            if (d < 0.0008) { hit = true; break; }
            t += d;
            if (t > tEnd) break;
        }
        if (hit) {
            cov = 1.0;
            vec3 xf = ro + rd * t;
            vec3 n = normalAt(xf);
            float ndf = clamp(dot(n, -rd), 0.0, 1.0);
            float fade = smoothstep(0.03, 0.22, ndf);

            float tb = t + 0.004;                                   // the far side, through the solid
            for (int i = 0; i < 40; i++) {
                float d = -map(ro + rd * tb);
                if (d < 0.0008) break;
                tb += max(d, 0.002);
                if (tb > tEnd) break;
            }
            col += INK * slicesAt(ro + rd * tb).x * 0.14;

            vec2 front = slicesAt(xf);
            col = mix(col, INK * (0.45 + 0.4 * ndf), front.x * fade);
            float isScan = 1.0 - step(0.5, abs(front.y - scan));
            col = mix(col, ACCENT, front.x * fade * isScan);

            float rim = 1.0 - smoothstep(0.0, 1.5 * fwidth(ndf), ndf);   // outline and edges, one pixel
            float edge = smoothstep(0.35, 1.0, length(fwidth(n)) * 6.0);
            col = mix(col, INK * 0.6, max(rim, edge * 0.8));
        }
    }

    // bottom: a waveform driven by pointer energy, and a ruler of ticks
    float yb = -0.40;
    float amp = 0.003 + 0.02 * uHigh + 0.008 * uLevel;
    float wave = yb + amp * sin(p.x * 46.0 + uTime * 5.0) * sin(p.x * 3.0 - uTime * 0.7);
    float px = 1.0 / uRes.y;
    col = mix(col, INK * 0.75, 1.0 - smoothstep(0.6 * px, 1.6 * px, abs(p.y - wave)));
    float tick = step(abs(fract(p.x * 20.0 + 0.5) - 0.5), 0.7 * px * 20.0)
               * step(yb - 0.035, p.y) * step(p.y, yb - 0.022);
    float major = step(abs(fract(p.x * 4.0 + 0.5) - 0.5), 0.7 * px * 4.0)
               * step(yb - 0.045, p.y) * step(p.y, yb - 0.022);
    col = mix(col, INK * 0.45, max(tick, major));
    return vec4(col, cov);
}

void main() {
    vec2 frag = gl_FragCoord.xy;
    vec2 p = (vUV - 0.5) * uRes / uRes.y;

    float s = clamp(uShape, 0.0, 4.0);
    gA = int(floor(s));
    gB = min(gA + 1, 4);
    float k = s - floor(s);
    gK = k * k * (3.0 - 2.0 * k);
    gObj = spinY(0.12 * uTime) * tilt(0.32);

    float gk = pow(uEchoPulse, 0.6);                                 // glitch amount: strong, then a quick fall
    vec4 clean = scene(p, frag);
    if (gk < 0.02) { fragColor = vec4(clean.rgb, 1.0); return; }

    float tq = floor(uTime * 24.0);                                  // the glitch steps at 24 fps
    float px = 1.0 / uRes.y;

    // bands of rows of uneven height: coarse zones split into thin or thick strips
    float zone = floor(frag.y / 64.0);
    float bandH = mix(3.0, 64.0, pow(hash11(zone * 7.3 + tq), 2.0));
    float band = floor(frag.y / bandH) + zone * 97.0;
    float hb = hash11(band * 1.7 + tq * 3.1);
    float torn = step(1.0 - 0.7 * gk, hb);

    // the whole frame jolts, the torn bands tear sideways
    vec2 q = p;
    q.y += (hash11(tq * 5.3) - 0.5) * 0.04 * gk;
    q.x += (hash11(band * 3.9 + tq) - 0.5) * 0.7 * gk * torn;

    // some bands quantise into blocks
    float blk = mix(6.0, 28.0, hash11(band * 2.3 + tq));
    if (torn > 0.5 && hash11(band * 5.1 + tq) < 0.45) {
        vec2 cell = vec2(blk * px);
        q = (floor(q / cell) + 0.5) * cell;
    }

    // channels split: the red ink comes from a second, offset reading of the image
    vec4 c0 = scene(q, frag);
    vec4 c1 = scene(q + vec2(0.03 * gk * (0.3 + torn), 0.0), frag);
    vec3 col = vec3(c1.r, c0.g, mix(c0.b, c1.b, 0.4));

    // a few bands invert, a few columns drop out, and the rest flickers
    if (torn > 0.5 && hash11(band * 9.7 + tq) < 0.22 * gk) col = INK - col * 0.95;
    float colm = floor(frag.x / mix(2.0, 9.0, hash11(tq * 1.9)));
    col *= 1.0 - step(1.0 - 0.12 * gk, hash11(colm * 4.1 + tq)) * (0.7 + 0.3 * torn);
    col *= 1.0 - 0.25 * gk * step(0.5, hash11(frag.y * 0.5 + tq));

    // the break stays on the solid: where the clean or the torn reading lands on it
    float onSolid = max(clean.a, max(c0.a, c1.a));
    fragColor = vec4(mix(clean.rgb, max(col, 0.0), onSolid), 1.0);
}
