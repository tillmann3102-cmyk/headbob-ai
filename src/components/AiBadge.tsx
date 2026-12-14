import { Cpu, Info, ScanFace, Sparkles, UserRound } from 'lucide-react';
import { useState } from 'react';
import { useStudio } from '../state';
import { Sheet } from './Sheet';

export function AiBadge() {
  const { analysis } = useStudio();
  const [open, setOpen] = useState(false);
  if (!analysis) return null;
  const ai = analysis.source === 'mediapipe' || analysis.source === 'remote';
  const label = analysis.faceFound
    ? `Face AI-detected${analysis.faceScore ? ` · ${Math.round(analysis.faceScore * 100)}%` : ''}`
    : analysis.source === 'manual' ? 'Head area set manually' : 'Head area estimated';
  return (
    <>
      <button onClick={() => setOpen(true)} className={`inline-flex h-9 items-center gap-2 rounded-full border px-3 text-[13px] font-semibold shadow-card transition-colors ${analysis.faceFound ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-700'}`}>
        <ScanFace size={15} /> {label} <Info size={13} className="opacity-60" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="How your edit was made">
        <ul className="space-y-3 text-[15px]">
          <li className="flex gap-3 rounded-2xl bg-[#f6f5fb] p-3.5">
            <ScanFace className="mt-0.5 shrink-0 text-violet" size={20} />
            <div>
              <p className="font-semibold">Face detection</p>
              <p className="text-ink-2">
                {analysis.faceFound
                  ? analysis.source === 'remote'
                    ? 'Detected by your configured AI server.'
                    : 'Detected on this device with the MediaPipe BlazeFace model (real neural network, runs locally).'
                  : analysis.source === 'manual'
                    ? 'You placed the head area manually.'
                    : 'No AI face detection result — the head area is an estimate. Use “Adjust head” for the best result.'}
              </p>
            </div>
          </li>
          <li className="flex gap-3 rounded-2xl bg-[#f6f5fb] p-3.5">
            <UserRound className="mt-0.5 shrink-0 text-violet" size={20} />
            <div>
              <p className="font-semibold">Subject segmentation</p>
              <p className="text-ink-2">{analysis.mask ? 'A person mask from the MediaPipe selfie segmenter splits the image into head, body and background layers.' : 'Not available for this image — layers can’t be separated, so a soft warp is used instead.'}</p>
            </div>
          </li>
          <li className="flex gap-3 rounded-2xl bg-[#f6f5fb] p-3.5">
            <Cpu className="mt-0.5 shrink-0 text-violet" size={20} />
            <div>
              <p className="font-semibold">Head animation</p>
              <p className="text-ink-2">{analysis.mask ? 'The head layer nods, tilts and scales on its own over the body; the gap behind it is filled with a locally inpainted background plate.' : 'A smooth warp around the head area.'} Procedural and beat-driven on your GPU (WebGL) — not a generative AI face animation.</p>
            </div>
          </li>
          {analysis.notes.length > 0 && (
            <li className="flex gap-3 rounded-2xl border border-line p-3.5">
              <Sparkles className="mt-0.5 shrink-0 text-ink-3" size={20} />
              <ul className="space-y-1 text-[14px] text-ink-2">{analysis.notes.map((n) => <li key={n}>{n}</li>)}</ul>
            </li>
          )}
        </ul>
        {!ai && <p className="mt-4 text-[13px] text-ink-3">Tip: switch “AI processing” to On-device AI in Settings to use real face detection.</p>}
      </Sheet>
    </>
  );
}
