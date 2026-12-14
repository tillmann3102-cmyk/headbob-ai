import { AnimatePresence, motion } from 'framer-motion';
import { Calendar, Download, FolderHeart, Loader2, Music2, Pencil, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { downloadBlob } from '../lib/exporter';
import { formatBytes } from '../lib/image';
import { STYLE_MAP } from '../lib/presets';
import { projects, storageEstimate } from '../lib/storage';
import { useStudio } from '../state';
import type { Project } from '../types';
import { Sheet } from './Sheet';
import { useToast } from './Toasts';
import { Button } from './ui';

export function Creations() {
  const { openProject, newEdit, projectId } = useStudio();
  const toast = useToast();
  const [items, setItems] = useState<Project[] | null>(null);
  const [usage, setUsage] = useState<{ usage: number; quota: number } | null>(null);
  const [confirm, setConfirm] = useState<Project | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  const load = async () => {
    try {
      setItems(await projects.list());
      setUsage(await storageEstimate());
    } catch (e) {
      setItems([]);
      toast('error', 'My Creations is unavailable', 'Your browser blocked local storage (e.g. private mode). ' + (e as Error).message);
    }
  };
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const remove = async (p: Project) => {
    await projects.remove(p.id);
    setConfirm(null);
    toast('success', 'Project deleted');
    void load();
  };

  return (
    <div className="mx-auto max-w-[1240px] px-4 pt-6 pb-16 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[34px] leading-[1.05] font-bold tracking-tight sm:text-[44px]">My Creations</h1>
          <p className="mt-2 text-[15px] text-ink-2">
            Saved automatically in this browser{usage ? ` · ${formatBytes(usage.usage)} used` : ''}. Nothing is uploaded.
          </p>
        </div>
        <Button icon={<Sparkles size={17} />} onClick={newEdit}>New edit</Button>
      </div>

      {items === null ? (
        <div className="flex justify-center py-20 text-ink-3"><Loader2 className="animate-spin" /></div>
      ) : items.length === 0 ? (
        <div className="card mt-8 flex flex-col items-center px-6 py-16 text-center">
          <span className="inline-flex size-16 items-center justify-center rounded-3xl bg-violet-soft text-violet"><FolderHeart size={28} /></span>
          <p className="mt-4 font-display text-[22px] font-bold">No creations yet</p>
          <p className="mt-1 max-w-sm text-[15px] text-ink-2">Upload an image and create your first headbob — it will show up here automatically.</p>
          <Button className="mt-6" size="lg" icon={<Sparkles size={18} />} onClick={newEdit}>Create my first edit</Button>
        </div>
      ) : (
        <div className="mt-7 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
          <AnimatePresence>
            {items.map((p, i) => {
              const style = STYLE_MAP[p.styleId];
              return (
                <motion.article key={p.id} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ delay: Math.min(i, 8) * 0.04 }} className="card flex flex-col overflow-hidden">
                  <button
                    className="group relative aspect-[9/14] overflow-hidden bg-[#0d0b1a]"
                    onClick={async () => { setOpening(p.id); await openProject(p); setOpening(null); }}
                    aria-label={`Open ${p.name}`}
                  >
                    {p.thumb && <img src={p.thumb} alt="" className="size-full object-cover transition-transform duration-500 group-hover:scale-105" />}
                    <span className="absolute top-2.5 left-2.5 rounded-full px-2.5 py-1 text-[11px] font-bold text-white shadow" style={{ background: style?.gradient }}>{style?.name}</span>
                    {p.id === projectId && <span className="absolute top-2.5 right-2.5 rounded-full bg-white px-2 py-1 text-[11px] font-bold text-violet">Open</span>}
                    <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-gradient-to-t from-black/70 to-transparent py-3 text-[13px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                      {opening === p.id ? <Loader2 size={14} className="animate-spin" /> : <Pencil size={14} />} Edit again
                    </span>
                  </button>
                  <div className="flex flex-1 flex-col p-3">
                    <p className="line-clamp-1 font-semibold">{p.name}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-[12px] text-ink-3">
                      <Calendar size={12} /> {new Date(p.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                      {p.audio && <><span className="mx-0.5">·</span><Music2 size={12} /></>}
                    </p>
                    <div className="mt-3 flex gap-1.5">
                      <button onClick={async () => { setOpening(p.id); await openProject(p); setOpening(null); }} className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-violet-soft text-[13px] font-semibold text-violet hover:bg-violet hover:text-white">
                        <Pencil size={14} /> Edit
                      </button>
                      <button disabled={!p.export} title={p.export ? `Download ${p.export.fileName}` : 'Not exported yet'} aria-label="Download export" onClick={() => p.export && downloadBlob(p.export.blob, p.export.fileName)} className="inline-flex size-10 items-center justify-center rounded-xl border border-line text-ink-2 hover:text-violet disabled:opacity-35">
                        <Download size={16} />
                      </button>
                      <button aria-label="Delete project" onClick={() => setConfirm(p)} className="inline-flex size-10 items-center justify-center rounded-xl border border-line text-ink-2 hover:border-red-200 hover:text-red-600">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      <Sheet open={!!confirm} onClose={() => setConfirm(null)} title="Delete this project?">
        <p className="text-[15px] text-ink-2">“{confirm?.name}” and its saved export will be removed from this browser. This can’t be undone.</p>
        <div className="mt-5 flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => setConfirm(null)}>Cancel</Button>
          <Button variant="danger" className="flex-1" icon={<Trash2 size={16} />} onClick={() => confirm && void remove(confirm)}>Delete</Button>
        </div>
      </Sheet>
    </div>
  );
}
