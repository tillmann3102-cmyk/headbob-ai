import { motion } from 'framer-motion';
import {
  Activity, Aperture, Contrast, Download, Droplets, Film, Flame, Gauge, Layers, Move, Music2, Palette, RotateCw, ScanFace, Sparkles, SunMedium, Thermometer, Undo2, Waves, Wand2, Zap, ZoomIn,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { NO_EFFECTS, STYLES, STYLE_MAP, isModified, speedToBpm } from '../lib/presets';
import { useStudio } from '../state';
import type { Aspect, Settings } from '../types';
import { AudioPanel } from './AudioPanel';
import { LayersPanel } from './LayersPanel';
import { ExportPanel } from './ExportPanel';
import { HeadAdjust } from './HeadAdjust';
import { Button, Segmented, SectionTitle, Slider } from './ui';

type Tab = 'style' | 'headbob' | 'layers' | 'effects' | 'color' | 'audio' | 'export';
const TABS: { id: Tab; label: string; icon: typeof Wand2 }[] = [
  { id: 'style', label: 'Style', icon: Palette },
  { id: 'headbob', label: 'Headbob', icon: Activity },
  { id: 'layers', label: 'Layers', icon: Layers },
  { id: 'effects', label: 'FX', icon: Sparkles },
  { id: 'color', label: 'Color', icon: Droplets },
  { id: 'audio', label: 'Audio', icon: Music2 },
  { id: 'export', label: 'Export', icon: Download },
];

interface Def { key: keyof Settings; label: string; icon: ReactNode; bipolar?: boolean }

const HEADBOB: Def[] = [
  { key: 'speed', label: 'Headbob Speed', icon: <Gauge size={17} /> },
  { key: 'intensity', label: 'Headbob Intensity', icon: <Activity size={17} /> },
  { key: 'rotation', label: 'Rotation', icon: <RotateCw size={17} /> },
  { key: 'smoothness', label: 'Movement Smoothness', icon: <Waves size={17} /> },
  { key: 'zoom', label: 'Zoom Intensity', icon: <ZoomIn size={17} /> },
];
const EFFECTS: Def[] = [
  { key: 'glow', label: 'Glow', icon: <SunMedium size={17} /> },
  { key: 'motionBlur', label: 'Motion Blur', icon: <Move size={17} /> },
  { key: 'shake', label: 'Camera Shake', icon: <Activity size={17} /> },
  { key: 'rgbSplit', label: 'RGB Split', icon: <Layers size={17} /> },
  { key: 'flash', label: 'Flash', icon: <Zap size={17} /> },
  { key: 'particles', label: 'Particles', icon: <Sparkles size={17} /> },
  { key: 'grain', label: 'Film Grain', icon: <Film size={17} /> },
  { key: 'chromatic', label: 'Chromatic Aberration', icon: <Aperture size={17} /> },
];
const STYLE_FX: Def[] = [
  { key: 'neon', label: 'Neon Contours', icon: <Flame size={17} /> },
  { key: 'glitch', label: 'Glitch', icon: <Layers size={17} /> },
  { key: 'vignette', label: 'Vignette', icon: <Aperture size={17} /> },
  { key: 'letterbox', label: 'Cinema Bars', icon: <Film size={17} /> },
];
const COLOR: Def[] = [
  { key: 'brightness', label: 'Brightness', icon: <SunMedium size={17} />, bipolar: true },
  { key: 'contrast', label: 'Contrast', icon: <Contrast size={17} />, bipolar: true },
  { key: 'saturation', label: 'Saturation', icon: <Droplets size={17} />, bipolar: true },
  { key: 'temperature', label: 'Temperature', icon: <Thermometer size={17} />, bipolar: true },
  { key: 'highlights', label: 'Highlights', icon: <SunMedium size={17} />, bipolar: true },
  { key: 'shadows', label: 'Shadows', icon: <Contrast size={17} />, bipolar: true },
];

function SliderList({ defs }: { defs: Def[] }) {
  const { settings, setSetting, resetSetting, clock } = useStudio();
  return (
    <div className="space-y-1">
      {defs.map((d) => (
        <Slider
          key={d.key}
          label={d.label}
          icon={d.icon}
          bipolar={d.bipolar}
          min={d.bipolar ? -100 : 0}
          max={100}
          value={settings[d.key] as number}
          onChange={(v) => setSetting(d.key, v as never)}
          onReset={() => resetSetting(d.key)}
          format={d.key === 'speed' ? (v) => (clock.isSynced ? `${Math.round(clock.bpm)} BPM ♪` : `${speedToBpm(v)} BPM`) : undefined}
        />
      ))}
    </div>
  );
}

function StyleTab({ onAdjust }: { onAdjust: () => void }) {
  const { styleId, chooseStyle, thumbs, settings, resetAll, exportPrefs, setExportPrefs } = useStudio();
  const modified = isModified(styleId, settings);
  return (
    <div className="space-y-6">
      <div>
        <SectionTitle action={modified && <button onClick={resetAll} className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[13px] font-semibold text-violet hover:bg-violet-soft"><Undo2 size={14} /> Reset {STYLE_MAP[styleId].name}</button>}>
          Style {modified && <span className="ml-1 rounded-md bg-violet-soft px-1.5 py-0.5 text-[11px] text-violet normal-case">customised</span>}
        </SectionTitle>
        <div className="grid grid-cols-4 gap-2">
          {STYLES.map((s) => {
            const active = s.id === styleId;
            return (
              <motion.button key={s.id} whileTap={{ scale: 0.95 }} onClick={() => chooseStyle(s.id)} aria-pressed={active} className={`group relative overflow-hidden rounded-2xl text-left transition-shadow ${active ? 'ring-[3px] ring-violet ring-offset-2' : 'ring-1 ring-line'}`}>
                <div className="relative aspect-[4/5] bg-[#0d0b1a]">
                  {thumbs[s.id] ? <img src={thumbs[s.id]} alt="" className="size-full object-cover" /> : <div className="size-full" style={{ background: s.gradient }} />}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 to-transparent" />
                  <span className="absolute bottom-1.5 left-2 font-display text-[12.5px] font-bold text-white">{s.name}</span>
                </div>
              </motion.button>
            );
          })}
        </div>
        <p className="mt-3 text-[14px] text-ink-2">{STYLE_MAP[styleId].tagline}.</p>
      </div>
      <div>
        <SectionTitle>Frame</SectionTitle>
        <Segmented<Aspect>
          label="Aspect ratio"
          value={exportPrefs.aspect}
          onChange={(aspect) => setExportPrefs({ aspect })}
          options={[{ value: '9:16', label: '9:16' }, { value: '4:5', label: '4:5' }, { value: '1:1', label: '1:1' }, { value: '16:9', label: '16:9' }]}
        />
      </div>
      <div>
        <SectionTitle>Head area</SectionTitle>
        <Button variant="secondary" className="w-full" icon={<ScanFace size={18} />} onClick={onAdjust}>
          Adjust head position & size
        </Button>
      </div>
    </div>
  );
}

/** One tap to a clean headbob: all effects, style FX and colour back to neutral. */
function NoEffects() {
  const { settings, setSetting } = useStudio();
  const clean = (Object.keys(NO_EFFECTS) as (keyof Settings)[]).every((k) => settings[k] === NO_EFFECTS[k]);
  return (
    <button
      onClick={() => (Object.keys(NO_EFFECTS) as (keyof Settings)[]).forEach((k) => setSetting(k, NO_EFFECTS[k] as never))}
      aria-pressed={clean}
      className={`flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition-colors ${clean ? 'border-violet bg-violet-soft/60' : 'border-line hover:border-violet/40'}`}
    >
      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#f1eff7] text-ink-2"><Activity size={18} /></span>
      <span>
        <span className="block font-semibold">{clean ? 'Normal — no effects active' : 'Normal (no effects)'}</span>
        <span className="block text-[13px] text-ink-3">Only the headbob: turns off every effect, style FX and colour change.</span>
      </span>
    </button>
  );
}

export function ControlPanel() {
  const [tab, setTab] = useState<Tab>('style');
  const [adjust, setAdjust] = useState(false);
  const { settings, setSetting } = useStudio();
  return (
    <div className="card overflow-clip">
      <div className="sticky top-[calc(112px+env(safe-area-inset-top))] z-10 grid grid-cols-7 gap-0.5 border-b border-line bg-white/95 p-2 backdrop-blur md:top-[calc(64px+env(safe-area-inset-top))]" role="tablist" aria-label="Editor sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-xl px-0 text-[11px] font-semibold tracking-tight transition-colors ${tab === t.id ? 'text-white' : 'text-ink-3 hover:text-ink-2'}`}
          >
            {tab === t.id && <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-xl bg-brand shadow-glow" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <t.icon size={18} className="relative" />
            <span className="relative max-w-full truncate">{t.label}</span>
          </button>
        ))}
      </div>
      <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="p-4 sm:p-5" role="tabpanel">
        {tab === 'style' && <StyleTab onAdjust={() => setAdjust(true)} />}
        {tab === 'headbob' && (
          <>
            <SectionTitle>Headbob</SectionTitle>
            <SliderList defs={HEADBOB} />
          </>
        )}
        {tab === 'layers' && <LayersPanel />}
        {tab === 'effects' && (
          <div className="space-y-6">
            <NoEffects />
            <div>
              <SectionTitle>Effects</SectionTitle>
              <SliderList defs={EFFECTS} />
            </div>
            <div>
              <SectionTitle>Style FX</SectionTitle>
              <SliderList defs={STYLE_FX} />
            </div>
          </div>
        )}
        {tab === 'color' && (
          <>
            <SectionTitle action={<button onClick={() => COLOR.forEach((d) => setSetting(d.key, 0 as never))} className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[13px] font-semibold text-violet hover:bg-violet-soft"><Undo2 size={14} /> Neutral</button>}>Color</SectionTitle>
            <SliderList defs={COLOR} />
            <p className="mt-2 text-[13px] text-ink-3">The style’s split-toning stays active{settings.saturation < -90 ? ' (it is hidden by full desaturation)' : ''}. Tap a value to reset it.</p>
          </>
        )}
        {tab === 'audio' && <AudioPanel />}
        {tab === 'export' && <ExportPanel />}
      </motion.div>
      <HeadAdjust open={adjust} onClose={() => setAdjust(false)} />
    </div>
  );
}
