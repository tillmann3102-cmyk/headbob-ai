import type { Aspect, ExportFormat, ExportRes, HeadRegion, Look, PersonMask, Settings } from '../types';
import { audioContext } from './audio';
import { BeatClock } from './beat';
import { HeadbobRenderer } from './renderer';

const MP4_TYPES = [
  'video/mp4;codecs="avc1.640028,mp4a.40.2"',
  'video/mp4;codecs="avc1.4d002a,mp4a.40.2"',
  'video/mp4;codecs="avc1.42E01E,mp4a.40.2"',
  'video/mp4;codecs=avc1',
  'video/mp4',
];
const WEBM_TYPES = ['video/webm;codecs="vp9,opus"', 'video/webm;codecs="vp8,opus"', 'video/webm;codecs=vp9', 'video/webm'];

export interface FormatSupport {
  recorder: boolean;
  mp4: string | null;
  webm: string | null;
}

export function formatSupport(): FormatSupport {
  const MR = typeof window !== 'undefined' ? window.MediaRecorder : undefined;
  const canvasStream = typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;
  if (!MR || !canvasStream) return { recorder: false, mp4: null, webm: null };
  const pick = (list: string[]) => list.find((t) => { try { return MR.isTypeSupported(t); } catch { return false; } }) ?? null;
  return { recorder: true, mp4: pick(MP4_TYPES), webm: pick(WEBM_TYPES) };
}

export function resolveMime(pref: ExportFormat, s: FormatSupport): { mime: string; format: ExportFormat; fallback: boolean } | null {
  const first = pref === 'mp4' ? s.mp4 : s.webm;
  if (first) return { mime: first, format: pref, fallback: false };
  const other = pref === 'mp4' ? s.webm : s.mp4;
  if (other) return { mime: other, format: pref === 'mp4' ? 'webm' : 'mp4', fallback: true };
  return null;
}

export function exportSize(aspect: Aspect, res: ExportRes): { w: number; h: number } {
  const [a, b] = aspect.split(':').map(Number);
  // short side = res, dimensions rounded to even numbers for encoders
  const even = (n: number) => Math.round(n / 2) * 2;
  if (a >= b) return { w: even((res * a) / b), h: res };
  return { w: res, h: even((res * b) / a) };
}

export interface ExportJob {
  image: HTMLCanvasElement;
  mask?: PersonMask;
  head: HeadRegion;
  settings: Settings;
  look: Look;
  bpm: number;
  beats: number[] | null; // in clip time
  duration: number;
  fps: 30 | 60;
  aspect: Aspect;
  res: ExportRes;
  mime: string;
  audio?: { buffer: AudioBuffer; start: number } | null;
  onProgress: (p: number) => void;
  signal: AbortSignal;
}

export interface ExportResult {
  blob: Blob;
  mime: string;
  ext: 'mp4' | 'webm';
  width: number;
  height: number;
  achievedFps: number;
  duration: number;
}

export class ExportAbort extends Error {}

/** Renders the edit in real time into a hidden canvas and records it with MediaRecorder. */
export async function exportVideo(job: ExportJob): Promise<ExportResult> {
  const { w, h } = exportSize(job.aspect, job.res);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  Object.assign(canvas.style, { position: 'fixed', left: '-10000px', top: '0', width: '2px', height: '2px', opacity: '0', pointerEvents: 'none' });
  document.body.appendChild(canvas);

  const renderer = new HeadbobRenderer(canvas);
  renderer.setImage(job.image, job.image.width, job.image.height);
  renderer.setMask(job.mask);
  renderer.setHead(job.head);
  renderer.resize(w, h);
  const clock = new BeatClock(job.bpm, job.beats);
  const motion = { settings: job.settings, look: job.look, clock };
  renderer.render(motion, 0);

  const stream = canvas.captureStream(job.fps);
  let audioSrc: AudioBufferSourceNode | null = null;
  let dest: MediaStreamAudioDestinationNode | null = null;
  const ac = job.audio ? audioContext() : null;
  if (job.audio && ac) {
    if (ac.state === 'suspended') await ac.resume();
    dest = ac.createMediaStreamDestination();
    audioSrc = ac.createBufferSource();
    audioSrc.buffer = job.audio.buffer;
    audioSrc.connect(dest);
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  }

  const bitrate = job.res >= 1080 ? (job.fps === 60 ? 20e6 : 14e6) : job.fps === 60 ? 10e6 : 7e6;
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, { mimeType: job.mime, videoBitsPerSecond: bitrate, audioBitsPerSecond: 192000 });
  } catch {
    recorder = new MediaRecorder(stream, { mimeType: job.mime });
  }
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);

  const cleanup = () => {
    stream.getTracks().forEach((t) => t.stop());
    try { audioSrc?.stop(); } catch { /* not started */ }
    audioSrc?.disconnect();
    dest?.disconnect();
    renderer.dispose();
    canvas.remove();
  };

  return new Promise<ExportResult>((resolve, reject) => {
    let frames = 0;
    let startPerf = 0;
    let startCtx = 0;
    let finished = false;
    let timer: number | undefined;

    const stopped = new Promise<void>((r) => (recorder.onstop = () => r()));
    recorder.onerror = (e) => {
      finish(new Error('Recording failed: ' + ((e as unknown as { error?: Error }).error?.message ?? 'unknown error')));
    };

    const finish = async (err?: Error) => {
      if (finished) return;
      finished = true;
      if (timer) clearTimeout(timer);
      if (recorder.state !== 'inactive') {
        try { recorder.requestData(); } catch { /* ignore */ }
        recorder.stop();
        await stopped;
      }
      const elapsed = (performance.now() - startPerf) / 1000;
      cleanup();
      if (err) return reject(err);
      const mime = recorder.mimeType || job.mime;
      const blob = new Blob(chunks, { type: mime.split(';')[0] });
      if (!blob.size) return reject(new Error('The browser produced an empty video. Try WebM, 720p or 30 FPS.'));
      resolve({ blob, mime, ext: mime.includes('mp4') ? 'mp4' : 'webm', width: w, height: h, achievedFps: Math.round(frames / Math.max(0.001, elapsed)), duration: job.duration });
    };

    job.signal.addEventListener('abort', () => finish(new ExportAbort('Export cancelled')));

    const now = () => (ac && audioSrc ? ac.currentTime - startCtx : (performance.now() - startPerf) / 1000);
    const frameMs = 1000 / job.fps;
    let lastRendered = -1;

    const step = () => {
      if (finished) return;
      const t = now();
      if (t >= job.duration) {
        renderer.render(motion, job.duration);
        job.onProgress(1);
        finish();
        return;
      }
      if (t - lastRendered >= frameMs / 1000 - 0.002 || lastRendered < 0) {
        renderer.render(motion, Math.max(0, t));
        lastRendered = t;
        frames++;
        job.onProgress(t / job.duration);
      }
      // setTimeout keeps rendering even when rAF is throttled; rAF gives smooth pacing when visible
      if (document.visibilityState === 'visible') requestAnimationFrame(step);
      else timer = window.setTimeout(step, frameMs);
    };

    try {
      recorder.start(250);
    } catch (e) {
      cleanup();
      reject(new Error('Recording could not start: ' + (e as Error).message));
      return;
    }
    startPerf = performance.now();
    if (ac && audioSrc && job.audio) {
      startCtx = ac.currentTime + 0.05;
      audioSrc.start(startCtx, Math.max(0, job.audio.start));
      startPerf += 50;
    }
    requestAnimationFrame(step);
  });
}

/** Still-image fallback when video recording isn't supported. */
export async function exportStill(job: Pick<ExportJob, 'image' | 'mask' | 'head' | 'settings' | 'look' | 'bpm' | 'beats' | 'aspect' | 'res'>, t: number): Promise<Blob> {
  const { w, h } = exportSize(job.aspect, job.res);
  const canvas = document.createElement('canvas');
  const renderer = new HeadbobRenderer(canvas, { preserveDrawingBuffer: true });
  renderer.setImage(job.image, job.image.width, job.image.height);
  renderer.setMask(job.mask);
  renderer.setHead(job.head);
  renderer.resize(w, h);
  renderer.render({ settings: job.settings, look: job.look, clock: new BeatClock(job.bpm, job.beats) }, t);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  renderer.dispose();
  if (!blob) throw new Error('Could not create the image.');
  return blob;
}

type HostDownloads = { save: (r: { filename: string; data: Blob }) => Promise<unknown> };
type HostClaude = { use: (name: string) => Promise<unknown> };

/** When embedded as a Claude artifact, downloads must go through the host's `downloads` capability. */
async function hostDownloads(): Promise<HostDownloads | null> {
  const c = (window as unknown as { claude?: HostClaude }).claude;
  if (!c?.use || window.top === window.self) return null;
  try {
    return (await c.use('downloads')) as HostDownloads | null;
  } catch {
    return null;
  }
}

export async function downloadBlob(blob: Blob, fileName: string): Promise<boolean> {
  const host = await hostDownloads();
  if (host) {
    try {
      await host.save({ filename: fileName, data: blob });
      return true;
    } catch (e) {
      console.warn('Host download failed', e);
      return false;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return true;
}

export async function shareBlob(blob: Blob, fileName: string): Promise<'shared' | 'unsupported' | 'cancelled'> {
  const file = new File([blob], fileName, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (!nav.share || !nav.canShare?.({ files: [file] })) return 'unsupported';
  try {
    await nav.share({ files: [file], title: 'My HEADBOB AI edit' });
    return 'shared';
  } catch (e) {
    if ((e as Error).name === 'AbortError') return 'cancelled';
    throw e;
  }
}
