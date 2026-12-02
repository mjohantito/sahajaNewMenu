import legacy from '@vitejs/plugin-legacy'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// The tablet (Huawei MatePad SE 11, HarmonyOS 2.0) ships an older Chromium-based
// engine whose exact version is unknown. The modern bundle is compiled to ES2018-level
// syntax for Chrome 64+, i.e. every engine that passes plugin-legacy's "modern" feature
// test (ESM + dynamic import + import.meta). Targeting Chrome 80 here would leave
// Chrome 64-79 loading syntax they can't parse (e.g. `?.`). plugin-legacy adds a
// SystemJS fallback bundle for anything older. CSS baseline stays Chrome 80.
// Guard: only VITE_* variables reach the browser. Refuse to build if one of them holds a
// secret (sb_secret_... or a legacy service_role JWT): that key bypasses all security rules.
function assertNoSecretsInBundle(mode: string) {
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

export default defineConfig(({ mode }) => {
  assertNoSecretsInBundle(mode)
  return {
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
  }
})
