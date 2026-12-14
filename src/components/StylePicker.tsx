import { motion } from 'framer-motion';
import { ArrowLeft, Check } from 'lucide-react';
import { STYLES } from '../lib/presets';
import { useStudio } from '../state';
import { AiBadge } from './AiBadge';

export function StylePicker() {
  const { thumbs, chooseStyle, go, image } = useStudio();
  return (
    <div className="mx-auto max-w-[1240px] px-4 pt-6 pb-16 sm:px-6">
      <button onClick={() => go('home')} className="mb-4 inline-flex h-10 items-center gap-1.5 rounded-xl pr-3 text-[14px] font-semibold text-ink-3 hover:text-violet">
        <ArrowLeft size={16} /> Back
      </button>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[13px] font-semibold tracking-wide text-violet uppercase">Step 2</p>
          <h1 className="font-display text-[34px] leading-[1.05] font-bold tracking-tight sm:text-[44px]">Choose your style</h1>
          <p className="mt-2 text-[16px] text-ink-2">Previews are rendered from your image. You can switch and fine-tune everything later.</p>
        </div>
        <AiBadge />
      </div>
      <div className="mt-7 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-7">
        {STYLES.map((s, i) => (
          <motion.button
            key={s.id}
            onClick={() => chooseStyle(s.id)}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06, type: 'spring', stiffness: 220, damping: 22 }}
            whileHover={{ y: -6 }}
            whileTap={{ scale: 0.97 }}
            className="group relative overflow-hidden rounded-[26px] bg-[#0d0b1a] text-left shadow-lift"
          >
            <div className="relative aspect-[9/16] overflow-hidden">
              {thumbs[s.id] ? (
                <img src={thumbs[s.id]} alt={`${s.name} preview`} className="size-full object-cover transition-transform duration-500 group-hover:scale-105" />
              ) : (
                image && <img src={image.url} alt="" className="size-full object-cover" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/0 to-black/10" />
              <span className="absolute top-3 left-3 h-1.5 w-10 rounded-full" style={{ background: s.gradient }} />
            </div>
            <div className="absolute inset-x-0 bottom-0 p-3.5 text-white">
              <p className="font-display text-[19px] font-bold">{s.name}</p>
              <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-white/80">{s.tagline}</p>
              <span className="mt-2.5 inline-flex h-9 items-center gap-1.5 rounded-xl bg-white px-3 text-[13px] font-bold text-ink opacity-95 transition group-hover:bg-violet group-hover:text-white">
                <Check size={14} /> Use style
              </span>
            </div>
          </motion.button>
        ))}
      </div>
    </div>
  );
}
