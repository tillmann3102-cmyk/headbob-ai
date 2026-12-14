import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ToastProvider } from './components/Toasts';
import './index.css';
import { StudioProvider } from './state';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <StudioProvider>
        <App />
      </StudioProvider>
    </ToastProvider>
  </StrictMode>,
);

// PWA: register the service worker in production, unless we're embedded in a sandboxed frame.
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.top === window.self) {
  import('virtual:pwa-register')
    .then(({ registerSW }) => registerSW({ immediate: true }))
    .catch(() => {});
}
