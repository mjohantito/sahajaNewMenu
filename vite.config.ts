import legacy from '@vitejs/plugin-legacy'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The tablet (Huawei MatePad SE 11, HarmonyOS 2.0) ships an older Chromium-based
// engine whose exact version is unknown. The modern bundle is compiled to ES2018-level
// syntax for Chrome 64+, i.e. every engine that passes plugin-legacy's "modern" feature
// test (ESM + dynamic import + import.meta). Targeting Chrome 80 here would leave
// Chrome 64-79 loading syntax they can't parse (e.g. `?.`). plugin-legacy adds a
// SystemJS fallback bundle for anything older. CSS baseline stays Chrome 80.
export default defineConfig({
  plugins: [
    react(),
    legacy({
      modernTargets: ['chrome >= 64', 'android >= 64', 'safari >= 12'],
      modernPolyfills: true,
      targets: ['chrome >= 61', 'android >= 61'],
    }),
  ],
  build: {
    cssTarget: 'chrome80',
  },
  server: { host: true },
  preview: { host: true },
})
