export type StyleId = 'normal' | 'velocity' | 'neon' | 'dreamy' | 'glitch' | 'dark' | 'cinematic';

/** All slider values. Effects are 0..100, colour values are bipolar -100..100. */
export interface Settings {
  // Headbob
  speed: number;
  intensity: number;
  rotation: number;
  smoothness: number;
  zoom: number;
  // Effects
  glow: number;
  motionBlur: number;
  shake: number;
  rgbSplit: number;
  flash: number;
  particles: number;
  grain: number;
  chromatic: number;
  neon: number;
  glitch: number;
  vignette: number;
  letterbox: number;
  // Colour (-100..100)
  brightness: number;
  contrast: number;
  saturation: number;
  temperature: number;
  highlights: number;
  shadows: number;
  // Layers (head / body / background)
  neckLine: number; // where the head layer is cut from the body
  edgeFit: number; // 0 soft .. 100 crisp layer edges
  overlap: number; // how far the body reaches under the head layer
  bodyMotion: number;
  bgMotion: number;
  bgBlur: number;
  // Beat reactions
  beatFlash: boolean;
  beatZoom: boolean;
  beatShake: boolean;
}

export type RGB = [number, number, number];

/** Non-slider look parameters that make each style distinct. */
export interface Look {
  shadowTint: RGB;
  highlightTint: RGB;
  tintAmount: number;
  fade: number;
  glowTint: RGB;
  glowThreshold: number;
  neonA: RGB;
  neonB: RGB;
  flashColor: RGB;
  particleColor: RGB;
  camDrift: number; // slow cinematic dolly/pan
  beatDecay: number; // how fast beat envelopes decay
}

export interface StylePreset {
  id: StyleId;
  name: string;
  tagline: string;
  tags: string[];
  gradient: string; // css gradient for UI chips
  settings: Settings;
  look: Look;
}

export interface NormBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Head region in normalised image coordinates (0..1, y down). */
export interface HeadRegion {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export type AnalysisSource = 'mediapipe' | 'remote' | 'heuristic' | 'manual';

export interface PersonMask {
  width: number;
  height: number;
  data: Uint8Array; // 0..255 person confidence
}

export interface Analysis {
  source: AnalysisSource;
  faceFound: boolean;
  faceScore?: number;
  faces: NormBox[];
  head: HeadRegion;
  mask?: PersonMask;
  maskSource?: 'mediapipe' | 'remote';
  notes: string[];
}

export type Aspect = '9:16' | '4:5' | '1:1' | '16:9';
export type ExportFormat = 'mp4' | 'webm';
export type ExportRes = 720 | 1080;
export type ExportFps = 30 | 60;

export interface ExportPrefs {
  format: ExportFormat;
  res: ExportRes;
  fps: ExportFps;
  duration: number; // seconds
  aspect: Aspect;
}

export interface AudioTrack {
  name: string;
  blob: Blob;
  buffer: AudioBuffer;
  duration: number;
  start: number; // seconds into the track where the edit begins
  beats: number[]; // absolute beat times (s) in the track
  bpm: number;
  sync: boolean;
  muted: boolean;
}

export interface StoredExport {
  blob: Blob;
  mime: string;
  fileName: string;
  createdAt: number;
}

export interface Project {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  styleId: StyleId;
  settings: Settings;
  exportPrefs: ExportPrefs;
  image: Blob;
  imageName: string;
  analysis: Omit<Analysis, 'mask'> & { mask?: PersonMask };
  thumb?: string; // jpeg data url
  audio?: { name: string; blob: Blob; start: number; beats: number[]; bpm: number; sync: boolean; muted: boolean };
  export?: StoredExport;
}

/** Preview-only layer display options (not saved, not exported). */
export interface LayerDisplay {
  head: boolean;
  body: boolean;
  bg: boolean;
  map: boolean;
}

export type AiMode = 'on-device' | 'basic' | 'remote';

export interface AppPrefs {
  aiMode: AiMode;
  remoteConsent: boolean;
  defaultFormat: ExportFormat;
  defaultRes: ExportRes;
  defaultFps: ExportFps;
  defaultAspect: Aspect;
  autoplay: boolean;
}
