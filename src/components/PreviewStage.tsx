import { motion } from 'framer-motion';
import { Columns2, Maximize2, Minimize2, Pause, Play, Repeat, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { STYLE_MAP } from '../lib/presets';
import { HeadbobRenderer } from '../lib/renderer';
import { useStudio } from '../state';
import { IconButton } from './ui';

const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}.${Math.floor((t % 1) * 10)}`;

export function PreviewStage() {
  const { image, analysis, settings, styleId, clock, player, exportPrefs, audio, patchAudio, layerDisplay } = useStudio();
  const wrapRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<HeadbobRenderer | null>(null);
  const scrubRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const beatRef = useRef<HTMLSpanElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(player.playing);
  const [loop, setLoop] = useState(player.loop);
  const [compare, setCompare] = useState(false);
  const [split, setSplit] = useState(0.5);
  const [full, setFull] = useState<'none' | 'native' | 'immersive'>('none');
  const dirty = useRef(true);
  const live = useRef({ settings, styleId, clock, split: 0, layerDisplay });
  live.current = { settings, styleId, clock, split: compare ? split : 0, layerDisplay };

  useEffect(() => {
    dirty.current = true;
  }, [settings, styleId, clock, compare, split, layerDisplay]);

  useEffect(() => player.onChange(() => {
    setPlaying(player.playing);
    setLoop(player.loop);
    dirty.current = true;
  }), [player]);

  // renderer lifecycle
  useEffect(() => {
    if (!canvasRef.current) return;
    try {
      rendererRef.current = new HeadbobRenderer(canvasRef.current);
    } catch (e) {
      setError((e as Error).message);
    }
    return () => {
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    const r = rendererRef.current;
    if (!r || !image) return;
    r.setImage(image.canvas, image.width, image.height);
    dirty.current = true;
  }, [image]);

  useEffect(() => {
    const r = rendererRef.current;
    if (!r || !analysis) return;
    r.setMask(analysis.mask);
    r.setHead(analysis.head);
    dirty.current = true;
  }, [analysis]);

  // size canvas to its box (capped for mobile GPUs)
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const ro = new ResizeObserver(() => {
      const r = rendererRef.current;
      if (!r) return;
      const rect = box.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const maxLong = 1440;
      let w = rect.width * dpr, h = rect.height * dpr;
      const k = Math.min(1, maxLong / Math.max(w, h));
      w *= k; h *= k;
      r.resize(w, h);
      dirty.current = true;
    });
    ro.observe(box);
    return () => ro.disconnect();
  }, [full, exportPrefs.aspect]);

  // render loop
  useEffect(() => {
    let raf = 0;
    let lastUi = 0;
    const loopFn = (now: number) => {
      raf = requestAnimationFrame(loopFn);
      const r = rendererRef.current;
      if (!r) return;
      const t = player.tick();
      if (player.playing || dirty.current) {
        const L = live.current;
        const f = r.render({ settings: L.settings, look: STYLE_MAP[L.styleId].look, clock: L.clock }, t, L.split, L.layerDisplay);
        dirty.current = false;
        if (beatRef.current && f) beatRef.current.style.transform = `scale(${0.6 + f.env * 0.9})`;
        if (beatRef.current && f) beatRef.current.style.opacity = String(0.35 + f.env * 0.65);
      }
      if (now - lastUi > 50) {
        lastUi = now;
        if (scrubRef.current && document.activeElement !== scrubRef.current) {
          scrubRef.current.value = String(t);
          scrubRef.current.style.setProperty('--p', `${(t / player.duration) * 100}%`);
        }
        if (timeRef.current) timeRef.current.textContent = `${fmt(t)} / ${fmt(player.duration)}`;
      }
    };
    raf = requestAnimationFrame(loopFn);
    return () => cancelAnimationFrame(raf);
  }, [player]);

  // fullscreen
  const toggleFull = useCallback(async () => {
    const el = wrapRef.current as (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> }) | null;
    if (full !== 'none') {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      setFull('none');
      return;
    }
    try {
      if (el?.requestFullscreen) {
        await el.requestFullscreen();
        setFull('native');
        return;
      }
      if (el?.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
        setFull('native');
        return;
      }
    } catch {
      /* fall through to immersive mode (iPhone Safari has no element fullscreen) */
    }
    setFull('immersive');
  }, [full]);

  useEffect(() => {
    const onFs = () => !document.fullscreenElement && setFull((f) => (f === 'native' ? 'none' : f));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    if (full !== 'immersive') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFull('none');
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [full]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === ' ' && e.target === e.currentTarget) {
      e.preventDefault();
      player.toggle();
    }
  };

  const dragging = useRef(false);
  const updateSplit = (e: RPointerEvent) => {
    const rect = boxRef.current!.getBoundingClientRect();
    setSplit(Math.min(0.98, Math.max(0.02, (e.clientX - rect.left) / rect.width)));
  };

  const [aw, ah] = exportPrefs.aspect.split(':').map(Number);
  const isFull = full !== 'none';

  return (
    <div
      ref={wrapRef}
      tabIndex={0}
      onKeyDown={onKey}
      className={`${isFull ? 'fixed inset-0 z-[55] flex flex-col bg-black p-3 pt-[max(12px,env(safe-area-inset-top))] pb-[max(12px,env(safe-area-inset-bottom))]' : 'relative'} outline-none`}
    >
      <div className={`relative flex items-center justify-center ${isFull ? 'min-h-0 flex-1' : ''}`}>
        <div
          ref={boxRef}
          className={`relative overflow-hidden bg-[#0d0b1a] shadow-[0_30px_60px_-30px_rgb(40_10_120/0.55)] ${isFull ? 'max-h-full max-w-full rounded-2xl' : 'mx-auto w-full rounded-[28px]'}`}
          style={isFull ? { aspectRatio: `${aw}/${ah}`, height: aw < ah ? '100%' : undefined, width: aw >= ah ? '100%' : undefined } : { aspectRatio: `${aw}/${ah}`, maxHeight: aw < ah ? 'var(--stage-h)' : undefined, maxWidth: aw < ah ? 'calc(var(--stage-h) * ' + aw / ah + ')' : undefined }}
          onPointerDown={(e) => {
            if (!compare) return player.toggle();
            dragging.current = true;
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
            updateSplit(e);
          }}
          onPointerMove={(e) => compare && dragging.current && updateSplit(e)}
          onPointerUp={() => (dragging.current = false)}
        >
          <canvas ref={canvasRef} className="absolute inset-0 size-full" style={{ touchAction: compare ? 'none' : 'manipulation' }} aria-label="Live headbob preview" role="img" />
          {error && (
            <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-[14px] text-white/80">
              <p>
                Preview unavailable: {error}
                <br />
                Please use a recent Safari, Chrome, Edge or Firefox.
              </p>
            </div>
          )}
          {compare && (
            <>
              <span className="pointer-events-none absolute top-3 left-3 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-bold tracking-wider text-white backdrop-blur">BEFORE</span>
              <span className="pointer-events-none absolute top-3 right-3 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-bold tracking-wider text-white backdrop-blur">AFTER</span>
              <span className="pointer-events-none absolute top-1/2 inline-flex size-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-violet shadow-lift" style={{ left: `${split * 100}%` }}>
                <Columns2 size={18} />
              </span>
            </>
          )}
          {!playing && !compare && !error && (
            <motion.span initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="pointer-events-none absolute top-1/2 left-1/2 inline-flex size-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-md">
              <Play size={28} className="ml-1 fill-white" />
            </motion.span>
          )}
          <span className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2 py-1 text-[11px] font-bold text-white backdrop-blur">
            <span ref={beatRef} className="inline-block size-2 rounded-full bg-[#a774ff] shadow-[0_0_10px_#a774ff]" />
            {Math.round(clock.bpm)} BPM{clock.isSynced ? ' · synced' : ''}
          </span>
        </div>
      </div>

      {/* transport */}
      <div
        className={`mx-auto mt-3 w-full rounded-[22px] p-1.5 ${isFull ? 'max-w-2xl bg-white/10 text-white' : 'bg-[#0d0b1a] text-white shadow-lift'}`}
        style={isFull ? undefined : { maxWidth: aw < ah ? `max(340px, calc(var(--stage-h) * ${aw / ah}))` : 560 }}
      >
        <div className="flex items-center gap-2 px-2.5 pt-1">
          <input
            ref={scrubRef}
            type="range"
            min={0}
            max={player.duration}
            step={0.01}
            defaultValue={0}
            aria-label="Timeline"
            className="range range-dark h-7 flex-1"
            onChange={(e) => {
              player.seek(Number(e.target.value));
              e.target.style.setProperty('--p', `${(Number(e.target.value) / player.duration) * 100}%`);
            }}
          />
          <span ref={timeRef} className="w-[92px] shrink-0 text-right text-[11px] font-medium text-white/60 tabular-nums">0:00.0</span>
        </div>
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1">
            <IconButton label={playing ? 'Pause' : 'Play'} onClick={() => player.toggle()} className="bg-white text-ink hover:bg-white/90">
              {playing ? <Pause size={20} className="fill-ink" /> : <Play size={20} className="ml-0.5 fill-ink" />}
            </IconButton>
            <IconButton label="Restart" onClick={() => player.restart()} className="text-white/85 hover:bg-white/10">
              <RotateCcw size={19} />
            </IconButton>
          </div>
          <div className="flex items-center gap-1">
            {audio && (
              <IconButton label={audio.muted ? 'Unmute music' : 'Mute music'} onClick={() => patchAudio({ muted: !audio.muted })} className="text-white/85 hover:bg-white/10">
                {audio.muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
              </IconButton>
            )}
            <IconButton label="Loop" active={loop} onClick={() => player.setLoop(!loop)} className={loop ? 'bg-white/15 text-[#c9a8ff]' : 'text-white/60 hover:bg-white/10'}>
              <Repeat size={19} />
            </IconButton>
            <IconButton label="Before / after" active={compare} onClick={() => setCompare((c) => !c)} className={compare ? 'bg-white/15 text-[#c9a8ff]' : 'text-white/85 hover:bg-white/10'}>
              <Columns2 size={19} />
            </IconButton>
            <IconButton label={isFull ? 'Exit fullscreen' : 'Fullscreen'} onClick={() => void toggleFull()} className="text-white/85 hover:bg-white/10">
              {isFull ? <Minimize2 size={19} /> : <Maximize2 size={19} />}
            </IconButton>
          </div>
        </div>
      </div>
    </div>
  );
}
