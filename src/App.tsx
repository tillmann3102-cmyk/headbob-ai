import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { Creations } from './components/Creations';
import { Generating } from './components/Generating';
import { Header } from './components/Header';
import { Home } from './components/Home';
import { SettingsSheet } from './components/SettingsSheet';
import { StylePicker } from './components/StylePicker';
import { Studio } from './components/Studio';
import { useStudio } from './state';

export default function App() {
  const { view, image, analysis } = useStudio();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const current = (view === 'studio' || view === 'styles') && (!image || !analysis) ? 'home' : view;
  return (
    <div className="min-h-dvh">
      <Header onSettings={() => setSettingsOpen(true)} />
      <AnimatePresence mode="wait">
        <motion.main key={current} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22, ease: 'easeOut' }}>
          {current === 'home' && <Home />}
          {current === 'styles' && <StylePicker />}
          {current === 'studio' && <Studio />}
          {current === 'creations' && <Creations />}
        </motion.main>
      </AnimatePresence>
      <footer className="mx-auto max-w-[1240px] px-4 pb-10 text-[13px] text-ink-3 sm:px-6">
        HEADBOB AI · Images stay on your device · Face detection &amp; layer segmentation by MediaPipe (on-device) · Layered procedural GPU animation
      </footer>
      <Generating />
      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
