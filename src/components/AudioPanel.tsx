import { Loader2, Music2, Trash2, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { AUDIO_ACCEPT, unlockAudio } from '../lib/audio';
import { speedToBpm } from '../lib/presets';
import { useStudio } from '../state';
import { SectionTitle, Slider, Toggle } from './ui';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Waveform + beat markers. Tap/drag to move the edit's start point. */
function BeatMap() {
  const { audio, exportPrefs, patchAudio, clock, player, settings } = useStudio();
  const ref = useRef<HTMLCanvasElement>(null);
  const peaks = useMemo(() => {
    if (!audio) return null;
    const ch = audio.buffer.getChannelData(0);
    const n = 600;
    const step = Math.floor(ch.length / n);
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let m = 0;
      for (let j = i * step; j < (i + 1) * step; j += 16) m = Math.max(m, Math.abs(ch[j]));
      out[i] = m;
    }
    return out;
  }, [audio]);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = c.clientWidth, h = c.clientHeight;
      c.width = w * dpr;
      c.height = h * dpr;
      const g = c.getContext('2d')!;
      g.scale(dpr, dpr);
      g.clearRect(0, 0, w, h);
      if (audio && peaks) {
        const total = audio.duration;
        const x0 = (audio.start / total) * w;
        const x1 = (Math.min(total, audio.start + exportPrefs.duration) / total) * w;
        g.fillStyle = 'rgba(123,47,247,0.10)';
        g.fillRect(x0, 0, x1 - x0, h);
        for (let i = 0; i < peaks.length; i++) {
          const x = (i / peaks.length) * w;
          const ph = Math.max(1, peaks[i] * h * 0.85);
          const inside = x >= x0 && x <= x1;
          g.fillStyle = inside ? '#7b2ff7' : '#cfc8e6';
          g.fillRect(x, (h - ph) / 2, Math.max(1, w / peaks.length - 0.6), ph);
        }
        if (audio.sync) {
          g.fillStyle = 'rgba(31,123,255,0.9)';
          for (const b of audio.beats) {
            const x = (b / total) * w;
            if (x >= x0 && x <= x1) g.fillRect(x - 0.5, h - 7, 1.5, 7);
          }
        }
        g.strokeStyle = '#7b2ff7';
        g.lineWidth = 2;
        g.strokeRect(x0 + 1, 1, x1 - x0 - 2, h - 2);
      } else {
        // demo rhythm: beat grid for the clip
        const d = exportPrefs.duration;
        const period = 60 / speedToBpm(settings.speed);
        for (let t = 0, i = 0; t <= d; t += period, i++) {
          const x = (t / d) * w;
          const strong = i % 4 === 0;
          g.fillStyle = strong ? '#7b2ff7' : '#b7a6e8';
          const bh = strong ? h * 0.8 : h * 0.5;
          g.beginPath();
          g.roundRect(x - 2, (h - bh) / 2, 4, bh, 2);
          g.fill();
        }
      }
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(c);
    return () => ro.disconnect();
  }, [audio, peaks, exportPrefs.duration, settings.speed, clock]);

  const seekFromPointer = (clientX: number) => {
    if (!audio || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const t = ((clientX - r.left) / r.width) * audio.duration;
    const maxStart = Math.max(0, audio.duration - exportPrefs.duration);
    patchAudio({ start: Math.min(maxStart, Math.max(0, t - exportPrefs.duration / 2)) });
    player.seek(0);
  };

  return (
    <canvas
      ref={ref}
      className={`h-20 w-full rounded-2xl bg-[#f6f5fb] ${audio ? 'cursor-pointer touch-none' : ''}`}
      aria-label={audio ? 'Waveform with beat markers. Tap to move the clip window.' : 'Demo rhythm beat grid'}
      onPointerDown={(e) => {
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        seekFromPointer(e.clientX);
      }}
      onPointerMove={(e) => e.buttons && seekFromPointer(e.clientX)}
    />
  );
}

export function AudioPanel() {
  const { audio, audioBusy, setAudioFile, patchAudio, removeAudio, settings, setSetting, exportPrefs, player } = useStudio();
  const input = useRef<HTMLInputElement>(null);
  const bpm = speedToBpm(settings.speed);
  return (
    <div className="space-y-6">
      <div>
        <SectionTitle>Music</SectionTitle>
        <input ref={input} type="file" accept={AUDIO_ACCEPT} className="sr-only" aria-label="Upload music" onChange={(e) => { const f = e.target.files?.[0]; if (f) void setAudioFile(f); e.target.value = ''; }} />
        {audio ? (
          <div className="rounded-2xl border border-line p-3.5">
            <div className="flex items-center gap-3">
              <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand text-white"><Music2 size={20} /></span>
              <div className="flex-1">
                <p className="line-clamp-1 font-semibold break-all">{audio.name}</p>
                <p className="text-[13px] text-ink-3">{fmt(audio.duration)} · {Math.round(audio.bpm)} BPM detected · {audio.beats.length} beats</p>
              </div>
              <button onClick={() => input.current?.click()} className="h-10 rounded-xl px-3 text-[13px] font-semibold text-violet hover:bg-violet-soft">Replace</button>
              <button onClick={removeAudio} aria-label="Remove music" className="inline-flex size-10 items-center justify-center rounded-xl text-ink-3 hover:bg-red-50 hover:text-red-600"><Trash2 size={17} /></button>
            </div>
          </div>
        ) : (
          <button onClick={() => { unlockAudio(); input.current?.click(); }} disabled={audioBusy} className="flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-[#d9d4ec] p-4 text-left hover:border-violet/50 hover:bg-violet-soft/40">
            <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-violet-soft text-violet">{audioBusy ? <Loader2 size={20} className="animate-spin" /> : <Upload size={20} />}</span>
            <span>
              <span className="block font-semibold">{audioBusy ? 'Analysing beats…' : 'Upload music'}</span>
              <span className="block text-[13px] text-ink-3">MP3, M4A, WAV, OGG · beats are detected on your device</span>
            </span>
          </button>
        )}
      </div>

      <div>
        <SectionTitle>{audio ? 'Beat map' : `Demo rhythm · ${bpm} BPM`}</SectionTitle>
        <BeatMap />
        <p className="mt-2 text-[13px] text-ink-3">
          {audio
            ? audio.sync
              ? 'Blue ticks are detected beats inside your clip (purple window). Tap the waveform to pick the drop.'
              : 'Beat sync is off: the edit uses the steady demo rhythm from Headbob Speed.'
            : 'No music yet: the edit follows a steady, predictable rhythm. Change it with Headbob Speed — every bar marks one head bob, accents every 4 beats.'}
        </p>
        {!audio && (
          <div className="mt-3">
            <Slider label="Demo tempo" value={settings.speed} onChange={(v) => setSetting('speed', v)} format={(v) => `${speedToBpm(v)} BPM`} />
          </div>
        )}
      </div>

      {audio && (
        <div className="space-y-1">
          <Slider
            label="Clip start"
            min={0}
            max={Math.max(0, Math.floor((audio.duration - exportPrefs.duration) * 10) / 10)}
            step={0.1}
            value={Math.round(audio.start * 10) / 10}
            onChange={(v) => { patchAudio({ start: v }); player.seek(0); }}
            onReset={() => patchAudio({ start: 0 })}
            format={(v) => fmt(v) + '.' + Math.floor((v % 1) * 10)}
          />
          <Toggle label="Beat sync" hint={`Lock head bobs to the detected ${Math.round(audio.bpm)} BPM`} checked={audio.sync} onChange={(sync) => patchAudio({ sync })} />
          <Toggle label="Play music in preview" checked={!audio.muted} onChange={(v) => patchAudio({ muted: !v })} />
        </div>
      )}

      <div>
        <SectionTitle>Beat reactions</SectionTitle>
        <Toggle label="Flash on beats" checked={settings.beatFlash} onChange={(v) => setSetting('beatFlash', v)} />
        <Toggle label="Zoom on beats" checked={settings.beatZoom} onChange={(v) => setSetting('beatZoom', v)} />
        <Toggle label="Shake on beats" checked={settings.beatShake} onChange={(v) => setSetting('beatShake', v)} />
      </div>
    </div>
  );
}
