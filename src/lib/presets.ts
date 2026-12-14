import type { Look, Settings, StyleId, StylePreset } from '../types';

const base: Settings = {
  speed: 50, intensity: 50, rotation: 30, smoothness: 50, zoom: 40,
  glow: 20, motionBlur: 30, shake: 20, rgbSplit: 0, flash: 20, particles: 0, grain: 10, chromatic: 10,
  neon: 0, glitch: 0, vignette: 30, letterbox: 0,
  brightness: 0, contrast: 0, saturation: 0, temperature: 0, highlights: 0, shadows: 0,
  neckLine: 50, edgeFit: 60, overlap: 35, bodyMotion: 35, bgMotion: 15, bgBlur: 0,
  beatFlash: true, beatZoom: true, beatShake: true,
};

/** Every effect / style-FX / colour value at neutral: a clean headbob only. */
export const NO_EFFECTS: Partial<Settings> = {
  glow: 0, motionBlur: 0, shake: 0, rgbSplit: 0, flash: 0, particles: 0, grain: 0, chromatic: 0,
  neon: 0, glitch: 0, vignette: 0, letterbox: 0,
  brightness: 0, contrast: 0, saturation: 0, temperature: 0, highlights: 0, shadows: 0,
  beatFlash: false, beatShake: false,
};

const baseLook: Look = {
  shadowTint: [0.5, 0.5, 0.5], highlightTint: [0.5, 0.5, 0.5], tintAmount: 0, fade: 0,
  glowTint: [1, 1, 1], glowThreshold: 0.6,
  neonA: [0.55, 0.2, 1], neonB: [0.15, 0.55, 1],
  flashColor: [1, 1, 1], particleColor: [1, 1, 1],
  camDrift: 0, beatDecay: 7,
};

const s = (o: Partial<Settings>): Settings => ({ ...base, ...o });
const l = (o: Partial<Look>): Look => ({ ...baseLook, ...o });

export const STYLES: StylePreset[] = [
  {
    id: 'normal', name: 'Normal', tagline: 'Pure headbob — no effects, natural colours',
    tags: ['Clean', 'No effects', 'Natural'],
    gradient: 'linear-gradient(135deg,#9ca3af,#4b5563)',
    settings: s({ ...NO_EFFECTS, speed: 50, intensity: 60, rotation: 30, smoothness: 55, zoom: 0, beatZoom: false, bodyMotion: 30, bgMotion: 0 }),
    look: l({}),
  },
  {
    id: 'velocity', name: 'Velocity', tagline: 'Fast snaps, heavy blur, punchy zooms',
    tags: ['Motion blur', 'Zoom punch', 'Shake'],
    gradient: 'linear-gradient(135deg,#7b2ff7,#1f7bff)',
    settings: s({ speed: 72, intensity: 85, rotation: 45, smoothness: 12, zoom: 80, bodyMotion: 55, bgMotion: 45, glow: 18, motionBlur: 80, shake: 60, rgbSplit: 12, flash: 35, grain: 10, chromatic: 22, vignette: 40, contrast: 22, saturation: 12, shadows: -12 }),
    look: l({ beatDecay: 9, glowThreshold: 0.65 }),
  },
  {
    id: 'neon', name: 'Neon', tagline: 'Violet & blue glow, luminous contours',
    tags: ['Glow', 'Neon contours', 'Flashes'],
    gradient: 'linear-gradient(135deg,#b23cff,#00c2ff)',
    settings: s({ speed: 55, intensity: 55, rotation: 35, smoothness: 50, zoom: 42, glow: 78, motionBlur: 25, shake: 25, rgbSplit: 8, flash: 45, particles: 45, grain: 6, chromatic: 25, neon: 85, vignette: 50, brightness: -6, contrast: 18, saturation: 28, temperature: -22, shadows: -18 }),
    look: l({ shadowTint: [0.45, 0.2, 0.85], highlightTint: [0.35, 0.65, 1], tintAmount: 0.42, glowTint: [0.75, 0.45, 1], glowThreshold: 0.5, flashColor: [0.7, 0.35, 1], particleColor: [0.7, 0.55, 1] }),
  },
  {
    id: 'dreamy', name: 'Dreamy', tagline: 'Soft sway, haze and pastel light',
    tags: ['Soft glow', 'Smooth zoom', 'Pastel'],
    gradient: 'linear-gradient(135deg,#f9a8d4,#a78bfa)',
    settings: s({ speed: 32, intensity: 35, rotation: 28, smoothness: 96, zoom: 28, bgBlur: 40, bodyMotion: 25, glow: 70, motionBlur: 35, shake: 0, rgbSplit: 0, flash: 12, particles: 38, grain: 8, chromatic: 6, vignette: 18, brightness: 10, contrast: -18, saturation: -8, temperature: 14, highlights: 12, shadows: 22, beatShake: false }),
    look: l({ shadowTint: [0.6, 0.48, 0.78], highlightTint: [1, 0.75, 0.8], tintAmount: 0.3, fade: 0.1, glowTint: [1, 0.88, 0.95], glowThreshold: 0.52, flashColor: [1, 0.92, 0.97], particleColor: [1, 0.9, 0.97], beatDecay: 4 }),
  },
  {
    id: 'glitch', name: 'Glitch', tagline: 'RGB split, data-mosh bursts, digital flashes',
    tags: ['RGB split', 'Glitch', 'Fast zoom'],
    gradient: 'linear-gradient(135deg,#ff2bd6,#00f0ff)',
    settings: s({ speed: 76, intensity: 65, rotation: 30, smoothness: 8, zoom: 62, glow: 15, motionBlur: 18, shake: 45, rgbSplit: 85, flash: 40, grain: 32, chromatic: 60, neon: 8, glitch: 85, vignette: 30, contrast: 26, saturation: 20, temperature: -10 }),
    look: l({ flashColor: [0.6, 1, 1], neonA: [1, 0.2, 0.85], neonB: [0, 0.95, 1], beatDecay: 11 }),
  },
  {
    id: 'dark', name: 'Dark Edit', tagline: 'Crushed blacks, hard contrast, blue light',
    tags: ['Dark grade', 'Contrast', 'Blue accents'],
    gradient: 'linear-gradient(135deg,#0b1020,#1f5bff)',
    settings: s({ speed: 50, intensity: 72, rotation: 40, smoothness: 38, zoom: 55, bgBlur: 20, bgMotion: 30, glow: 38, motionBlur: 45, shake: 38, rgbSplit: 10, flash: 26, particles: 12, grain: 26, chromatic: 15, neon: 32, vignette: 82, brightness: -24, contrast: 48, saturation: -38, temperature: -30, highlights: -8, shadows: -42 }),
    look: l({ shadowTint: [0.15, 0.25, 0.6], highlightTint: [0.55, 0.7, 1], tintAmount: 0.38, glowTint: [0.35, 0.55, 1], glowThreshold: 0.55, neonA: [0.15, 0.4, 1], neonB: [0.4, 0.75, 1], flashColor: [0.45, 0.65, 1], particleColor: [0.5, 0.7, 1] }),
  },
  {
    id: 'cinematic', name: 'Cinematic', tagline: 'Slow dolly, film grain, teal & orange',
    tags: ['Film grain', 'Letterbox', 'Dolly zoom'],
    gradient: 'linear-gradient(135deg,#f59e0b,#0e7490)',
    settings: s({ speed: 38, intensity: 38, rotation: 20, smoothness: 82, zoom: 34, bgBlur: 35, glow: 40, motionBlur: 35, shake: 8, rgbSplit: 0, flash: 10, grain: 55, chromatic: 10, vignette: 58, letterbox: 100, contrast: 16, saturation: -6, temperature: 10, highlights: -14, shadows: 6, beatShake: false }),
    look: l({ shadowTint: [0.2, 0.55, 0.6], highlightTint: [1, 0.72, 0.45], tintAmount: 0.36, fade: 0.03, glowTint: [1, 0.85, 0.65], glowThreshold: 0.55, flashColor: [1, 0.9, 0.75], camDrift: 1, beatDecay: 5 }),
  },
];

export const STYLE_MAP = Object.fromEntries(STYLES.map((p) => [p.id, p])) as Record<StyleId, StylePreset>;

export const DEFAULT_STYLE: StyleId = 'velocity';

export function isModified(styleId: StyleId, settings: Settings): boolean {
  const p = STYLE_MAP[styleId].settings;
  return (Object.keys(p) as (keyof Settings)[]).some((k) => p[k] !== settings[k]);
}

/** Demo-mode tempo derived from the speed slider. */
export function speedToBpm(speed: number): number {
  return Math.round(70 + (speed / 100) * 100);
}
