import legacy from '@vitejs/plugin-legacy'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite'

// The tablet (Huawei MatePad SE 11, HarmonyOS 2.0) ships an older Chromium-based
// engine whose exact version is unknown. The modern bundle is compiled to ES2018-level
// syntax for Chrome 64+, i.e. every engine that passes plugin-legacy's "modern" feature
// test (ESM + dynamic import + import.meta). Targeting Chrome 80 here would leave
// Chrome 64-79 loading syntax they can't parse (e.g. `?.`). plugin-legacy adds a
// SystemJS fallback bundle for anything older. CSS baseline stays Chrome 80.
// Guard: only VITE_* variables reach the browser. Refuse to build if one of them holds a
// secret (sb_secret_... or a legacy service_role JWT): that key bypasses all security rules.
export function assertNoSecretsInBundle(mode: string) {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  for (const [name, value] of Object.entries(env)) {
    let role = ''
    try {
      role = JSON.parse(Buffer.from(value.split('.')[1] || '', 'base64url').toString()).role || ''
    } catch {
      /* not a JWT */
    }
    if (value.startsWith('sb_secret_') || role === 'service_role')
      throw new Error(`${name} contains a SECRET Supabase key. Use the publishable key; keep the secret one in SUPABASE_SECRET_KEY.`)
  }
}

/**
 * Serves the owner's page for `/admin`, `/admin/` and any `/admin/<path>` that is not a file,
 * in `npm run dev` AND `npm run preview`. Vite's own fallback maps only `/admin/` (trailing
 * slash) to admin/index.html and sends everything else to the tablet's index.html. Vercel
 * gets the same rule from vercel.json. Also prints the admin URLs next to Vite's own.
 * Checked by scripts/routes-test.mjs.
 */
export const ADMIN_PAGE = /^\/admin(?:\/(?!assets\/)[^.]*)?$/
function adminRoutes(): Plugin {
  const rewrite: Connect.NextHandleFunction = (req, _res, next) => {
    const [path, query] = (req.url || '').split('?')
    if (ADMIN_PAGE.test(path)) req.url = `/admin/index.html${query !== undefined ? `?${query}` : ''}`
    next()
  }
  const announce = (server: { printUrls: () => void; resolvedUrls: { local: string[]; network: string[] } | null; config: { logger: { info: (m: string) => void } } }) => {
    const print = server.printUrls.bind(server)
    server.printUrls = () => {
      print()
      const urls = server.resolvedUrls
      if (!urls) return
      for (const u of urls.local) server.config.logger.info(`  ➜  Admin:   ${u}admin/`)
      for (const u of urls.network) server.config.logger.info(`  ➜  Admin:   ${u}admin/  (LAN)`)
    }
  }
  return {
    name: 'kb-admin-routes',
    configureServer(server) {
      server.middlewares.use(rewrite)
      announce(server)
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewrite)
      announce(server)
    },
  }
}

export default defineConfig(({ mode }) => {
  assertNoSecretsInBundle(mode)
  return {
    plugins: [
      adminRoutes(),
      react(),
      legacy({
        modernTargets: ['chrome >= 64', 'android >= 64', 'safari >= 12'],
        modernPolyfills: true,
        targets: ['chrome >= 61', 'android >= 61'],
      }),
    ],
    build: {
      cssTarget: 'chrome80',
      // Tablet menu only (index.html). The owner's /admin page is a SEPARATE build
      // (vite.admin.config.ts -> dist/admin/): no shared chunks or polyfills, so none of its
      // code or libraries (supabase-js, the WebP encoder) can reach the tablet. The dev server
      // serves both pages (/ and /admin/).
    },
    // The WebAssembly WebP encoder (admin only, Safari) loads its .wasm file by URL.
    optimizeDeps: { exclude: ['@jsquash/webp'] },
    server: { host: true },
    preview: { host: true },
  }
})
