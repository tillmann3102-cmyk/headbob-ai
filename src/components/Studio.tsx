import { Check, Loader2, Pencil } from 'lucide-react';
import { useStudio } from '../state';
import { AiBadge } from './AiBadge';
import { ControlPanel } from './ControlPanel';
import { PreviewStage } from './PreviewStage';

export function Studio() {
  const { projectName, setProjectName, saving, projectId } = useStudio();
  return (
    <div className="mx-auto max-w-[1240px] px-3 pt-4 pb-16 sm:px-6 sm:pt-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 px-1">
        <label className="group flex min-w-0 basis-full items-center gap-2 sm:basis-auto sm:flex-1">
          <input
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            aria-label="Project name"
            className="w-full min-w-0 rounded-xl bg-transparent px-1 py-1 font-display text-[22px] font-bold tracking-tight outline-none hover:bg-white focus:bg-white focus:ring-2 focus:ring-violet/30 sm:text-[26px]"
          />
          <Pencil size={16} className="shrink-0 text-ink-3 opacity-60 group-hover:opacity-100" />
        </label>
        <div className="flex items-center gap-2">
          {projectId && (
            <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-3">
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} className="text-emerald-500" />}
              {saving ? 'Saving…' : 'Saved'}
            </span>
          )}
          <AiBadge />
        </div>
      </div>
      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_384px] md:items-start lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="md:sticky md:top-[calc(80px+env(safe-area-inset-top))]">
          <PreviewStage />
        </div>
        <ControlPanel />
      </div>
    </div>
  );
}
