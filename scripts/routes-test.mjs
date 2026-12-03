// Fails if /admin/ (or /admin, or /admin/<anything>) serves the tablet menu instead of the
// owner's page, in all three places the app is served:
//   1. npm run dev      (Vite dev server, kb-admin-routes plugin in vite.config.ts)
//   2. npm run preview  (the production build in dist/, same plugin)
//   3. Vercel           (vercel.json, compiled with Vercel's own @vercel/routing-utils and
//                        resolved against dist/ the way Vercel does: files first, then rewrites)
// Usage: npm run build && node scripts/routes-test.mjs   (also: npm run test:routes)
import { getTransformedRoutes } from '@vercel/routing-utils'
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const problems = []
const check = (ok, msg) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`)
  if (!ok) problems.push(msg)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
if (!existsSync('dist/admin/index.html') || !existsSync('dist/index.html')) {
  console.error('dist/ is missing or incomplete: run npm run build first.')
  process.exit(1)
}

const kind = (html) => (/id="admin-root"/.test(html) ? 'admin' : /id="root"/.test(html) ? 'tablet' : 'other')
const ADMIN_PATHS = ['/admin', '/admin/', '/admin/index.html', '/admin/produk/es-kopi-susu', '/admin/?x=1', '/admin#/riwayat']
const TABLET_PATHS = ['/', '/?branch=cabang-dua', '/?pratinjau=1', '/index.html']
const adminAsset = '/admin/assets/' + readdirSync('dist/admin/assets').find((f) => f.endsWith('.js'))
const tabletAsset = '/assets/' + readdirSync('dist/assets').find((f) => f.endsWith('.js') && !f.includes('legacy'))

async function serverChecks(label, args, port) {
  console.log(`\n# ${label}`)
  let out = ''
  const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', ...args, '--port', String(port), '--strictPort', '--bypass-lock'], { stdio: ['ignore', 'pipe', 'pipe'] })
  child.stdout.on('data', (d) => (out += d))
  child.stderr.on('data', (d) => (out += d))
  const base = `http://localhost:${port}`
  try {
    for (let i = 0; i < 80 && !/Admin:/.test(out); i++) await sleep(150)
    // Browsers ask for HTML; Vite's fallback only kicks in for such requests.
    const get = (p) => fetch(base + p, { headers: { Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' } })
    for (const p of ADMIN_PATHS) {
      const res = await get(p)
      const html = await res.text()
      check(res.ok && kind(html) === 'admin' && /noindex/.test(html), `${p} -> admin page (got ${res.status} ${kind(html)})`)
    }
    for (const p of TABLET_PATHS) {
      const res = await get(p)
      check(res.ok && kind(await res.text()) === 'tablet', `${p} -> tablet menu`)
    }
    if (label.includes('preview')) {
      for (const a of [adminAsset, tabletAsset]) {
        const res = await fetch(base + a)
        check(res.ok && /javascript/.test(res.headers.get('content-type') || ''), `${a} -> JavaScript file, not a page`)
      }
    }
    check(/Admin: +http:\/\/localhost:\d+\/admin\//.test(out), `prints the admin URL (${(/Admin: +(\S+)/.exec(out) || [])[1]})`)
  } finally {
    child.kill()
  }
}

// ---------------------------------------------------------------- Vercel simulation
function vercelChecks() {
  console.log('\n# Vercel (vercel.json + dist/)')
  const conf = JSON.parse(readFileSync('vercel.json', 'utf8'))
  check(conf.outputDirectory === 'dist' && conf.buildCommand === 'npm run build', 'vercel.json builds with npm run build into dist/')
  const { routes, error } = getTransformedRoutes({ rewrites: conf.rewrites, headers: conf.headers, redirects: conf.redirects })
  check(!error, `vercel.json rules compile ${error ? error.message : ''}`)
  // Static files win (also a folder's index.html); then rewrites, whose target must exist.
  const file = (p) => {
    const f = join('dist', decodeURIComponent(p))
    if (existsSync(f) && statSync(f).isFile()) return f
    if (existsSync(join(f, 'index.html'))) return join(f, 'index.html')
    return null
  }
  const resolve = (url) => {
    const path = url.split(/[?#]/)[0]
    const headers = {}
    let afterFs = false
    for (const r of routes) {
      if (r.handle === 'filesystem') {
        const f = file(path)
        if (f) return { file: f, headers }
        afterFs = true
        continue
      }
      const m = new RegExp(r.src).exec(path)
      if (!m) continue
      if (r.headers) Object.assign(headers, r.headers)
      if (afterFs && r.dest) {
        const f = file(r.dest.split('?')[0])
        if (f) return { file: f, headers }
      }
    }
    return { file: null, headers }
  }
  const served = (url) => {
    const r = resolve(url)
    return { ...r, kind: r.file && r.file.endsWith('.html') ? kind(readFileSync(r.file, 'utf8')) : r.file ? 'file' : '404' }
  }
  for (const p of ADMIN_PATHS) {
    const r = served(p)
    check(r.kind === 'admin' && r.headers['X-Robots-Tag'] === 'noindex, nofollow', `${p} -> admin page + X-Robots-Tag (got ${r.kind})`)
  }
  for (const p of TABLET_PATHS) {
    const r = served(p)
    check(r.kind === 'tablet' && !r.headers['X-Robots-Tag'], `${p} -> tablet menu, indexable`)
  }
  for (const a of [adminAsset, tabletAsset]) check(served(a).kind === 'file', `${a} -> the file itself`)
  // PWA (5d): the service worker and manifest must always be revalidated (tablets would keep
  // an old app otherwise); content-hashed files can be cached forever.
  for (const f of ['/sw.js', '/manifest.webmanifest']) {
    const r = served(f)
    check(r.kind === 'file' && r.headers['Cache-Control'] === 'no-cache', `${f} -> the file, Cache-Control: no-cache`)
  }
  check(served(tabletAsset).headers['Cache-Control'] === 'public, max-age=31536000, immutable', `${tabletAsset} cached for a year (hashed name)`)
  check(!served('/').headers['Cache-Control'], '/ (index.html) keeps Vercel\'s default revalidation')
  check(served('/admin/assets/missing.js').kind === '404', '/admin/assets/missing.js -> 404, not the admin page')
}

vercelChecks()
await serverChecks('npm run dev (Vite dev server)', [], 5191)
await serverChecks('npm run preview (production build)', ['preview'], 4191)
console.log(problems.length ? `\n${problems.length} problem(s):\n- ${problems.join('\n- ')}` : '\nAll route checks passed.')
process.exit(problems.length ? 1 : 0)
