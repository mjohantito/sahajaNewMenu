// Production build of the owner's /admin page (admin/index.html -> dist/admin/), separate from
// the tablet build (vite.config.ts) so the two never share chunks or polyfills. The admin
// targets current Chrome and Safari only: no legacy bundle. `npm run build` runs both; the
// dev server (vite.config.ts) serves /admin/ directly.
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { assertNoSecretsInBundle } from './vite.config.ts'

export default defineConfig(({ mode }) => {
  assertNoSecretsInBundle(mode)
  return {
    plugins: [react()],
    build: {
      outDir: 'dist',
      emptyOutDir: false, // the tablet build ran first and owns dist/
      assetsDir: 'admin/assets',
      target: ['chrome111', 'safari16.4', 'firefox115', 'edge111'],
      copyPublicDir: false,
      rollupOptions: { input: { admin: 'admin/index.html' } },
    },
    optimizeDeps: { exclude: ['@jsquash/webp'] },
  }
})
