# Home page shaders

Every visit to the home page draws one shader at random from `shaders.json`
(never the same one twice in a row for the same visitor). The host is
`assets/datageo/datageo.js`; if a shader fails to load or compile, the page
falls back to DataGEO.

## Adding a shader

1. Write `assets/shaders/<id>.frag` (GLSL ES 3.00, see the contract below).
2. Add an entry to `shaders.json`. Paths in `file` are relative to this folder.

   ```json
   { "id": "my-shader", "title": "My Shader", "hint": "drag to rotate, click",
     "file": "my-shader.frag", "date": "2026-12-24", "draft": true }
   ```

   `"draft": true` keeps it out of the random draw while it is reviewed.
3. Preview it with `index.html?shader=<id>` (works for drafts too).
4. Remove `"draft"` to publish it in the rotation.

## Contract

The host draws one full-screen triangle and gives the fragment shader:

```glsl
#version 300 es
precision highp float;
in vec2 vUV;              // 0..1 across the canvas
out vec4 fragColor;

uniform vec2  uRes;       // canvas size in pixels
uniform float uTime;      // seconds
uniform float uLevel;     // 0..1 overall energy (pointer activity, like an audio level)
uniform float uBass;      // 0..1 slow energy, swells on clicks
uniform float uHigh;      // 0..1 fast energy, follows the pointer speed
uniform float uHue;       // hue offset in radians, steps on each click
uniform vec3  uCamRt, uCamUp, uCamFw;  // trackball camera basis (drag to rotate)
uniform float uCamDist;   // camera distance
uniform float uShape;     // 0..4, moves to the next integer on each click (smooth morph)
uniform float uEchoPulse; // 1 on a click, decays to 0
uniform float uGrain;     // film grain amount
```

Any of these may be left out; unused uniforms cost nothing. Other DataGEO
uniforms (`uSize`, `uShake`, `uEdgeGlow`, `uEcho*`, `uInA`…) are also sent.

Rules: output on the dark ground `#020108`, one form centred on the origin
(radius about 1 world unit, camera at `uCamDist` ≈ 3.6) with dark margins so
the hero text stays readable, the DataGEO palette (plasma `#5b6cff` → `#c24bd6`,
lit `#ff8cf0`), a visible response to drag, pointer energy and clicks, no more than ~64 raymarch
steps (the host adapts the resolution, but phones must hold 30 fps), and
begin the file with the authorship block:

```glsl
// <Title>  ·  VertexZenit:DigitalNode
// (c) <year> José Antonio Vertedor-Romero  ·  https://vertexzenit-digitalnode.github.io
// Developers: José Antonio Vertedor-Romero, with Claude Code (Anthropic) as co-developer
// Licence: MIT (https://github.com/vertexzenit-digitalnode/vertexzenit-shaders)
```
