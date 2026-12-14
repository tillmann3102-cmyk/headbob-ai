import type { HeadRegion, Look, Settings } from '../types';
import type { BeatClock } from './beat';

/**
 * Procedural headbob motion model. Everything here is deterministic maths driven by the
 * beat clock — this is a local animation rig, not a generative AI model.
 */
export interface Frame {
  time: number;
  cam: [number, number, number, number]; // zoom, offX, offY, rot
  bob: [number, number, number, number]; // offX, offY, rot, scale (aspect-scaled image units)
  squash: number;
  body: [number, number, number, number]; // offX, offY, rot, scale (pivot: below the subject)
  bg: [number, number, number, number]; // zoom, offX, offY, unused
  env: number;
  flash: number;
  rgb: number;
  chroma: number;
  glitch: number;
  seed: number;
}

export interface MotionInput {
  settings: Settings;
  look: Look;
  head: HeadRegion; // normalised
  imgAspect: number;
  clock: BeatClock;
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const noise = (t: number, s: number) =>
  Math.sin(t * 13.1 + s) * 0.5 + Math.sin(t * 27.7 + s * 2.3 + 1.3) * 0.3 + Math.sin(t * 51.3 + s * 4.1 + 2.1) * 0.2;

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export function computeFrame(m: MotionInput, t: number): Frame {
  const { settings: st, look } = m;
  const b = m.clock.at(t);
  const I = st.intensity / 100;
  const R = st.rotation / 100;
  const S = st.smoothness / 100;
  const Z = st.zoom / 100;
  const decay = look.beatDecay * (1.25 - S * 0.55);
  const env = Math.exp(-b.since * decay);

  // head nod curve: 1 at the beat, returning between beats
  const smooth = 0.5 + 0.5 * Math.cos(2 * Math.PI * b.frac);
  const sharp = b.frac > 0.88 ? smoothstep(0.88, 1, b.frac) : Math.exp(-b.frac * 6.5);
  const nod = sharp * (1 - S) + smooth * S;
  const sway = Math.sin(Math.PI * b.phase);
  const side = b.index % 2 === 0 ? 1 : -1;

  const rx = m.head.rx * m.imgAspect;
  const ry = m.head.ry;
  const bob: Frame['bob'] = [
    I * rx * 0.12 * sway,
    I * ry * 0.3 * nod,
    R * 0.16 * sway + R * 0.08 * side * sharp * (1 - S),
    I * 0.07 * nod,
  ];
  const squash = I * 0.05 * nod;

  // camera
  const shakeAmt = (st.shake / 100) * (st.beatShake ? 0.25 + 0.75 * env : 0.55);
  const baseZoom = 1.04 + (st.shake / 100) * 0.07 + R * 0.03;
  const zoomEnv = st.beatZoom ? Math.exp(-b.since * decay * 0.8) : 0;
  const drift = look.camDrift;
  const zoom =
    baseZoom +
    Z * 0.26 * zoomEnv +
    Z * 0.04 * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 6)) +
    drift * 0.1 * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 12));
  const cam: Frame['cam'] = [
    zoom,
    noise(t, 1) * 0.035 * shakeAmt + drift * 0.035 * Math.sin((2 * Math.PI * t) / 14),
    noise(t, 7) * 0.035 * shakeAmt,
    noise(t, 3) * 0.04 * shakeAmt,
  ];

  const flashEnv = Math.exp(-b.since * decay * 1.7);
  const flash = st.beatFlash ? (st.flash / 100) * flashEnv * flashEnv : 0;
  const rgb = (st.rgbSplit / 100) * 0.014 * (0.3 + 0.7 * env);
  const chroma = (st.chromatic / 100) * 0.03 * (0.5 + 0.5 * env);
  const burst = hash(b.index) > 0.45 ? env : 0.15 * env;
  const glitch = (st.glitch / 100) * (0.12 + 0.88 * burst);

  // body layer: subtle groove — dips on the beat, sways with the head
  const B = st.bodyMotion / 100;
  const body: Frame['body'] = [B * 0.008 * sway, B * 0.016 * nod, -B * 0.014 * sway, B * 0.01 * nod];
  // background layer: its own slow parallax drift + a soft pulse
  const G = st.bgMotion / 100;
  const bg: Frame['bg'] = [
    1 + G * 0.05 * zoomEnv + G * 0.03 * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 5)),
    G * 0.02 * Math.sin((2 * Math.PI * t) / 7),
    G * 0.01 * Math.sin((2 * Math.PI * t) / 9 + 1),
    0,
  ];

  return { time: t, cam, bob, squash, body, bg, env, flash, rgb, chroma, glitch, seed: (b.index % 97) * 1.37 };
}

/** Time offset of the "previous" pose used for motion blur taps. */
export const blurWindow = (settings: Settings) => (settings.motionBlur / 100) * 0.05;
