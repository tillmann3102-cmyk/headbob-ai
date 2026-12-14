import type { Analysis, NormBox } from '../types';
import { DEFAULT_HEAD, clampHead, headFromFace } from './head';
import type { StepReporter, VisionProvider } from './types';

/**
 * Non-AI fallback: finds the largest skin-tone region (YCbCr thresholds) in the upper part of the
 * image and treats it as the face. Fast, fully local, but only an estimate.
 */
export class HeuristicProvider implements VisionProvider {
  readonly id = 'heuristic' as const;
  readonly label = 'Basic local estimate (no AI)';

  async analyze(image: HTMLCanvasElement, report: StepReporter): Promise<Analysis> {
    report('model', 'skipped', 'No model needed');
    report('face', 'active', 'Estimating face area from skin tones…');
    const W = 128;
    const H = Math.max(1, Math.round((image.height / image.width) * W));
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(image, 0, 0, W, H);
    const px = ctx.getImageData(0, 0, W, H).data;
    const skin = new Uint8Array(W * H);
    const yLimit = Math.round(H * 0.8);
    for (let y = 0; y < yLimit; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const r = px[i], g = px[i + 1], b = px[i + 2];
        const Y = 0.299 * r + 0.587 * g + 0.114 * b;
        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
        if (Y > 60 && cr > 135 && cr < 180 && cb > 80 && cb < 130) skin[y * W + x] = 1;
      }
    }
    // largest 4-connected blob
    const seen = new Uint8Array(W * H);
    let best: { n: number; x0: number; y0: number; x1: number; y1: number } | null = null;
    const stack: number[] = [];
    for (let i = 0; i < W * H; i++) {
      if (!skin[i] || seen[i]) continue;
      let n = 0, x0 = W, y0 = H, x1 = 0, y1 = 0;
      stack.push(i);
      seen[i] = 1;
      while (stack.length) {
        const j = stack.pop()!;
        const x = j % W, y = (j / W) | 0;
        n++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        const nb = [j - 1, j + 1, j - W, j + W];
        for (const k of nb) {
          if (k < 0 || k >= W * H || seen[k] || !skin[k]) continue;
          if ((k === j - 1 && x === 0) || (k === j + 1 && x === W - 1)) continue;
          seen[k] = 1;
          stack.push(k);
        }
      }
      // favour blobs higher in the frame (faces are rarely at the bottom)
      const score = n * (1.2 - y0 / H);
      if (!best || score > best.n * (1.2 - best.y0 / H)) best = { n, x0, y0, x1, y1 };
    }
    const aspect = image.width / image.height;
    if (best && best.n > W * H * 0.012) {
      // limit tall blobs (face + neck + chest) to a face-like box
      const bw = (best.x1 - best.x0 + 1) / W;
      let bh = (best.y1 - best.y0 + 1) / H;
      bh = Math.min(bh, (bw * aspect) * 1.35);
      const box: NormBox = { x: best.x0 / W, y: best.y0 / H, w: bw, h: bh };
      report('face', 'done', 'Estimated face area (skin-tone heuristic, not AI)');
      report('segment', 'skipped', 'Segmentation needs the on-device AI mode');
      return { source: 'heuristic', faceFound: false, faces: [box], head: headFromFace(box, aspect), notes: ['Face area estimated with a local skin-tone heuristic. You can fine-tune it with “Adjust head”.'] };
    }
    report('face', 'done', 'No clear face — using a centred focus area');
    report('segment', 'skipped', 'Segmentation needs the on-device AI mode');
    return { source: 'heuristic', faceFound: false, faces: [], head: clampHead(DEFAULT_HEAD), notes: ['No face could be estimated. A centred focus area is used — adjust it with “Adjust head”.'] };
  }
}
