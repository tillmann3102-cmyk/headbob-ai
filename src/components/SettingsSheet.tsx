import { Cloud, Cpu, ShieldCheck, Trash2, Zap } from 'lucide-react';
import { useState } from 'react';
import { REMOTE_ENDPOINT } from '../ai';
import { formatSupport } from '../lib/exporter';
import { projects } from '../lib/storage';
import { useStudio } from '../state';
import type { AiMode, Aspect, ExportFormat, ExportFps, ExportRes } from '../types';
import { Sheet } from './Sheet';
import { useToast } from './Toasts';
import { Button, SectionTitle, Segmented, Toggle } from './ui';

export function SettingsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { prefs, setPrefs } = useStudio();
  const toast = useToast();
  const [confirmClear, setConfirmClear] = useState(false);
  const support = formatSupport();
  const modes: { id: AiMode; title: string; text: string; icon: typeof Cpu; disabled?: boolean }[] = [
    { id: 'on-device', title: 'On-device AI', text: 'Real face detection + segmentation (MediaPipe) running locally. ~15 MB download once, then cached.', icon: Cpu },
    { id: 'basic', title: 'Basic (no AI)', text: 'Instant skin-tone estimate of the face area. No download. Less accurate.', icon: Zap },
    { id: 'remote', title: 'Cloud AI', text: REMOTE_ENDPOINT ? 'Sends your image to your configured AI server. Requires your consent.' : 'Not configured. Set VITE_AI_ENDPOINT to your own server (see README).', icon: Cloud, disabled: !REMOTE_ENDPOINT },
  ];
  return (
    <Sheet open={open} onClose={onClose} title="Settings">
      <div className="space-y-7">
        <section>
          <SectionTitle>AI processing</SectionTitle>
          <div className="space-y-2" role="radiogroup" aria-label="AI processing">
            {modes.map((m) => (
              <button key={m.id} role="radio" aria-checked={prefs.aiMode === m.id} disabled={m.disabled} onClick={() => setPrefs({ aiMode: m.id })}
                className={`flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors disabled:opacity-50 ${prefs.aiMode === m.id ? 'border-violet bg-violet-soft/60' : 'border-line hover:border-violet/40'}`}>
                <m.icon size={20} className="mt-0.5 shrink-0 text-violet" />
                <span>
                  <span className="block font-semibold">{m.title}</span>
                  <span className="block text-[13px] text-ink-2">{m.text}</span>
                </span>
              </button>
            ))}
          </div>
          {prefs.aiMode === 'remote' && REMOTE_ENDPOINT && (
            <div className="mt-3 rounded-2xl bg-amber-50 p-3.5">
              <Toggle label="I agree to send my image to the AI server" hint={new URL(REMOTE_ENDPOINT, location.href).host} checked={prefs.remoteConsent} onChange={(v) => setPrefs({ remoteConsent: v })} />
              {!prefs.remoteConsent && <p className="text-[13px] text-amber-700">Without consent, on-device processing is used.</p>}
            </div>
          )}
          <p className="mt-3 flex items-start gap-2 text-[13px] text-ink-3"><ShieldCheck size={15} className="mt-0.5 shrink-0 text-emerald-500" /> The headbob animation itself is a procedural GPU effect, rendered locally in every mode.</p>
        </section>

        <section>
          <SectionTitle>Export defaults</SectionTitle>
          <div className="space-y-2.5">
            <Segmented<ExportFormat> size="sm" label="Default format" value={prefs.defaultFormat} onChange={(defaultFormat) => setPrefs({ defaultFormat })} options={[{ value: 'mp4', label: 'MP4' }, { value: 'webm', label: 'WebM' }]} />
            <Segmented<ExportRes> size="sm" label="Default resolution" value={prefs.defaultRes} onChange={(defaultRes) => setPrefs({ defaultRes })} options={[{ value: 720, label: '720p' }, { value: 1080, label: '1080p' }]} />
            <Segmented<ExportFps> size="sm" label="Default FPS" value={prefs.defaultFps} onChange={(defaultFps) => setPrefs({ defaultFps })} options={[{ value: 30, label: '30 FPS' }, { value: 60, label: '60 FPS' }]} />
            <Segmented<Aspect> size="sm" label="Default frame" value={prefs.defaultAspect} onChange={(defaultAspect) => setPrefs({ defaultAspect })} options={[{ value: '9:16', label: '9:16' }, { value: '4:5', label: '4:5' }, { value: '1:1', label: '1:1' }, { value: '16:9', label: '16:9' }]} />
          </div>
          <p className="mt-2 text-[13px] text-ink-3">This browser records: {support.recorder ? [support.mp4 && 'MP4', support.webm && 'WebM'].filter(Boolean).join(', ') || 'no video format' : 'no video (still frames only)'}.</p>
        </section>

        <section>
          <SectionTitle>Playback</SectionTitle>
          <Toggle label="Autoplay after choosing a style" checked={prefs.autoplay} onChange={(autoplay) => setPrefs({ autoplay })} />
        </section>

        <section>
          <SectionTitle>Data</SectionTitle>
          {confirmClear ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-3.5">
              <p className="text-[14px] text-red-700">Delete all saved creations and exports from this browser?</p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => setConfirmClear(false)}>Cancel</Button>
                <Button size="sm" variant="danger" onClick={async () => { try { await projects.clear(); toast('success', 'All creations deleted'); } catch (e) { toast('error', 'Could not clear data', (e as Error).message); } setConfirmClear(false); }}>Delete everything</Button>
              </div>
            </div>
          ) : (
            <Button variant="danger" size="sm" icon={<Trash2 size={15} />} onClick={() => setConfirmClear(true)}>Clear My Creations</Button>
          )}
        </section>
      </div>
    </Sheet>
  );
}
