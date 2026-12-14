import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { analyzeImage, type AnalysisStep, type StepReporter } from './ai';
import { useToast } from './components/Toasts';
import { decodeAudio } from './lib/audio';
import { BeatClock, detectBeats } from './lib/beat';
import { canvasToDataUrl, loadImage, validateImageFile, type LoadedImage } from './lib/image';
import { Player } from './lib/player';
import { DEFAULT_STYLE, STYLE_MAP, STYLES, speedToBpm } from './lib/presets';
import { HeadbobRenderer } from './lib/renderer';
import { loadPrefs, projects, requestPersistence, savePrefs, uid } from './lib/storage';
import type { Analysis, AppPrefs, AudioTrack, ExportPrefs, HeadRegion, LayerDisplay, Project, Settings, StoredExport, StyleId } from './types';

export type View = 'home' | 'styles' | 'studio' | 'creations';

const INITIAL_STEPS: AnalysisStep[] = [
  { id: 'model', label: 'Prepare vision engine', status: 'pending' },
  { id: 'face', label: 'Detect face', status: 'pending' },
  { id: 'segment', label: 'Segment subject', status: 'pending' },
  { id: 'rig', label: 'Build layer rig', status: 'pending' },
  { id: 'styles', label: 'Render style previews', status: 'pending' },
];

interface Ctx {
  prefs: AppPrefs;
  setPrefs: (p: Partial<AppPrefs>) => void;
  view: View;
  go: (v: View) => void;
  image: LoadedImage | null;
  upload: (f: File) => Promise<boolean>;
  removeImage: () => void;
  analysis: Analysis | null;
  steps: AnalysisStep[];
  generating: boolean;
  create: () => Promise<void>;
  thumbs: Partial<Record<StyleId, string>>;
  styleId: StyleId;
  settings: Settings;
  chooseStyle: (id: StyleId) => void;
  setSetting: <K extends keyof Settings>(k: K, v: Settings[K]) => void;
  resetSetting: (k: keyof Settings) => void;
  resetAll: () => void;
  setHead: (h: HeadRegion) => void;
  audio: AudioTrack | null;
  audioBusy: boolean;
  setAudioFile: (f: File) => Promise<void>;
  patchAudio: (p: Partial<Pick<AudioTrack, 'start' | 'sync' | 'muted'>>) => void;
  removeAudio: () => void;
  exportPrefs: ExportPrefs;
  setExportPrefs: (p: Partial<ExportPrefs>) => void;
  player: Player;
  clock: BeatClock;
  clipBeats: number[] | null;
  projectId: string | null;
  projectName: string;
  setProjectName: (n: string) => void;
  lastExport: StoredExport | null;
  saveExport: (e: StoredExport) => Promise<void>;
  openProject: (p: Project) => Promise<void>;
  newEdit: () => void;
  saving: boolean;
  layerDisplay: LayerDisplay;
  setLayerDisplay: (p: Partial<LayerDisplay>) => void;
}

const StudioCtx = createContext<Ctx | null>(null);
export const useStudio = () => {
  const c = useContext(StudioCtx);
  if (!c) throw new Error('useStudio outside provider');
  return c;
};

/** Small offscreen renderer used for style thumbnails and project covers. */
let thumbR: { r: HeadbobRenderer; canvas: HTMLCanvasElement } | null = null;
function thumbRenderer() {
  if (!thumbR) {
    const canvas = document.createElement('canvas');
    const r = new HeadbobRenderer(canvas, { preserveDrawingBuffer: true });
    r.resize(270, 480);
    thumbR = { r, canvas };
  }
  return thumbR;
}

function renderThumb(image: LoadedImage, analysis: Analysis, settings: Settings, styleId: StyleId, t = 0.05): string | undefined {
  try {
    const { r, canvas } = thumbRenderer();
    r.setImage(image.canvas, image.width, image.height);
    r.setMask(analysis.mask);
    r.setHead(analysis.head);
    r.render({ settings, look: STYLE_MAP[styleId].look, clock: new BeatClock(speedToBpm(settings.speed)) }, t);
    return canvasToDataUrl(canvas, 270, 0.82);
  } catch (e) {
    console.warn('thumb failed', e);
    return undefined;
  }
}

const autoName = () => `Edit · ${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ${new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`;

export function StudioProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [prefs, setPrefsState] = useState<AppPrefs>(loadPrefs);
  const [view, setView] = useState<View>('home');
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [steps, setSteps] = useState<AnalysisStep[]>(INITIAL_STEPS);
  const [generating, setGenerating] = useState(false);
  const [thumbs, setThumbs] = useState<Partial<Record<StyleId, string>>>({});
  const [styleId, setStyleId] = useState<StyleId>(DEFAULT_STYLE);
  const [settings, setSettings] = useState<Settings>(STYLE_MAP[DEFAULT_STYLE].settings);
  const [audio, setAudio] = useState<AudioTrack | null>(null);
  const [audioBusy, setAudioBusy] = useState(false);
  const [exportPrefs, setExportPrefsState] = useState<ExportPrefs>(() => ({ format: prefs.defaultFormat, res: prefs.defaultRes, fps: prefs.defaultFps, aspect: prefs.defaultAspect, duration: 8 }));
  const [projectId, setProjectId] = useState<string | null>(null);
  const [projectName, setProjectName] = useState('');
  const [createdAt, setCreatedAt] = useState(0);
  const [lastExport, setLastExport] = useState<StoredExport | null>(null);
  const [saving, setSaving] = useState(false);
  const [layerDisplay, setLayerDisplayState] = useState<LayerDisplay>({ head: true, body: true, bg: true, map: false });
  const setLayerDisplay = useCallback((p: Partial<LayerDisplay>) => setLayerDisplayState((s) => ({ ...s, ...p })), []);
  const playerRef = useRef<Player>(null as unknown as Player);
  if (!playerRef.current) playerRef.current = new Player();
  const player = playerRef.current;

  const go = useCallback((v: View) => {
    setView(v);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const setPrefs = useCallback((p: Partial<AppPrefs>) => {
    setPrefsState((s) => {
      const n = { ...s, ...p };
      savePrefs(n);
      return n;
    });
  }, []);

  // --- upload
  const upload = useCallback(async (f: File) => {
    try {
      validateImageFile(f);
      const img = await loadImage(f, f.name);
      setImage((old) => {
        if (old) URL.revokeObjectURL(old.url);
        return img;
      });
      setAnalysis(null);
      setThumbs({});
      setProjectId(null);
      setLastExport(null);
      return true;
    } catch (e) {
      toast('error', 'Upload failed', (e as Error).message);
      return false;
    }
  }, [toast]);

  const removeImage = useCallback(() => {
    player.pause();
    setImage((old) => {
      if (old) URL.revokeObjectURL(old.url);
      return null;
    });
    setAnalysis(null);
    setThumbs({});
    setProjectId(null);
    setLastExport(null);
  }, [player]);

  // --- generate
  const create = useCallback(async () => {
    if (!image || generating) return;
    setGenerating(true);
    setSteps(INITIAL_STEPS);
    const report: StepReporter = (id, status, detail) => setSteps((s) => s.map((st) => (st.id === id ? { ...st, status, detail: detail ?? st.detail } : st)));
    try {
      const a = await analyzeImage(image.canvas, prefs, report);
      report('rig', 'active', a.mask ? 'Separating head, body & background layers…' : 'Mapping pivot, falloff and beat curves…');
      await new Promise((r) => setTimeout(r, 350));
      report('rig', 'done', a.mask ? '3 layers ready · background filled behind subject' : 'Soft-warp rig ready (no segmentation for layers)');
      report('styles', 'active', `Rendering ${STYLES.length} looks…`);
      const th: Partial<Record<StyleId, string>> = {};
      for (const s of STYLES) {
        th[s.id] = renderThumb(image, a, s.settings, s.id);
        await new Promise((r) => setTimeout(r, 30));
      }
      report('styles', 'done', 'Previews ready');
      setAnalysis(a);
      setThumbs(th);
      await new Promise((r) => setTimeout(r, 450));
      setGenerating(false);
      go('styles');
    } catch (e) {
      console.error(e);
      setGenerating(false);
      toast('error', 'Could not create your headbob', (e as Error).message || 'Unknown error. Please try another image.');
    }
  }, [image, generating, prefs, toast, go]);

  // --- style & settings
  const chooseStyle = useCallback((id: StyleId) => {
    setStyleId(id);
    setSettings(STYLE_MAP[id].settings);
    if (view === 'styles') {
      if (!projectId) {
        setProjectId(uid());
        setCreatedAt(Date.now());
        setProjectName(autoName());
        void requestPersistence();
      }
      go('studio');
      if (prefs.autoplay) setTimeout(() => player.restart(), 250);
    }
  }, [view, projectId, go, player, prefs.autoplay]);

  const setSetting = useCallback(<K extends keyof Settings>(k: K, v: Settings[K]) => setSettings((s) => ({ ...s, [k]: v })), []);
  const resetSetting = useCallback((k: keyof Settings) => setSettings((s) => ({ ...s, [k]: STYLE_MAP[styleId].settings[k] })), [styleId]);
  const resetAll = useCallback(() => setSettings(STYLE_MAP[styleId].settings), [styleId]);

  const setHead = useCallback((h: HeadRegion) => setAnalysis((a) => (a ? { ...a, head: h, source: a.source === 'heuristic' ? 'manual' : a.source, notes: Array.from(new Set([...a.notes, 'Head area fine-tuned manually.'])) } : a)), []);

  // --- audio
  const setAudioFile = useCallback(async (f: File) => {
    setAudioBusy(true);
    try {
      const buffer = await decodeAudio(f);
      const beats = await detectBeats(buffer);
      const first = beats.beats.find((b) => b > 0.05) ?? 0;
      const track: AudioTrack = { name: f.name, blob: f, buffer, duration: buffer.duration, start: Math.max(0, first - 0.02), beats: beats.beats, bpm: beats.bpm, sync: true, muted: false };
      setAudio(track);
      setExportPrefsState((p) => ({ ...p, duration: Math.min(Math.max(3, Math.floor(buffer.duration - track.start)), Math.max(p.duration, 10), 30) }));
      toast('success', `Beat detected · ${Math.round(beats.bpm)} BPM`, beats.confidence < 0.25 ? 'Low confidence — the rhythm may be irregular. Try another start point.' : `${beats.beats.length} beats found in “${f.name}”.`);
    } catch (e) {
      toast('error', 'Audio could not be loaded', (e as Error).message);
    } finally {
      setAudioBusy(false);
    }
  }, [toast]);

  const patchAudio = useCallback((p: Partial<Pick<AudioTrack, 'start' | 'sync' | 'muted'>>) => setAudio((a) => (a ? { ...a, ...p } : a)), []);
  const removeAudio = useCallback(() => setAudio(null), []);

  useEffect(() => {
    player.setAudio(audio ? { buffer: audio.buffer, start: audio.start, muted: audio.muted } : null);
  }, [audio, player]);

  const setExportPrefs = useCallback((p: Partial<ExportPrefs>) => setExportPrefsState((s) => ({ ...s, ...p })), []);
  useEffect(() => player.setDuration(exportPrefs.duration), [exportPrefs.duration, player]);

  // --- beat clock
  const clipBeats = useMemo(() => {
    if (!audio || !audio.sync) return null;
    return audio.beats.map((b) => b - audio.start).filter((b) => b > -3);
  }, [audio]);
  const clock = useMemo(() => new BeatClock(audio && audio.sync ? audio.bpm : speedToBpm(settings.speed), clipBeats), [audio, clipBeats, settings.speed]);

  // --- persistence (debounced autosave)
  const saveTimer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!projectId || !image || !analysis) return;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      setSaving(true);
      const p: Project = {
        id: projectId, name: projectName || autoName(), createdAt: createdAt || Date.now(), updatedAt: Date.now(),
        styleId, settings, exportPrefs, image: image.blob, imageName: image.name, analysis,
        thumb: renderThumb(image, analysis, settings, styleId, 0.1),
        audio: audio ? { name: audio.name, blob: audio.blob, start: audio.start, beats: audio.beats, bpm: audio.bpm, sync: audio.sync, muted: audio.muted } : undefined,
        export: lastExport ?? undefined,
      };
      try {
        await projects.put(p);
      } catch (e) {
        console.warn('save failed', e);
        toast('error', 'Couldn’t save to My Creations', 'Browser storage is unavailable or full. Your edit still works in this session.');
      } finally {
        setTimeout(() => setSaving(false), 400);
      }
    }, 900);
    return () => window.clearTimeout(saveTimer.current);
  }, [projectId, projectName, createdAt, styleId, settings, exportPrefs, image, analysis, audio, lastExport, toast]);

  const saveExport = useCallback(async (e: StoredExport) => setLastExport(e), []);

  const openProject = useCallback(async (p: Project) => {
    try {
      player.pause();
      const img = await loadImage(p.image, p.imageName);
      setImage((old) => {
        if (old) URL.revokeObjectURL(old.url);
        return img;
      });
      setAnalysis(p.analysis as Analysis);
      setStyleId(p.styleId);
      setSettings({ ...STYLE_MAP[p.styleId].settings, ...p.settings });
      setExportPrefsState(p.exportPrefs);
      setProjectId(p.id);
      setProjectName(p.name);
      setCreatedAt(p.createdAt);
      setLastExport(p.export ?? null);
      const th: Partial<Record<StyleId, string>> = {};
      for (const s of STYLES) th[s.id] = renderThumb(img, p.analysis as Analysis, s.settings, s.id);
      setThumbs(th);
      if (p.audio) {
        try {
          const buffer = await decodeAudio(p.audio.blob);
          setAudio({ ...p.audio, buffer, duration: buffer.duration });
        } catch {
          setAudio(null);
          toast('info', 'Saved audio couldn’t be decoded', 'The edit was opened without music.');
        }
      } else setAudio(null);
      go('studio');
    } catch (e) {
      toast('error', 'Could not open project', (e as Error).message);
    }
  }, [player, toast, go]);

  const newEdit = useCallback(() => {
    removeImage();
    setAudio(null);
    setStyleId(DEFAULT_STYLE);
    setSettings(STYLE_MAP[DEFAULT_STYLE].settings);
    setExportPrefsState({ format: prefs.defaultFormat, res: prefs.defaultRes, fps: prefs.defaultFps, aspect: prefs.defaultAspect, duration: 8 });
    go('home');
  }, [removeImage, go, prefs]);

  const value: Ctx = {
    prefs, setPrefs, view, go, image, upload, removeImage, analysis, steps, generating, create, thumbs,
    styleId, settings, chooseStyle, setSetting, resetSetting, resetAll, setHead,
    audio, audioBusy, setAudioFile, patchAudio, removeAudio, exportPrefs, setExportPrefs,
    player, clock, clipBeats, projectId, projectName, setProjectName, lastExport, saveExport, openProject, newEdit, saving,
    layerDisplay, setLayerDisplay,
  };
  return <StudioCtx.Provider value={value}>{children}</StudioCtx.Provider>;
}
