import { AnimatePresence, motion } from 'framer-motion';
import { Check, CircleDashed, Loader2, Minus, TriangleAlert } from 'lucide-react';
import { useStudio } from '../state';
import { LogoMark } from './Logo';

export function Generating() {
  const { generating, steps, image } = useStudio();
  const done = steps.filter((s) => s.status !== 'pending' && s.status !== 'active').length;
  return (
    <AnimatePresence>
      {generating && (
        <motion.div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0d0b1a]/60 p-4 backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div initial={{ scale: 0.94, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96, opacity: 0 }} className="w-full max-w-md overflow-hidden rounded-[30px] bg-white shadow-lift" role="status" aria-live="polite">
            <div className="relative h-44 overflow-hidden bg-[#0d0b1a]">
              {image && <img src={image.url} alt="" className="anim-bob absolute inset-0 size-full object-cover opacity-70" style={{ animationDuration: '0.9s' }} />}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0d0b1a] via-[#0d0b1a]/30 to-transparent" />
              <div className="shimmer absolute inset-0" />
              <div className="absolute bottom-4 left-5 flex items-center gap-3 text-white">
                <LogoMark size={40} />
                <div>
                  <p className="font-display text-[20px] font-bold">Creating your headbob</p>
                  <p className="text-[13px] text-white/70">Everything runs on this device</p>
                </div>
              </div>
            </div>
            <div className="h-1.5 bg-[#efedf6]">
              <motion.div className="h-full bg-brand" animate={{ width: `${(done / steps.length) * 100}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
            </div>
            <ul className="space-y-1 p-5">
              {steps.map((s) => (
                <li key={s.id} className="flex items-start gap-3 rounded-2xl px-2 py-2">
                  <span className={`mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full ${s.status === 'done' ? 'bg-emerald-500 text-white' : s.status === 'active' ? 'bg-violet-soft text-violet' : s.status === 'failed' ? 'bg-amber-100 text-amber-600' : 'bg-[#f1eff7] text-ink-3'}`}>
                    {s.status === 'done' ? <Check size={14} strokeWidth={3} /> : s.status === 'active' ? <Loader2 size={14} className="animate-spin" /> : s.status === 'failed' ? <TriangleAlert size={13} /> : s.status === 'skipped' ? <Minus size={14} /> : <CircleDashed size={14} />}
                  </span>
                  <div>
                    <p className={`text-[15px] font-semibold ${s.status === 'pending' ? 'text-ink-3' : 'text-ink'}`}>{s.label}</p>
                    {s.detail && <p className="text-[13px] text-ink-3">{s.detail}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
