// GLSL ES 1.00 shaders: run in both WebGL1 and WebGL2 contexts (maximum iOS compatibility).

export const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

/**
 * Scene pass. Two rigs:
 *  - Layer mode (person mask available): head, body and background are separate layers, each with
 *    its own inverse transform, composited back-to-front over an inpainted background plate.
 *  - Soft-warp mode (no mask): smooth falloff warp around the head region.
 * Plus motion-blur taps, glitch displacement and colour grading.
 * Alpha carries the composited subject coverage (used for neon contours).
 */
export const SCENE_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uImage;
uniform sampler2D uMask;      // R person, G dilated hole
uniform sampler2D uFill;      // inpainted background plate
uniform sampler2D uBgBlur;    // blurred plate
uniform float uLayerMode;
uniform float uOutAspect;
uniform float uImgAspect;
uniform vec2 uFocus;
uniform float uCover;
uniform vec4 uCam;
uniform vec4 uCamPrev;
uniform vec4 uHead;           // cx, cy, rx, ry (aspect-scaled image space)
uniform vec4 uBob;            // head: offX, offY, rot, scale
uniform vec4 uBobPrev;
uniform float uSquash;
uniform float uSquashPrev;
uniform vec4 uBody;           // body: offX, offY, rot, scale
uniform vec4 uBodyPrev;
uniform vec4 uBg;             // background: zoom, offX, offY
uniform vec4 uBgPrev;
uniform vec4 uLayerP;         // neck factor, edge half-width, overlap factor, bg blur
uniform vec3 uVis;            // bg, body, head visibility
uniform float uLayerMap;
uniform float uBlur;
uniform float uGlitch;
uniform float uTime;
uniform float uSeed;
uniform vec4 uGradeA;
uniform vec4 uGradeB;
uniform vec3 uShadowTint;
uniform vec3 uHighTint;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
vec2 toUv(vec2 q) { return q / vec2(uImgAspect, 1.0); }

vec2 camQ(vec2 p, vec4 cam) {
  vec2 o = (p - 0.5) * vec2(uOutAspect, 1.0);
  o = rot(-cam.w) * (o - cam.yz) / cam.x;
  return uFocus + o / uCover;
}

// inverse rigid transform of a layer around a pivot (weight w: 1 = full layer motion)
vec2 layerInv(vec2 q, vec2 pivot, vec4 m, float squash, float w) {
  vec2 rel = q - pivot - m.xy * w;
  rel /= vec2(1.0 + m.w * w, 1.0 + (m.w - squash) * w);
  return pivot + rot(m.z * w) * rel;
}

float smoothHeadZone(vec2 q) {
  vec2 d = (q - uHead.xy) / (uHead.zw * vec2(1.7, 1.6));
  return 1.0 - smoothstep(0.85, 1.0, length(d));
}

float layerA(float m) { return smoothstep(0.5 - uLayerP.y, 0.5 + uLayerP.y, m); }

// returns rgb + subject coverage
vec4 compose(vec2 p, vec4 cam, vec4 bob, float sq, vec4 body, vec4 bg) {
  vec2 q = camQ(p, cam);
  float cutY = uHead.y + uHead.w * uLayerP.x;
  vec2 neck = vec2(uHead.x, cutY);
  if (uLayerMode < 0.5) {
    // soft warp fallback
    vec2 d = (q - uHead.xy) / uHead.zw;
    float dist = length(vec2(d.x, d.y > 0.0 ? d.y * 1.35 : d.y));
    float w = 1.0 - smoothstep(0.6, 1.75, dist);
    return vec4(texture2D(uImage, toUv(layerInv(q, neck, bob, sq, w))).rgb, 1.0);
  }
  // background
  vec2 fc = uFocus;
  vec2 qg = fc + (q - fc) / bg.x - bg.yz;
  float hole = texture2D(uMask, toUv(qg)).g;
  // show the inpainted plate only where the subject really was (+ a thin dilated rim against ghost outlines)
  vec3 col = mix(texture2D(uImage, toUv(qg)).rgb, texture2D(uFill, toUv(qg)).rgb, smoothstep(0.15, 0.6, hole));
  if (uLayerP.w > 0.001) col = mix(col, texture2D(uBgBlur, toUv(qg)).rgb, uLayerP.w);
  col *= uVis.x;
  vec3 tint = vec3(0.55);
  // body (pivot far below the shoulders so the upper body rocks)
  vec2 bodyPivot = vec2(uHead.x, min(cutY + uHead.w * 4.0, 1.6));
  vec2 qb = layerInv(q, bodyPivot, body, 0.0, 1.0);
  float bodyCut = cutY - uHead.w * uLayerP.z;
  float aboveB = 1.0 - smoothstep(bodyCut - uHead.w * 0.04, bodyCut + uHead.w * 0.04, qb.y);
  float bA = layerA(texture2D(uMask, toUv(qb)).r) * (1.0 - aboveB * smoothHeadZone(qb));
  col = mix(col, texture2D(uImage, toUv(qb)).rgb, bA * uVis.y);
  // head (rides on the body, pivots at the neck line)
  vec2 qh = layerInv(layerInv(q, bodyPivot, body, 0.0, 1.0), neck, bob, sq, 1.0);
  float aboveH = 1.0 - smoothstep(cutY - uHead.w * 0.14, cutY + uHead.w * 0.1, qh.y);
  float hA = layerA(texture2D(uMask, toUv(qh)).r) * aboveH * smoothHeadZone(qh);
  col = mix(col, texture2D(uImage, toUv(qh)).rgb, hA * uVis.z);
  if (uLayerMap > 0.5) {
    vec3 mapC = mix(mix(vec3(0.55, 0.6, 0.7), vec3(0.12, 0.48, 1.0), bA), vec3(0.62, 0.2, 1.0), hA);
    col = mix(col, mapC, 0.45);
  }
  return vec4(col, max(bA * uVis.y, hA * uVis.z));
}

void main() {
  vec2 p = vec2(vUv.x, 1.0 - vUv.y); // y down

  if (uGlitch > 0.001) {
    float t = floor(uTime * 14.0);
    float band = floor(p.y * 28.0);
    float h = hash(vec2(band, t + uSeed));
    if (h < uGlitch * 0.32) p.x += (hash(vec2(t, band + 7.0)) - 0.5) * 0.18 * uGlitch;
    vec2 blk = floor(p * vec2(6.0, 10.0));
    float hb = hash(blk + t * 1.7 + uSeed);
    if (hb < uGlitch * 0.08) p += (vec2(hash(blk + 3.1), hash(blk + 9.2)) - 0.5) * 0.08 * uGlitch;
  }

  vec3 col = vec3(0.0);
  float cover = 0.0;
  const int TAPS = 7;
  float wsum = 0.0;
  for (int i = 0; i < TAPS; i++) {
    float f = float(i) / float(TAPS - 1) * uBlur;
    float wt = 1.0 - f * 0.7;
    vec4 c = compose(p, mix(uCam, uCamPrev, f), mix(uBob, uBobPrev, f), mix(uSquash, uSquashPrev, f), mix(uBody, uBodyPrev, f), mix(uBg, uBgPrev, f));
    col += c.rgb * wt;
    if (i == 0) cover = c.a;
    wsum += wt;
    if (uBlur < 0.01) break;
  }
  col /= wsum;
  if (uLayerMode < 0.5) cover = 0.0;

  // ---- colour grade ----
  float bright = uGradeA.x, contrast = uGradeA.y, sat = uGradeA.z, temp = uGradeA.w;
  float hi = uGradeB.x, sh = uGradeB.y, tint = uGradeB.z, fade = uGradeB.w;
  col.r += temp * 0.09; col.b -= temp * 0.09; col.g += temp * 0.015;
  col += bright * 0.22;
  float L = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float shM = 1.0 - smoothstep(0.0, 0.55, L);
  float hiM = smoothstep(0.45, 1.0, L);
  col += sh * 0.22 * shM + hi * 0.22 * hiM;
  col = (col - 0.5) * (1.0 + contrast * 0.85) + 0.5;
  L = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(L), col, 1.0 + sat);
  col += (uShadowTint - 0.5) * tint * shM * 1.2 + (uHighTint - 0.5) * tint * hiM;
  col = fade * vec3(0.16, 0.14, 0.2) + col * (1.0 - fade);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), cover);
}`;

/** Bright-pass + 2x downsample. RGB = bright parts, A = mask. */
export const BRIGHT_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uThreshold;
void main() {
  vec4 s = texture2D(uTex, vUv + uTexel * vec2(-1.0, -1.0)) + texture2D(uTex, vUv + uTexel * vec2(1.0, -1.0))
         + texture2D(uTex, vUv + uTexel * vec2(-1.0, 1.0)) + texture2D(uTex, vUv + uTexel * vec2(1.0, 1.0));
  s *= 0.25;
  float L = dot(s.rgb, vec3(0.2126, 0.7152, 0.0722));
  float k = smoothstep(uThreshold, uThreshold + 0.25, L);
  gl_FragColor = vec4(s.rgb * k, s.a);
}`;

/** Separable 9-tap gaussian blur (linear sampling). */
export const BLUR_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
void main() {
  vec4 c = texture2D(uTex, vUv) * 0.2270270270;
  c += texture2D(uTex, vUv + uDir * 1.3846153846) * 0.3162162162;
  c += texture2D(uTex, vUv - uDir * 1.3846153846) * 0.3162162162;
  c += texture2D(uTex, vUv + uDir * 3.2307692308) * 0.0702702703;
  c += texture2D(uTex, vUv - uDir * 3.2307692308) * 0.0702702703;
  gl_FragColor = c;
}`;

/** Composite: bloom, neon contours, particles, flash, vignette, grain, letterbox, before/after. */
export const COMPOSITE_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uImage;
uniform vec2 uTexel;
uniform float uOutAspect;
uniform float uImgAspect;
uniform vec2 uFocus;
uniform float uCover;
uniform float uTime;
uniform float uEnv;           // beat envelope 0..1
uniform float uGlow;
uniform vec3 uGlowTint;
uniform float uNeon;
uniform vec3 uNeonA;
uniform vec3 uNeonB;
uniform float uHasMask;
uniform float uParticles;
uniform vec3 uParticleColor;
uniform float uFlash;
uniform vec3 uFlashColor;
uniform float uVignette;
uniform float uGrain;
uniform float uLetterbox;
uniform float uGlitch;
uniform float uSplit;         // before/after divider (0 = off)
uniform float uRgb;
uniform float uChroma;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }

float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

float particles(vec2 uv) {
  float acc = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float scale = 5.0 + fi * 4.0;
    vec2 g = uv * vec2(uOutAspect, 1.0) * scale;
    g.y += uTime * (0.35 + fi * 0.25);
    g.x += sin(uTime * 0.4 + fi * 2.0) * 0.3;
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    vec2 h = hash2(id + fi * 17.0);
    if (h.x > 0.45) {
      vec2 pos = (h - 0.5) * 0.7;
      float d = length(f - pos);
      float tw = 0.5 + 0.5 * sin(uTime * (2.0 + h.y * 4.0) + h.x * 30.0);
      float size = 0.035 + 0.05 * h.y;
      acc += smoothstep(size, 0.0, d) * (0.4 + 0.6 * tw) * (1.0 - fi * 0.2);
      acc += smoothstep(size * 4.0, 0.0, d) * 0.15 * tw;
    }
  }
  return acc;
}

void main() {
  vec2 uv = vUv;
  vec2 p = vec2(uv.x, 1.0 - uv.y);

  vec4 sc = texture2D(uScene, uv);
  vec3 col = sc.rgb;
  if (uRgb + uChroma > 0.0001) {
    vec2 s = vec2(uRgb, -uRgb * 0.25) + (uv - 0.5) * uChroma;
    col.r = texture2D(uScene, uv + s).r;
    col.b = texture2D(uScene, uv - s).b;
  }

  // bloom / glow
  vec4 bl = texture2D(uBloom, uv);
  // screen-blend the bloom so highlights glow without clipping faces to white
  vec3 glowC = clamp(bl.rgb * uGlowTint * uGlow * (1.25 + uEnv * 0.6), 0.0, 1.0);
  col = 1.0 - (1.0 - col) * (1.0 - glowC);
  col += (col * col) * uGlow * 0.06;

  // neon contours: luminance edges + halo around the segmented subject
  if (uNeon > 0.001) {
    float l = lum(texture2D(uScene, uv + vec2(uTexel.x, 0.0)).rgb) - lum(texture2D(uScene, uv - vec2(uTexel.x, 0.0)).rgb);
    float m = lum(texture2D(uScene, uv + vec2(0.0, uTexel.y)).rgb) - lum(texture2D(uScene, uv - vec2(0.0, uTexel.y)).rgb);
    float edge = smoothstep(0.08, 0.35, length(vec2(l, m)));
    vec3 neon = mix(uNeonA, uNeonB, clamp(p.y + 0.3 * sin(uTime * 1.3 + p.x * 3.0), 0.0, 1.0));
    float pulse = 0.65 + 0.6 * uEnv;
    float halo = 0.0;
    if (uHasMask > 0.5) {
      halo = clamp(bl.a * 1.6 - sc.a * 1.4, 0.0, 1.0);
      float rim = clamp(bl.a * 2.2 - 0.4, 0.0, 1.0) * (1.0 - smoothstep(0.55, 0.95, sc.a));
      halo += rim;
      edge *= mix(0.35, 1.0, sc.a);
    }
    col += neon * (edge * 0.9 + halo * 1.1) * uNeon * pulse;
  }

  // particles
  if (uParticles > 0.001) col += uParticleColor * particles(uv) * uParticles * (0.8 + 0.5 * uEnv);

  // digital light flashes for glitch
  if (uGlitch > 0.001) {
    float t = floor(uTime * 20.0);
    float line = step(0.985 - uGlitch * 0.03, hash(vec2(floor(p.y * 90.0), t)));
    col += vec3(0.7, 1.0, 1.0) * line * uGlitch * 0.6;
    col *= 1.0 - 0.08 * uGlitch * step(0.5, fract(p.y * 220.0));
  }

  // flash
  col = mix(col, col + uFlashColor, uFlash * 0.75);

  // vignette
  vec2 vc = (p - 0.5) * vec2(uOutAspect > 1.0 ? 1.0 : uOutAspect * 1.2, 1.0);
  col *= 1.0 - uVignette * 0.85 * smoothstep(0.3, 0.85, length(vc) * 1.25);

  // grain
  if (uGrain > 0.001) {
    float n = hash(floor(p / uTexel) + fract(uTime * 7.13) * 100.0) - 0.5;
    col += n * uGrain * 0.22 * (1.0 - lum(col) * 0.5);
  }

  // letterbox
  if (uLetterbox > 0.001) {
    float bar = uLetterbox * (uOutAspect < 1.0 ? 0.1 : 0.12);
    if (p.y < bar || p.y > 1.0 - bar) col = vec3(0.0);
  }

  // before / after
  if (uSplit > 0.0) {
    if (p.x < uSplit) {
      vec2 o = (p - 0.5) * vec2(uOutAspect, 1.0);
      vec2 q = uFocus + o / uCover;
      col = texture2D(uImage, q / vec2(uImgAspect, 1.0)).rgb;
    }
    float line = 1.0 - smoothstep(0.0, uTexel.x * 2.5, abs(p.x - uSplit));
    col = mix(col, vec3(1.0), line);
  }

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;
