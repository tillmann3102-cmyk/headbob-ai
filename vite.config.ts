import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false, // registered manually in main.tsx (skipped inside sandboxed frames)
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        name: 'HEADBOB AI',
        short_name: 'HEADBOB',
        description: 'Turn a single image into a dynamic headbob edit. Upload. Generate. Edit. Export.',
        theme_color: '#7b2ff7',
        background_color: '#f7f7fb',
        display: 'standalone',
        orientation: 'any',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['mediapipe/**'],
        runtimeCaching: [
          {
            // The on-device AI runtime + models are large: cache on first use only.
            urlPattern: ({ url }) => url.pathname.includes('/mediapipe/'),
            handler: 'CacheFirst',
            options: { cacheName: 'headbob-ai-models', expiration: { maxEntries: 10 } },
          },
        ],
      },
    }),
  ],
  build: { target: 'es2020', chunkSizeWarningLimit: 900 },
});
