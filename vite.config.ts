import { defineConfig } from 'vitest/config' // vitest/config re-exports Vite's defineConfig plus the `test` option
import react from '@vitejs/plugin-react' // enables JSX transform + React fast refresh
import tailwindcss from '@tailwindcss/vite' // Tailwind v4 runs as a Vite plugin (no postcss config needed)
import { VitePWA } from 'vite-plugin-pwa' // generates the web manifest and a service worker for offline use

// The site is served from https://<user>.github.io/q-playground/, so assets need this prefix.
const BASE = '/q-playground/'

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate', // a new service worker installs and takes over by itself when a new version is deployed
      // Do not set injectRegister: the default ('auto') already loads the registration from an external registerSW.js file
      // (inline code would break the Content-Security-Policy), and setting it to 'script' silently turns off the
      // skipWaiting/clientsClaim settings that make "autoUpdate" work. scripts/verify-pwa.mjs checks both.
      manifest: {
        name: 'q Playground', // full name shown on install prompts
        short_name: 'q Play', // short name under the home-screen icon
        description: 'A browser-based playground for a subset of the q language.',
        display: 'standalone', // opens like a native app, without browser chrome
        theme_color: '#1d4ed8', // colour of the app's title bar
        background_color: '#f8fafc', // splash-screen colour while the app starts
        start_url: BASE, // the page opened when the app is launched
        scope: BASE, // the URLs that count as part of the app
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          // "maskable" icons are cropped by the OS to its own shape (circle, squircle...).
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache (download at install time) every built file type, so the whole app works offline.
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest}'],
      },
    }),
  ],
  test: {
    environment: 'jsdom', // simulates a browser DOM inside Node so the UI tests can run
    setupFiles: ['tests/setup.ts'], // registers extra DOM matchers such as toBeInTheDocument
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
  },
})
