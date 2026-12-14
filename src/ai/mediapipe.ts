import type { Analysis, NormBox, PersonMask } from '../types';
import { headFromFace } from './head';
import type { StepReporter, VisionProvider } from './types';

/**
 * Real on-device AI via Google MediaPipe Tasks (Apache-2.0):
 *  - BlazeFace short-range face detector
 *  - Selfie segmenter (person mask)
 * The WASM runtime and both models are served from this app (/mediapipe). Images never leave the device.
 */
type Vision = typeof import('@mediapipe/tasks-vision');
type Runtime = {
  vision: Vision;
  fileset: Awaited<ReturnType<Vision['FilesetResolver']['forVisionTasks']>>;
};

let runtime: Promise<Runtime> | null = null;
const assetBase = () => new URL('mediapipe/', document.baseURI).href;

function loadRuntime(): Promise<Runtime> {
  if (!runtime) {
    runtime = (async () => {
      const vision = await import('@mediapipe/tasks-vision');
      const fileset = await vision.FilesetResolver.forVisionTasks(assetBase().replace(/\/$/, ''));
      return { vision, fileset };
    })();
    runtime.catch(() => (runtime = null));
  }
  return runtime;
}

export class MediaPipeProvider implements VisionProvider {
  readonly id = 'mediapipe' as const;
  readonly label = 'On-device AI (MediaPipe)';

  async analyze(image: HTMLCanvasElement, report: StepReporter): Promise<Analysis> {
    report('model', 'active', 'Loading on-device face model (first time ~15 MB, then cached)…');
    const { vision, fileset } = await loadRuntime();
    const base = assetBase();
    const detector = await vision.FaceDetector.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: base + 'blaze_face_short_range.tflite', delegate: 'CPU' },
      runningMode: 'IMAGE',
      minDetectionConfidence: 0.45,
    });
    report('model', 'done', 'MediaPipe BlazeFace ready');

    report('face', 'active', 'Detecting face…');
    const W = image.width, H = image.height;
    const res = detector.detect(image);
    detector.close();
    const faces = (res.detections ?? [])
      .filter((d) => d.boundingBox)
      .map((d) => {
        const b = d.boundingBox!;
        return {
          box: { x: b.originX / W, y: b.originY / H, w: b.width / W, h: b.height / H } as NormBox,
          score: d.categories?.[0]?.score ?? 0,
        };
      })
      .sort((a, b) => b.box.w * b.box.h * (0.5 + b.score) - a.box.w * a.box.h * (0.5 + a.score));

    let mask: PersonMask | undefined;
    report('segment', 'active', 'Segmenting subject…');
    try {
      const seg = await vision.ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: base + 'selfie_segmenter.tflite', delegate: 'CPU' },
        runningMode: 'IMAGE',
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      });
      const out = seg.segment(image);
      const m = out.confidenceMasks?.[0];
      if (m) {
        const f = m.getAsFloat32Array();
        const data = new Uint8Array(f.length);
        let cover = 0;
        for (let i = 0; i < f.length; i++) {
          data[i] = Math.round(Math.min(1, Math.max(0, f[i])) * 255);
          if (f[i] > 0.5) cover++;
        }
        if (cover / f.length > 0.01) mask = { width: m.width, height: m.height, data };
      }
      out.close();
      seg.close();
      report('segment', mask ? 'done' : 'skipped', mask ? 'Person mask created' : 'No person found to segment');
    } catch (e) {
      console.warn('Segmentation failed', e);
      report('segment', 'failed', 'Segmentation unavailable on this device');
    }

    const aspect = W / H;
    if (faces.length) {
      const top = faces[0];
      report('face', 'done', `Face detected · ${Math.round(top.score * 100)}% confidence${faces.length > 1 ? ` · ${faces.length} faces, using the main one` : ''}`);
      return {
        source: 'mediapipe', faceFound: true, faceScore: top.score, faces: faces.map((f) => f.box),
        head: headFromFace(top.box, aspect), mask, maskSource: mask ? 'mediapipe' : undefined,
        notes: ['Face detected with MediaPipe BlazeFace on this device.'],
      };
    }
    return { source: 'mediapipe', faceFound: false, faces: [], head: { cx: 0.5, cy: 0.36, rx: 0.2, ry: 0.2 }, mask, maskSource: mask ? 'mediapipe' : undefined, notes: [] };
  }
}
