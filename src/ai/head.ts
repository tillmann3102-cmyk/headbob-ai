import type { HeadRegion, NormBox } from '../types';

/** Turn a face box into the (slightly larger) head region used by the motion rig. */
export function headFromFace(b: NormBox, imgAspect: number): HeadRegion {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h * 0.36;
  // keep the ellipse roughly face-shaped in pixel space
  const rx = b.w * 0.95;
  const ry = Math.max(b.h * 1.05, (b.w * imgAspect) * 1.1);
  return clampHead({ cx, cy, rx, ry });
}

export function clampHead(h: HeadRegion): HeadRegion {
  return {
    cx: Math.min(0.98, Math.max(0.02, h.cx)),
    cy: Math.min(0.98, Math.max(0.02, h.cy)),
    rx: Math.min(0.9, Math.max(0.04, h.rx)),
    ry: Math.min(0.9, Math.max(0.04, h.ry)),
  };
}

export const DEFAULT_HEAD: HeadRegion = { cx: 0.5, cy: 0.36, rx: 0.2, ry: 0.2 };
