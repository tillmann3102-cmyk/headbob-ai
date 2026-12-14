import { Eye, EyeOff, Image as ImageIcon, Layers, Map as MapIcon, ScanFace, Scissors, Shirt, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { layerThumbs } from '../lib/layers';
import { useStudio } from '../state';
import type { LayerDisplay, Settings } from '../types';
import { SectionTitle, Slider, Toggle } from './ui';

type Thumbs = ReturnType<typeof layerThumbs>;

const CHECKER = 'repeating-conic-gradient(#e9e6f3 0% 25%, #fff 0% 50%) 50% / 14px 14px';

export function LayersPanel() {
  const { image, analysis, settings, setSetting, resetSetting, layerDisplay, setLayerDisplay } = useStudio();
  const [thumbs, setThumbs] = useState<Thumbs | null>(null);
  const mask = analysis?.mask;

  // regenerate cut-out previews when the neck line / overlap / head area change (debounced)
  useEffect(() => {
    if (!image || !analysis?.mask) return setThumbs(null);
    const id = setTimeout(() => setThumbs(layerThumbs(image.canvas, analysis.mask!, analysis.head, settings.neckLine, settings.overlap)), 120);
    return () => clearTimeout(id);
  }, [image, analysis, settings.neckLine, settings.overlap]);

  const slider = (key: keyof Settings, label: string, icon: React.ReactNode, format?: (v: number) => string) => (
    <Slider key={key} label={label} icon={icon} value={settings[key] as number} onChange={(v) => setSetting(key, v as never)} onReset={() => resetSetting(key)} format={format} />
  );

  if (!mask) {
    return (
      <div className="space-y-4">
        <div className="flex gap-3 rounded-2xl bg-amber-50 p-3.5 text-[14px] text-amber-800">
          <TriangleAlert size={18} className="mt-0.5 shrink-0" />
          <p>
            Layers need the AI person segmentation, which isn’t available for this image{analysis?.source === 'heuristic' || analysis?.source === 'manual' ? ' (Basic mode or AI unavailable — switch to On-device AI in Settings and create the edit again)' : ''}. The head currently moves with a soft warp instead.
          </p>
        </div>
      </div>
    );
  }

  const cards: { key: keyof Omit<LayerDisplay, 'map'>; name: string; desc: string; icon: typeof ScanFace; img?: string; color: string }[] = [
    { key: 'head', name: 'Head', desc: 'Nods, tilts & scales on the beat', icon: ScanFace, img: thumbs?.head, color: '#9b3dff' },
    { key: 'body', name: 'Body', desc: 'Grooves gently underneath', icon: Shirt, img: thumbs?.body, color: '#1f7bff' },
    { key: 'bg', name: 'Background', desc: 'Filled behind the subject', icon: ImageIcon, img: thumbs?.bg, color: '#8a87a0' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <SectionTitle>Detected layers</SectionTitle>
        <div className="grid grid-cols-3 gap-2.5">
          {cards.map((c) => {
            const on = layerDisplay[c.key];
            return (
              <button
                key={c.key}
                onClick={() => setLayerDisplay({ [c.key]: !on })}
                aria-pressed={on}
                className={`overflow-hidden rounded-2xl text-left ring-1 transition ${on ? 'ring-line' : 'opacity-55 ring-line'}`}
              >
                <div className="relative aspect-[4/5]" style={{ background: c.key === 'bg' ? '#0d0b1a' : CHECKER }}>
                  {c.img && <img src={c.img} alt={`${c.name} layer`} className="absolute inset-0 size-full object-cover" />}
                  <span className="absolute top-1.5 right-1.5 inline-flex size-7 items-center justify-center rounded-full bg-white/90 text-ink-2 shadow">
                    {on ? <Eye size={14} /> : <EyeOff size={14} />}
                  </span>
                  <span className="absolute bottom-0 left-0 h-1 w-full" style={{ background: c.color }} />
                </div>
                <div className="p-2">
                  <p className="flex items-center gap-1 text-[13px] font-semibold"><c.icon size={13} style={{ color: c.color }} /> {c.name}</p>
                  <p className="text-[11px] leading-tight text-ink-3">{c.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[12px] text-ink-3">Tap a layer to hide it in the preview (export always uses all layers).</p>
        <div className="mt-2">
          <Toggle label="Show layer map" hint="Tints head violet, body blue in the preview" checked={layerDisplay.map} onChange={(map) => setLayerDisplay({ map })} />
        </div>
      </div>

      <div>
        <SectionTitle>Layer fit</SectionTitle>
        {slider('neckLine', 'Neck line', <Scissors size={17} />, (v) => (v < 35 ? 'high' : v > 65 ? 'low' : 'mid') + ` · ${v}`)}
        {slider('edgeFit', 'Edge fit', <Layers size={17} />, (v) => (v < 35 ? 'soft' : v > 70 ? 'crisp' : 'natural') + ` · ${v}`)}
        {slider('overlap', 'Layer overlap', <Layers size={17} />)}
        <p className="mt-1 text-[12px] text-ink-3">Overlap lets the body reach under the head so no gap appears at the neck while the head moves.</p>
      </div>

      <div>
        <SectionTitle>Layer motion</SectionTitle>
        {slider('bodyMotion', 'Body groove', <Shirt size={17} />)}
        {slider('bgMotion', 'Background motion', <ImageIcon size={17} />)}
        {slider('bgBlur', 'Background blur', <MapIcon size={17} />)}
        <p className="mt-1 text-[12px] text-ink-3">Head motion lives in the Headbob tab (speed, intensity, rotation, smoothness).</p>
      </div>
    </div>
  );
}
