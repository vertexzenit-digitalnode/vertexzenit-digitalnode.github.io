#version 300 es
// ---------------------------------------------------------------------------------------
// Gyroid  ·  VertexZenit:DigitalNode
// (c) 2026 José Antonio Vertedor-Romero  ·  https://vertexzenit-digitalnode.github.io
// Developers: José Antonio Vertedor-Romero, with Claude Code (Anthropic) as co-developer
// Licence: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)
//
// A minimal surface held inside a sphere: a gyroid lattice that morphs towards a
// Schwarz P surface and back on each click, lit from inside with the DataGEO plasma.
// Drag turns the camera; pointer energy thickens the walls and speeds the drift.
// ---------------------------------------------------------------------------------------
precision highp float;

in vec2 vUV;
out vec4 fragColor;

uniform vec2  uRes;
uniform float uTime;
uniform float uLevel;
uniform float uHigh;
uniform float uHue;
uniform vec3  uCamRt, uCamUp, uCamFw;
uniform float uCamDist;
uniform float uShape;
uniform float uEchoPulse;
uniform float uGrain;

const float FOCAL = 1.2;
const float R     = 1.05;     // radius of the bounding sphere

float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }

vec3 hueShift(vec3 c, float a) {
    float Y = dot(c, vec3(0.299, 0.587, 0.114));
    float I = dot(c, vec3(0.596, -0.274, -0.322));
    float Q = dot(c, vec3(0.211, -0.523, 0.312));
    float ca = cos(a), sa = sin(a);
    vec2 iq = vec2(I * ca - Q * sa, I * sa + Q * ca);
    return vec3(Y + 0.956 * iq.x + 0.621 * iq.y, Y - 0.272 * iq.x - 0.647 * iq.y, Y - 1.106 * iq.x + 1.703 * iq.y);
}

vec2 sphIntersect(vec3 ro, vec3 rd, float r) {
    float b = dot(ro, rd), c = dot(ro, ro) - r * r, h = b * b - c;
    if (h < 0.0) return vec2(-1.0);
    h = sqrt(h);
    return vec2(-b - h, -b + h);
}

float gMorph, gScale, gThick, gDrift;

float field(vec3 p) {
    vec3 q = p * gScale + vec3(0.0, 0.0, gDrift);
    float gy = dot(sin(q), cos(q.yzx));             // gyroid
    float sp = cos(q.x) + cos(q.y) + cos(q.z);      // Schwarz P
    return mix(gy, sp, gMorph);
}

float map(vec3 p) {
    float lattice = (abs(field(p)) - gThick) / (gScale * 1.6);
    return max(lattice, length(p) - R);
}

vec3 normalAt(vec3 p) {
    vec2 e = vec2(0.0025, 0.0);
    return normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx)));
}

void main() {
    vec2 p = (vUV - 0.5) * uRes / uRes.y;

    float k = fract(uShape);
    float phase = mod(floor(uShape), 2.0);
    float m = k * k * (3.0 - 2.0 * k);
    gMorph = phase < 0.5 ? m : 1.0 - m;
    gScale = 7.0 + 1.5 * uEchoPulse;
    gThick = 0.10 + 0.20 * uLevel;
    gDrift = uTime * (0.12 + 0.5 * uHigh);

    vec3 ro = -uCamFw * uCamDist;
    vec3 rd = normalize(uCamFw * FOCAL + uCamRt * p.x + uCamUp * p.y);

    vec3 col = vec3(0.008, 0.004, 0.031);             // DataGEO ground #020108
    float dmin = length(ro - rd * dot(ro, rd));
    col += vec3(0.36, 0.10, 0.55) * exp(-max(dmin - R, 0.0) * 9.0) * 0.12;

    vec2 tb = sphIntersect(ro, rd, R);
    if (tb.y > 0.0) {
        float t = max(tb.x, 0.0);
        float jit = hash13(vec3(gl_FragCoord.xy, floor(uTime * 24.0)));
        t += jit * 0.01;
        float glow = 0.0;
        bool hit = false;
        for (int i = 0; i < 56; i++) {
            vec3 x = ro + rd * t;
            float d = map(x);
            glow += exp(-max(d, 0.0) * 40.0) * 0.018;
            if (d < 0.0012) { hit = true; break; }
            t += max(d * 0.8, 0.004);
            if (t > tb.y) break;
        }

        vec3 plasmaA = vec3(0.357, 0.424, 1.0);       // #5b6cff
        vec3 plasmaB = vec3(0.761, 0.294, 0.839);     // #c24bd6
        vec3 lit     = vec3(1.0, 0.549, 0.941);       // #ff8cf0

        if (hit) {
            vec3 x = ro + rd * t;
            vec3 n = normalAt(x);
            float depth = clamp(length(x) / R, 0.0, 1.0);
            vec3 base = mix(plasmaA, plasmaB, 0.5 + 0.5 * sin(field(x * 0.5) * 1.5 + uTime * 0.2));
            float diff = 0.35 + 0.65 * clamp(dot(n, normalize(vec3(-0.6, 0.75, 0.35))), 0.0, 1.0);
            float rim  = pow(1.0 - clamp(dot(n, -rd), 0.0, 1.0), 3.0);
            float core = exp(-depth * depth * 3.0);   // brighter towards the centre: lit from inside
            col += base * diff * (0.25 + 0.9 * core) * 0.55;
            col += lit * rim * (0.35 + 0.6 * uEchoPulse);
            col *= mix(1.0, 0.45, smoothstep(0.75, 1.0, depth));
        }
        col += mix(plasmaA, plasmaB, 0.6) * glow * 0.55;
    }

    col = 1.0 - exp(-col * 1.3);
    col = hueShift(col, uHue);
    col += (hash13(vec3(gl_FragCoord.xy, floor(uTime * 24.0) + 7.0)) - 0.5) * uGrain;
    fragColor = vec4(max(col, 0.0), 1.0);
}
