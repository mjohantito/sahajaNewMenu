import legacy from '@vitejs/plugin-legacy'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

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

/** Brand colours for the manifest (keep in sync with src/styles/tokens.css). */
const CREAM = '#FFFADD'

/**
 * Installable, offline tablet menu (step 5d). Workbox precaches the app shell (HTML, JS incl.
 * the legacy bundle, CSS), the fonts and the bundled menu's photos (public/images): the
 * bundled menu itself is inside the JS. Synced menus and their photos are stored by
 * src/sync (IndexedDB + Cache API "kb-images-v1"), so there is NO runtime caching here.
 * /admin is left alone completely: not precached (it is a separate, later build anyway) and
 * excluded from the navigation fallback, so the owner always gets the live admin from the
 * network. A new service worker waits until the idle reset (src/pwa.ts), never mid-use.
 */
const pwa = () =>
  VitePWA({
    registerType: 'prompt', // we decide when a new version takes over (src/pwa.ts)
    injectRegister: false, // registered in src/pwa.ts
    filename: 'sw.js',
    manifestFilename: 'manifest.webmanifest',
    includeAssets: [],
    manifest: {
      id: '/',
      name: 'Kedai Bersahaja',
      short_name: 'Bersahaja',
      description: 'Menu digital Kedai Kopi Bersahaja',
      lang: 'id',
      dir: 'ltr',
      // No ?branch= here: the branch is stored on the device (src/sync/branch.ts) and read
      // on every launch, so one manifest serves every tablet.
      start_url: '/',
      scope: '/',
      display: 'fullscreen',
      display_override: ['fullscreen', 'standalone'],
      orientation: 'landscape',
      theme_color: CREAM,
      background_color: CREAM,
      categories: ['food'],
      icons: [
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      globPatterns: ['**/*.{js,css,html,woff2,svg,png,webp}'],
      // woff: woff2 is enough for every engine that runs a service worker.
      globIgnores: ['admin/**', '**/*.woff', 'icons/apple-touch-icon-180.png'],
      navigateFallback: 'index.html',
      navigateFallbackDenylist: [/^\/admin(?:[/?#]|$)/],
      cleanupOutdatedCaches: true,
      skipWaiting: false,
      clientsClaim: false,
      runtimeCaching: [],
      maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
    },
    devOptions: { enabled: false }, // dev server: no service worker (it would cache dev files)
  })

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
      pwa(),
    ],
    define: {
      // Shown in the debug box; also makes every build a new app version for the service worker.
      __APP_BUILD__: JSON.stringify(process.env.KB_BUILD_ID || new Date().toISOString().slice(0, 16).replace('T', ' ')),
    },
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
