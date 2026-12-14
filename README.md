# HEADBOB AI

Turn a single image into a dynamic, beat-synced headbob edit. **Upload. Generate. Edit. Export.**

React + TypeScript + Vite · Tailwind CSS v4 · Framer Motion · WebGL · Web Audio · MediaRecorder · PWA

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build in dist/
npm run preview    # serve the build (PWA/service worker active)
```

Deploy `dist/` to any static host over HTTPS (needed for PWA, share sheet and MediaRecorder on iOS).

## What is real, what is procedural

| Part | How it works |
| --- | --- |
| Face detection | **Real on-device AI**: MediaPipe BlazeFace (`public/mediapipe/`), runs in WASM in the browser. |
| Subject segmentation | **Real on-device AI**: MediaPipe selfie segmenter → person mask (drives neon contours). |
| Fallback | Skin-tone heuristic (labelled “estimated”) + manual “Adjust head”. |
| Layers | The person mask is split into **head** (cut at an adjustable neck line), **body** and **background**. The background behind the subject is filled with pull-push inpainting (`src/lib/layers.ts`) so moving layers never reveal holes or duplicates. |
| Head animation | **Procedural** layer rig: head nods/tilts/scales over the body, body grooves, background drifts/blurs (`src/lib/motion.ts`, `src/lib/shaders.ts`) — not generative AI, and the UI says so. Without a mask a soft warp is used. |
| Beat detection | Local onset-envelope + autocorrelation tempo + grid snapping (`src/lib/beat.ts`). Without music a steady demo rhythm is used. |
| Export | Real-time render to a hidden canvas → `MediaRecorder` (MP4 where supported, else WebM). PNG still fallback. |

Images never leave the device unless the user selects **Cloud AI** in Settings *and* gives consent.

## Architecture

```
src/
  ai/            exchangeable vision providers (mediapipe, heuristic, remote) + fallback chain
  lib/
    layers.ts    layer separation: hole mask, inpainted background plate, layer thumbnails
    renderer.ts  WebGL renderer: scene (layers, motion blur, grade) → bloom → composite (RGB split, FX)
    shaders.ts   GLSL ES 1.0 (works on WebGL1 + WebGL2)
    motion.ts    beat-driven head nod / sway / camera model
    beat.ts      BeatClock + beat detection
    player.ts    preview clock (AudioContext-locked when music plays)
    exporter.ts  MediaRecorder export, format probing, download/share
    storage.ts   IndexedDB projects (“My Creations”) + prefs
    presets.ts   the six styles
  components/    UI (Home, StylePicker, Studio, PreviewStage, ControlPanel, …)
  state.tsx      app state + autosave
server/ai-proxy.mjs  template for a key-holding AI proxy (returns 501 until you wire a provider)
```

## Optional cloud AI

1. Implement `analyzeWithProvider` in `server/ai-proxy.mjs` with your provider's official SDK; keep the key in `AI_API_KEY` on the server.
2. Set `VITE_AI_ENDPOINT=https://your-proxy.example` (see `.env.example`) and rebuild.
3. Users opt in via Settings → AI processing → Cloud AI + consent toggle.

## Browser notes

- iPhone: Safari 15+ (WebGL, MP4 recording). Element fullscreen isn't available on iPhone, so an immersive full-screen mode is used.
- 60 FPS export depends on the device rendering in real time; the achieved FPS is shown afterwards.
- MediaPipe runtime (~15 MB) loads only when you create an edit, then is cached by the service worker.

Third-party: MediaPipe Tasks Vision & models © Google, Apache-2.0.
