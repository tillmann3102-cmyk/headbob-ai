import { Move, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { clampHead } from '../ai/head';
import { neckFactor } from '../lib/layers';
import { useStudio } from '../state';
import type { HeadRegion } from '../types';
import { Sheet } from './Sheet';
import { Button, Slider } from './ui';

export function HeadAdjust({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { image, analysis, setHead, settings } = useStudio();
  const original = useRef<HeadRegion | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [h, setH] = useState<HeadRegion | null>(null);

  useEffect(() => {
    if (open && analysis) {
      original.current = analysis.head;
      setH(analysis.head);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!image || !analysis) return null;
  const head = h ?? analysis.head;
  const aspect = image.width / image.height;
  const size = Math.round(head.ry * 100);
  const shape = Math.round(((head.rx * aspect) / head.ry) * 100);

  const update = (n: HeadRegion) => {
    const c = clampHead(n);
    setH(c);
    setHead(c);
  };
  const move = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    update({ ...head, cx: (e.clientX - r.left) / r.width, cy: (e.clientY - r.top) / r.height });
  };

  return (
    <Sheet open={open} onClose={onClose} title="Adjust head area">
      <p className="mb-3 text-[14px] text-ink-2">Drag the circle onto the face. Everything inside moves with the beat; the body stays anchored.</p>
      <div className="flex justify-center rounded-2xl bg-[#0d0b1a] p-2">
        <div ref={box} className="relative touch-none select-none" style={{ aspectRatio: `${aspect}`, height: aspect < 1 ? 'min(52dvh, 460px)' : undefined, width: aspect >= 1 ? '100%' : undefined }}
          onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); move(e); }}
          onPointerMove={(e) => e.buttons && move(e)}>
          <img src={image.url} alt="" className="absolute inset-0 size-full object-fill" draggable={false} />
          {analysis.faces.map((f, i) => (
            <span key={i} className="pointer-events-none absolute rounded-md border border-dashed border-white/50" style={{ left: `${f.x * 100}%`, top: `${f.y * 100}%`, width: `${f.w * 100}%`, height: `${f.h * 100}%` }} />
          ))}
          <span className="pointer-events-none absolute rounded-[50%] border-[3px] border-white shadow-[0_0_0_9999px_rgba(13,11,26,0.45),0_0_24px_rgba(167,116,255,0.9)]"
            style={{ left: `${(head.cx - head.rx) * 100}%`, top: `${(head.cy - head.ry) * 100}%`, width: `${head.rx * 200}%`, height: `${head.ry * 200}%` }} />
          <span className="pointer-events-none absolute inline-flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-violet shadow-lift" style={{ left: `${head.cx * 100}%`, top: `${head.cy * 100}%` }}>
            <Move size={16} />
          </span>
          <span className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#00d0ff] shadow-[0_0_10px_#00d0ff]" style={{ left: `${head.cx * 100}%`, top: `${(head.cy + head.ry * neckFactor(settings.neckLine)) * 100}%` }} title="Neck pivot" />
          {analysis.mask && <span className="pointer-events-none absolute h-0 border-t-2 border-dashed border-[#00d0ff]" style={{ left: `${(head.cx - head.rx * 1.7) * 100}%`, width: `${head.rx * 340}%`, top: `${(head.cy + head.ry * neckFactor(settings.neckLine)) * 100}%` }} />}
        </div>
      </div>
      <div className="mt-4 space-y-1">
        <Slider label="Size" min={5} max={60} value={size} onChange={(v) => update({ ...head, ry: v / 100, rx: ((v / 100) * shape) / 100 / aspect })} format={(v) => `${v}%`} />
        <Slider label="Width" min={50} max={150} value={shape} onChange={(v) => update({ ...head, rx: (head.ry * v) / 100 / aspect })} format={(v) => `${v}%`} />
      </div>
      <div className="mt-4 flex gap-2">
        <Button variant="secondary" className="flex-1" icon={<Undo2 size={16} />} onClick={() => original.current && update(original.current)}>Undo changes</Button>
        <Button className="flex-1" onClick={onClose}>Done</Button>
      </div>
      <p className="mt-3 text-[12px] text-ink-3">The blue line is the neck cut between head and body layers (move it with Layers → Neck line); the head rotates around the blue dot.</p>
    </Sheet>
  );
}
