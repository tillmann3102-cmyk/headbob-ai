import { motion } from 'framer-motion';
import { ArrowRight, Download, ShieldCheck, SlidersHorizontal, Sparkles, Upload, Wand2, Zap } from 'lucide-react';
import { STYLES } from '../lib/presets';
import { useStudio } from '../state';
import { Button } from './ui';
import { UploadZone } from './UploadZone';

function HeroVisual() {
  return (
    <div className="relative mx-auto aspect-[9/16] w-[270px] rotate-[2deg] rounded-[44px] bg-[#0d0b1a] p-3 shadow-[0_40px_80px_-30px_rgb(60_20_160/0.6)]">
      <div className="relative size-full overflow-hidden rounded-[34px] bg-[radial-gradient(120%_80%_at_50%_10%,#5b21ff_0%,#1f2bff_40%,#0a0820_100%)]">
        <div className="aurora absolute -inset-20 bg-[conic-gradient(from_90deg,#7b2ff7,#00d0ff,#ff3fd8,#7b2ff7)] opacity-30 blur-3xl" />
        {/* subject silhouette bobbing to the beat */}
        <div className="absolute inset-x-0 bottom-0 flex justify-center">
          <svg viewBox="0 0 200 260" className="w-[88%] drop-shadow-[0_0_24px_rgba(160,120,255,0.9)]">
            <defs>
              <linearGradient id="sil" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#f5f0ff" />
                <stop offset="1" stopColor="#b9a6ff" />
              </linearGradient>
            </defs>
            <path d="M20 260c4-52 36-82 80-82s76 30 80 82z" fill="url(#sil)" opacity="0.92" />
            <g className="anim-bob" style={{ transformOrigin: '100px 175px', transformBox: 'view-box' }}>
              <rect x="86" y="140" width="28" height="40" rx="12" fill="url(#sil)" />
              <ellipse cx="100" cy="108" rx="42" ry="50" fill="url(#sil)" />
              <path d="M58 98c0-34 20-52 44-52s42 18 42 48c-10-14-26-20-44-20s-30 8-42 24z" fill="#2a1a6e" opacity="0.85" />
            </g>
          </svg>
        </div>
        <div className="absolute inset-x-4 top-5 flex items-center justify-between text-[11px] font-bold tracking-wider text-white/80">
          <span>VELOCITY</span>
          <span className="rounded-full bg-white/15 px-2 py-0.5">128 BPM</span>
        </div>
        <div className="absolute inset-x-4 bottom-4 flex h-8 items-end gap-[3px]">
          {Array.from({ length: 28 }).map((_, i) => (
            <motion.span
              key={i}
              className="flex-1 rounded-full bg-white/70"
              animate={{ height: ['20%', `${30 + ((i * 37) % 70)}%`, '20%'] }}
              transition={{ duration: 0.47, repeat: Infinity, delay: (i % 4) * 0.06, ease: 'easeInOut' }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

const steps = [
  { icon: Upload, title: 'Upload', text: 'One photo. JPG, PNG or WEBP — straight from your camera roll.' },
  { icon: Wand2, title: 'Generate', text: 'On-device AI finds the face and cuts the head out as its own layer.' },
  { icon: SlidersHorizontal, title: 'Edit', text: 'Head, body & background as separate layers — plus 7 styles and 30+ live controls.' },
  { icon: Download, title: 'Export', text: 'Record MP4 or WebM up to 1080p and share it to your phone.' },
];

export function Home() {
  const { image, create, generating } = useStudio();
  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-x-0 -top-24 h-[640px] overflow-hidden">
        <div className="aurora absolute top-0 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(123_47_247/0.18),transparent)]" />
        <div className="aurora absolute top-24 right-[-10%] h-[420px] w-[520px] rounded-full bg-[radial-gradient(closest-side,rgb(31_123_255/0.16),transparent)]" style={{ animationDelay: '-6s' }} />
      </div>

      <section className="relative mx-auto grid max-w-[1240px] items-center gap-10 px-4 pt-8 pb-12 sm:px-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:pt-16">
        <div>
          <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-4 inline-flex items-center gap-2 rounded-full border border-violet/15 bg-white/80 px-3 py-1.5 text-[13px] font-semibold text-violet shadow-card">
            <Sparkles size={14} /> Image → Headbob edit in seconds
          </motion.p>
          <motion.h1 initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="font-display text-[40px] leading-[1.02] font-bold tracking-[-0.045em] sm:text-[58px] lg:text-[68px]">
            TURN YOUR IMAGE <br className="hidden sm:block" />
            INTO AN <span className="text-gradient">EDIT.</span>
          </motion.h1>
          <motion.p initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="mt-4 max-w-xl text-[17px] text-ink-2 sm:text-[19px]">
            Upload your image. Choose your style. Let AI create the magic.
          </motion.p>

          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="mt-8 max-w-2xl">
            <UploadZone />
            <Button size="xl" className="mt-4 w-full" disabled={!image || generating} onClick={() => void create()} icon={<Zap size={20} className="fill-white" />}>
              CREATE MY HEADBOB
            </Button>
            <p className="mt-3 flex items-center gap-2 text-[13px] text-ink-3">
              <ShieldCheck size={15} className="text-emerald-500" /> Your image is processed locally in your browser and never uploaded.
            </p>
          </motion.div>
        </div>
        <motion.div initial={{ opacity: 0, scale: 0.94, rotate: 4 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ delay: 0.2, type: 'spring', stiffness: 120, damping: 16 }} className="hidden lg:block">
          <HeroVisual />
        </motion.div>
      </section>

      <section className="mx-auto max-w-[1240px] px-4 pb-10 sm:px-6">
        <h2 className="font-display text-[28px] font-bold tracking-tight sm:text-[34px]">UPLOAD. GENERATE. EDIT. EXPORT.</h2>
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <motion.div key={s.title} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.06 }} className="card flex gap-4 p-5 lg:flex-col">
              <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-violet-soft text-violet">
                <s.icon size={22} />
              </span>
              <div>
                <p className="font-display text-[18px] font-bold">
                  <span className="mr-1.5 text-ink-3">{i + 1}</span>
                  {s.title}
                </p>
                <p className="mt-1 text-[15px] text-ink-2">{s.text}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-[1240px] px-4 pb-16 sm:px-6">
        <div className="flex items-end justify-between gap-4">
          <h2 className="font-display text-[28px] font-bold tracking-tight sm:text-[34px]">Seven looks, one tap</h2>
          <span className="hidden text-[14px] text-ink-3 sm:block">Every style is fully editable</span>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
          {STYLES.map((s, i) => (
            <motion.div key={s.id} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.05 }} whileHover={{ y: -4 }} className="relative overflow-hidden rounded-3xl p-4 text-white shadow-lift" style={{ background: s.gradient, minHeight: 150 }}>
              <div className="absolute -right-6 -bottom-8 size-28 rounded-full bg-white/15 blur-xl" />
              <p className="font-display text-[19px] font-bold">{s.name}</p>
              <p className="mt-1 text-[13px] leading-snug text-white/85">{s.tagline}</p>
              <ArrowRight size={18} className="absolute right-4 bottom-4 opacity-80" />
            </motion.div>
          ))}
        </div>
      </section>
    </div>
  );
}
