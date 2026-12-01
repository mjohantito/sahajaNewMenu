import legacy from '@vitejs/plugin-legacy'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The tablet (Huawei MatePad SE 11, HarmonyOS 2.0) ships an older Chromium-based
// engine. The modern bundle targets Chrome 80 (ES2018-level syntax); plugin-legacy
// adds a SystemJS fallback bundle for anything older.
export default defineConfig({
  plugins: [
    react(),
    legacy({
      modernTargets: ['chrome >= 80', 'android >= 80', 'safari >= 13'],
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
