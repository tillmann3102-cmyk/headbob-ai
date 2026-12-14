import { AnimatePresence, motion } from 'framer-motion';
import { ImagePlus, Loader2, RefreshCw, Trash2, UploadCloud } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { ACCEPT_ATTR, MAX_UPLOAD_BYTES, formatBytes } from '../lib/image';
import { useStudio } from '../state';

export function UploadZone() {
  const { image, upload, removeImage } = useStudio();
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);

  const handle = async (f?: File | null) => {
    if (!f) return;
    setBusy(true);
    await upload(f);
    setBusy(false);
    if (input.current) input.current.value = '';
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    void handle(e.dataTransfer.files?.[0]);
  };
  const pick = () => input.current?.click();

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={onDrop}
      className={`relative overflow-hidden rounded-[30px] border-2 border-dashed bg-white/80 transition-all duration-300 ${drag ? 'scale-[1.01] border-violet bg-violet-soft/60 shadow-glow' : image ? 'border-transparent shadow-lift' : 'border-[#d9d4ec] shadow-card hover:border-violet/50'}`}
    >
      <input ref={input} type="file" accept={ACCEPT_ATTR} className="sr-only" aria-label="Upload image" onChange={(e) => void handle(e.target.files?.[0])} />
      <AnimatePresence mode="wait" initial={false}>
        {image ? (
          <motion.div key="preview" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center gap-4 p-4 sm:flex-row sm:p-5">
            <div className="relative h-64 w-full overflow-hidden rounded-[22px] bg-[#0d0b1a] sm:h-56 sm:w-44">
              <img src={image.url} alt="Your upload" className="absolute inset-0 size-full object-contain" />
              <div className="pointer-events-none absolute inset-0 rounded-[22px] ring-1 ring-black/5 ring-inset" />
            </div>
            <div className="flex w-full flex-1 flex-col gap-3">
              <div>
                <p className="text-[13px] font-semibold tracking-wide text-violet uppercase">Ready</p>
                <p className="mt-0.5 line-clamp-1 font-display text-[19px] font-bold break-all">{image.name}</p>
                <p className="text-[14px] text-ink-3">
                  {image.width} × {image.height}px · {formatBytes(image.originalSize)} · processed on your device
                </p>
              </div>
              <div className="flex gap-2">
                <button onClick={pick} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl border border-line bg-white text-[14px] font-semibold text-ink-2 shadow-card hover:text-violet">
                  <RefreshCw size={16} /> Replace
                </button>
                <button onClick={removeImage} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl border border-line bg-white text-[14px] font-semibold text-ink-2 shadow-card hover:border-red-200 hover:text-red-600">
                  <Trash2 size={16} /> Remove
                </button>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.button key="empty" type="button" onClick={pick} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex w-full flex-col items-center px-6 py-12 text-center sm:py-16">
            <span className="relative mb-5 inline-flex size-20 items-center justify-center rounded-[26px] bg-brand text-white shadow-glow">
              {busy ? <Loader2 size={34} className="animate-spin" /> : <UploadCloud size={34} />}
              <span className="absolute -right-2 -bottom-2 inline-flex size-9 items-center justify-center rounded-2xl bg-white text-violet shadow-card">
                <ImagePlus size={18} />
              </span>
            </span>
            <span className="font-display text-[22px] font-bold tracking-tight">{busy ? 'Reading your image…' : 'Drop your image here'}</span>
            <span className="mt-1.5 text-[15px] text-ink-2">
              or <span className="font-semibold text-violet underline decoration-violet/30 underline-offset-4">choose from Photos / Files</span>
            </span>
            <span className="mt-4 flex flex-wrap justify-center gap-1.5">
              {['JPG', 'PNG', 'WEBP', `max ${formatBytes(MAX_UPLOAD_BYTES)}`].map((t) => (
                <span key={t} className="rounded-full bg-[#f1eff7] px-2.5 py-1 text-[12px] font-semibold text-ink-3">{t}</span>
              ))}
            </span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
