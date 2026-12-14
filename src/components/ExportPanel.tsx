import { motion } from 'framer-motion';
import { CheckCircle2, Download, Film, ImageDown, Loader2, Share2, TriangleAlert, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { unlockAudio } from '../lib/audio';
import { ExportAbort, downloadBlob, exportSize, exportStill, exportVideo, formatSupport, resolveMime, shareBlob, type ExportResult } from '../lib/exporter';
import { formatBytes } from '../lib/image';
import { STYLE_MAP } from '../lib/presets';
import { useStudio } from '../state';
import type { ExportFormat, ExportFps, ExportRes, StoredExport } from '../types';
import { Sheet } from './Sheet';
import { useToast } from './Toasts';
import { Button, SectionTitle, Segmented, Slider } from './ui';

const safeName = (s: string) => s.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'headbob';

export function ExportPanel() {
  const { exportPrefs, setExportPrefs, audio, lastExport, projectName } = useStudio();
  const support = useMemo(formatSupport, []);
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const resolved = resolveMime(exportPrefs.format, support);
  const { w, h } = exportSize(exportPrefs.aspect, exportPrefs.res);
  const maxLen = audio ? Math.max(2, Math.min(30, Math.floor(audio.duration - audio.start))) : 30;

  return (
    <div className="space-y-6">
      <div>
        <SectionTitle>Format</SectionTitle>
        <Segmented<ExportFormat>
          label="Video format"
          value={exportPrefs.format}
          onChange={(format) => setExportPrefs({ format })}
          options={[
            { value: 'mp4', label: 'MP4', hint: support.mp4 ? '' : '(n/a)' },
            { value: 'webm', label: 'WebM', hint: support.webm ? '' : '(n/a)' },
          ]}
        />
        <p className="mt-2 flex items-start gap-1.5 text-[13px] text-ink-3">
          {!support.recorder ? (
            <><TriangleAlert size={14} className="mt-0.5 shrink-0 text-amber-500" /> This browser can’t record video. You can still save a still frame below.</>
          ) : resolved?.fallback ? (
            <><TriangleAlert size={14} className="mt-0.5 shrink-0 text-amber-500" /> {exportPrefs.format.toUpperCase()} isn’t supported here — your edit will be saved as {resolved.format.toUpperCase()}.</>
          ) : (
            <><CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-500" /> Supported by this browser: {[support.mp4 && 'MP4', support.webm && 'WebM'].filter(Boolean).join(' & ')}</>
          )}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <SectionTitle>Resolution</SectionTitle>
          <Segmented<ExportRes> label="Resolution" value={exportPrefs.res} onChange={(res) => setExportPrefs({ res })} options={[{ value: 720, label: '720p' }, { value: 1080, label: '1080p' }]} />
        </div>
        <div>
          <SectionTitle>Frame rate</SectionTitle>
          <Segmented<ExportFps> label="Frame rate" value={exportPrefs.fps} onChange={(fps) => setExportPrefs({ fps })} options={[{ value: 30, label: '30 FPS' }, { value: 60, label: '60 FPS' }]} />
        </div>
      </div>
      {exportPrefs.fps === 60 && <p className="-mt-3 text-[13px] text-ink-3">60 FPS works when your device can render it in real time; the achieved frame rate is shown after export.</p>}
      <Slider label="Video length" min={2} max={maxLen} value={Math.min(exportPrefs.duration, maxLen)} onChange={(duration) => setExportPrefs({ duration })} format={(v) => `${v}s`} />

      <div className="rounded-2xl bg-[#f6f5fb] p-3.5 text-[14px] text-ink-2">
        <span className="font-semibold text-ink">{w} × {h}</span> · {exportPrefs.aspect} · {exportPrefs.fps} FPS · {exportPrefs.duration}s{audio ? ' · with music' : ' · silent'}
      </div>

      {support.recorder && resolved ? (
        <Button size="xl" className="w-full" icon={<Film size={20} />} onClick={() => { unlockAudio(); setOpen(true); }}>
          EXPORT MY EDIT
        </Button>
      ) : (
        <StillExport />
      )}
      {support.recorder && <StillExport subtle />}

      {lastExport && (
        <div className="rounded-2xl border border-line p-3.5">
          <p className="text-[13px] font-semibold tracking-wide text-ink-3 uppercase">Last export</p>
          <p className="mt-1 text-[14px] text-ink-2">{lastExport.fileName} · {formatBytes(lastExport.blob.size)}</p>
          <div className="mt-3 flex gap-2">
            <Button variant="secondary" size="sm" icon={<Download size={15} />} onClick={() => downloadBlob(lastExport.blob, lastExport.fileName)}>Download</Button>
            <Button variant="secondary" size="sm" icon={<Share2 size={15} />} onClick={async () => { const r = await shareBlob(lastExport.blob, lastExport.fileName).catch(() => 'unsupported' as const); if (r === 'unsupported') toast('info', 'Sharing isn’t available here', 'Use Download instead.'); }}>Share</Button>
          </div>
        </div>
      )}
      <ExportDialog open={open} onClose={() => setOpen(false)} fileBase={safeName(projectName)} />
    </div>
  );
}

function StillExport({ subtle }: { subtle?: boolean }) {
  const { image, analysis, settings, styleId, clock, clipBeats, exportPrefs, player, projectName } = useStudio();
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const run = async () => {
    if (!image || !analysis) return;
    setBusy(true);
    try {
      const blob = await exportStill({ image: image.canvas, mask: analysis.mask, head: analysis.head, settings, look: STYLE_MAP[styleId].look, bpm: clock.bpm, beats: clipBeats, aspect: exportPrefs.aspect, res: exportPrefs.res }, player.time());
      downloadBlob(blob, `${safeName(projectName)}-frame.png`);
    } catch (e) {
      toast('error', 'Could not save the frame', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button variant={subtle ? 'ghost' : 'secondary'} size={subtle ? 'sm' : 'lg'} className={subtle ? 'mx-auto -mt-3 flex' : 'w-full'} icon={busy ? <Loader2 size={16} className="animate-spin" /> : <ImageDown size={16} />} onClick={() => void run()} disabled={busy}>
      Save current frame as PNG
    </Button>
  );
}

function ExportDialog({ open, onClose, fileBase }: { open: boolean; onClose: () => void; fileBase: string }) {
  const { image, analysis, settings, styleId, clock, clipBeats, exportPrefs, audio, player, saveExport } = useStudio();
  const toast = useToast();
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<(ExportResult & { url: string; fileName: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open || !image || !analysis) return;
    const support = formatSupport();
    const resolved = resolveMime(exportPrefs.format, support);
    if (!resolved) {
      setError('Video recording is not supported in this browser.');
      return;
    }
    player.pause();
    setProgress(0);
    setResult(null);
    setError(null);
    const ac = new AbortController();
    abortRef.current = ac;
    exportVideo({
      image: image.canvas, mask: analysis.mask, head: analysis.head, settings: { ...settings }, look: STYLE_MAP[styleId].look,
      bpm: clock.bpm, beats: clipBeats, duration: exportPrefs.duration, fps: exportPrefs.fps, aspect: exportPrefs.aspect, res: exportPrefs.res,
      mime: resolved.mime, audio: audio ? { buffer: audio.buffer, start: audio.start } : null, onProgress: setProgress, signal: ac.signal,
    })
      .then((r) => {
        const fileName = `${fileBase}-${STYLE_MAP[styleId].id}-${exportPrefs.res}p.${r.ext}`;
        setResult({ ...r, url: URL.createObjectURL(r.blob), fileName });
        const stored: StoredExport = { blob: r.blob, mime: r.mime, fileName, createdAt: Date.now() };
        void saveExport(stored);
      })
      .catch((e) => {
        if (e instanceof ExportAbort) return;
        console.error(e);
        setError((e as Error).message);
      });
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const close = () => {
    abortRef.current?.abort();
    onClose();
  };
  const running = open && !result && !error;
  const R = 52, C = 2 * Math.PI * R;

  return (
    <Sheet open={open} onClose={close} title={result ? 'Your edit is ready' : error ? 'Export failed' : 'Exporting your edit'} dismissable={!running}>
      {running && (
        <div className="flex flex-col items-center py-4 text-center">
          <div className="relative size-36">
            <svg viewBox="0 0 120 120" className="size-full -rotate-90">
              <circle cx="60" cy="60" r={R} stroke="#efedf6" strokeWidth="10" fill="none" />
              <defs><linearGradient id="pg" x1="0" x2="1"><stop offset="0" stopColor="#7b2ff7" /><stop offset="1" stopColor="#1f7bff" /></linearGradient></defs>
              <circle cx="60" cy="60" r={R} stroke="url(#pg)" strokeWidth="10" fill="none" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - progress)} style={{ transition: 'stroke-dashoffset 0.2s linear' }} />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center font-display text-[30px] font-bold tabular-nums">{Math.round(progress * 100)}%</span>
          </div>
          <p className="mt-4 font-semibold">Rendering in real time…</p>
          <p className="mt-1 max-w-xs text-[14px] text-ink-3">Keep this screen open until it finishes. {exportPrefs.duration}s of video takes about {exportPrefs.duration}s.</p>
          <Button variant="secondary" className="mt-5" icon={<X size={16} />} onClick={close}>Cancel</Button>
        </div>
      )}
      {error && (
        <div className="py-2">
          <p className="flex items-start gap-2 rounded-2xl bg-red-50 p-3.5 text-[14px] text-red-700"><TriangleAlert size={18} className="mt-0.5 shrink-0" /> {error}</p>
          <p className="mt-3 text-[14px] text-ink-2">Tips: try WebM or MP4 (whichever your browser supports), 720p and 30 FPS, and keep the tab in the foreground.</p>
          <Button className="mt-4 w-full" onClick={close}>OK</Button>
        </div>
      )}
      {result && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <video src={result.url} className="mx-auto max-h-[46dvh] rounded-2xl bg-black" controls playsInline autoPlay loop muted />
          <p className="mt-3 text-center text-[13px] text-ink-3">
            {result.width}×{result.height} · {result.ext.toUpperCase()} · {formatBytes(result.blob.size)} · ~{Math.min(result.achievedFps, exportPrefs.fps)} FPS rendered
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button size="lg" icon={<Download size={18} />} onClick={() => downloadBlob(result.blob, result.fileName)}>Download</Button>
            <Button size="lg" variant="secondary" icon={<Share2 size={18} />} onClick={async () => {
              try {
                const r = await shareBlob(result.blob, result.fileName);
                if (r === 'unsupported') toast('info', 'Sharing isn’t available here', 'Use Download instead — on iPhone, open the file and tap “Save Video”.');
              } catch (e) { toast('error', 'Share failed', (e as Error).message); }
            }}>Share</Button>
          </div>
          <p className="mt-3 text-center text-[13px] text-ink-3">Saved to My Creations — you can download it again anytime.</p>
        </motion.div>
      )}
    </Sheet>
  );
}
