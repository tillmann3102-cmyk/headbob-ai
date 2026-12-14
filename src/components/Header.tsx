import { motion } from 'framer-motion';
import { FolderHeart, Home, Settings2, Sparkles, Wand2 } from 'lucide-react';
import { useStudio, type View } from '../state';
import { Logo } from './Logo';
import { Button } from './ui';

export function Header({ onSettings }: { onSettings: () => void }) {
  const { view, go, image, analysis, newEdit } = useStudio();
  const nav: { id: View; label: string; icon: typeof Home; disabled?: boolean }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'studio', label: 'Studio', icon: Wand2, disabled: !image || !analysis },
    { id: 'creations', label: 'My Creations', icon: FolderHeart },
  ];
  const active = view === 'styles' ? 'studio' : view;
  return (
    <header className="glass safe-top sticky top-0 z-40 border-b border-white/70">
      <div className="mx-auto flex h-16 max-w-[1240px] items-center gap-3 px-4 sm:px-6">
        <button onClick={() => go('home')} className="rounded-xl" aria-label="HEADBOB AI home">
          <Logo />
        </button>
        <nav className="ml-4 hidden items-center gap-1 rounded-2xl bg-[#efedf6]/80 p-1 md:flex" aria-label="Main">
          {nav.map((n) => (
            <button
              key={n.id}
              disabled={n.disabled}
              onClick={() => go(n.id)}
              aria-current={active === n.id ? 'page' : undefined}
              className={`relative flex h-9 items-center gap-2 rounded-xl px-3.5 text-[14px] font-semibold transition-colors disabled:opacity-40 ${active === n.id ? 'text-ink' : 'text-ink-3 hover:text-ink-2'}`}
            >
              {active === n.id && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-xl bg-white shadow-card" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
              <n.icon size={16} className="relative" />
              <span className="relative">{n.label}</span>
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Button size="sm" icon={<Sparkles size={15} />} onClick={newEdit} className="h-10 px-4">
            Create Edit
          </Button>
          <button onClick={onSettings} aria-label="Settings" className="inline-flex size-10 items-center justify-center rounded-xl border border-line bg-white text-ink-2 shadow-card transition-colors hover:text-violet">
            <Settings2 size={18} />
          </button>
        </div>
      </div>
      {/* mobile tab bar */}
      <nav className="flex gap-1 px-3 pb-2 md:hidden" aria-label="Main mobile">
        {nav.map((n) => (
          <button
            key={n.id}
            disabled={n.disabled}
            onClick={() => go(n.id)}
            aria-current={active === n.id ? 'page' : undefined}
            className={`relative flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl text-[13px] font-semibold disabled:opacity-40 ${active === n.id ? 'text-violet' : 'text-ink-3'}`}
          >
            {active === n.id && <motion.span layoutId="nav-pill-m" className="absolute inset-0 rounded-xl bg-violet-soft" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <n.icon size={16} className="relative" />
            <span className="relative">{n.label}</span>
          </button>
        ))}
      </nav>
    </header>
  );
}
