// Installed-app (PWA) test against the LOCAL Supabase stack only (supabase start). Usage:
//   node scripts/pwa-test.mjs            (npm run test:pwa)
// Builds its own copy of the app pointed at the local stack (build id pwa-test-1), serves it
// from localhost (a secure context, like https) and checks in Chrome:
//   1. installability (Chrome's own criteria via DevTools: manifest, icons, service worker),
//   2. the menu syncs (new name + a new photo), the service worker takes control,
//   3. OFFLINE + reload: app shell, synced menu, synced photos and fonts all load; /admin is
//      not served from any cache,
//   4. app update: a second build (pwa-test-2) downloads in the background but waits while a
//      guest keeps touching the screen, then takes over at the idle reset, together with a
//      menu version downloaded meanwhile,
//   5. branch: ?branch= is stored and survives a relaunch from the start URL (also offline);
//      the debug box's branch panel sets and clears it,
//   6. Screen Wake Lock is requested; without the API the app carries on silently.
import { createClient } from '@supabase/supabase-js'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { chromium } from 'playwright-core'
import sharp from 'sharp'

const problems = []
const check = (ok, msg) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`)
  if (!ok) problems.push(msg)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const sh = (cmd, args, env = {}) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } })

// ---------------------------------------------------------------- local stack + data
const st = Object.fromEntries(
  sh('supabase', ['status', '-o', 'env'])
    .split('\n')
    .map((l) => /^([A-Z_]+)="?(.*?)"?$/.exec(l.trim()))
    .filter(Boolean)
    .map((m) => [m[1], m[2]]),
)
const url = st.API_URL
const publishable = st.PUBLISHABLE_KEY || st.ANON_KEY
const secret = st.SECRET_KEY || st.SERVICE_ROLE_KEY
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url || '')) {
  console.error('Local Supabase is not running (or not local). Run: supabase start')
  process.exit(1)
}
const work = mkdtempSync(join(tmpdir(), 'kb-pwa-'))
const site = join(work, 'site')
const envFile = join(work, '.env.test')
writeFileSync(envFile, `VITE_SUPABASE_URL=${url}\nVITE_SUPABASE_PUBLISHABLE_KEY=${publishable}\nSUPABASE_SECRET_KEY=${secret}\nOWNER_EMAIL=owner@example.test\n`)
const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })

console.log('# setup: db reset, seed, published version 2 with a new photo')
sh('supabase', ['db', 'reset', '--local', '--no-seed'])
for (let i = 0; i < 40; i++) {
  if (!(await admin.from('menu_versions').select('version', { head: true })).error) break
  await sleep(500)
}
sh('node', ['scripts/seed.mjs', '--env', envFile, '--branches', 'cabang-satu:Cabang Satu,cabang-dua:Cabang Dua'])
const base1 = (await admin.from('menu_versions').select('data').eq('version', 1)).data[0].data
const photo = await sharp({ create: { width: 1000, height: 1000, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"><circle cx="400" cy="400" r="380" fill="#8a5a2b"/></svg>'), left: 100, top: 100 }])
  .webp()
  .toBuffer()
const PHOTO = 'images/es-kopi-susu-0123456789-hero.webp'
const { error: upErr } = await admin.storage.from('menu-images').upload(PHOTO, photo, { contentType: 'image/webp', upsert: true })
if (upErr) throw upErr
const publish = async (version, patch) => {
  const data = { ...base1, products: base1.products.map((p, i) => (i ? p : { ...p, ...patch })) }
  const { error } = await admin.from('menu_versions').insert({ version, data, published: true, note: `pwa test ${version}` })
  if (error) throw error
}
await publish(2, { name: 'Es Kopi Susu Online', image: PHOTO, thumb: PHOTO })

// ---------------------------------------------------------------- builds + static server
const build = (id, clean) => {
  const env = { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: publishable, KB_BUILD_ID: id }
  sh('node', ['node_modules/vite/bin/vite.js', 'build', '--outDir', site, `--emptyOutDir=${clean}`, '--logLevel', 'warn'], env)
  sh('node', ['node_modules/vite/bin/vite.js', 'build', '--config', 'vite.admin.config.ts', '--outDir', site, '--emptyOutDir=false', '--logLevel', 'warn'], env)
}
console.log('# build pwa-test-1')
build('pwa-test-1', true)

// Reads files fresh on every request (a later build replaces them) and never lets the HTTP
// cache answer, so update checks really reach the "server". /admin paths -> admin page.
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.wasm': 'application/wasm' }
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  let file = normalize(join(site, path))
  if (!file.startsWith(site)) return res.writeHead(403).end()
  if (/^\/admin(\/[^.]*)?$/.test(path)) file = join(site, 'admin/index.html')
  else if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
  if (!existsSync(file)) return res.writeHead(404).end('not found')
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' })
  res.end(readFileSync(file))
})
await new Promise((r) => server.listen(4290, 'localhost', r))
const base = 'http://localhost:4290'

let browser
try {
  browser = await chromium.launch({ channel: 'chrome' })
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
  const heroName = () => page.locator('.slide.is-active .slide__name').textContent({ timeout: 20000 })
  const openDebug = async (pg = page) => {
    const box = await pg.locator('h1.brand').boundingBox()
    await pg.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await pg.mouse.down()
    await sleep(3300)
    await pg.mouse.up()
    await pg.waitForSelector('[data-testid=debug]')
  }
  const debugText = async (id, pg = page) => (await pg.textContent(`[data-testid=${id}]`)).trim()
  const closeDebug = (pg = page) => pg.click('[data-testid=debug] dl')
  const waitFor = async (fn, ms, label) => {
    for (let t = Date.now(); Date.now() - t < ms; await sleep(250)) if (await fn().catch(() => false)) return true
    console.log(`      (timed out waiting for ${label})`)
    return false
  }

  // ---------------------------------------------------------- 1 + 2. first start, sync, SW
  console.log('\n# first start: sync, service worker, installability')
  await page.goto(`${base}/?idle=4`)
  await page.waitForSelector('.slide.is-active .slide__name')
  check(await waitFor(async () => (await heroName()) === 'Es Kopi Susu Online', 25000, 'synced menu'), `synced menu applied at the idle reset (“${await heroName()}”)`)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload() // the first load is not controlled (no clients.claim): the next one is
  await page.waitForSelector('.slide.is-active .slide__name')
  const controlled = await page.evaluate(() => !!navigator.serviceWorker.controller)
  check(controlled, 'service worker controls the page after a reload')

  // Installability needs a normal profile (Playwright contexts are incognito, where Chrome
  // never offers to install): a persistent profile, like the tablet's Chrome.
  const profile = await chromium.launchPersistentContext(join(work, 'profile'), { channel: 'chrome', viewport: { width: 1280, height: 800 } })
  const ip = profile.pages()[0] || (await profile.newPage())
  await ip.goto(`${base}/`)
  await ip.waitForSelector('.slide.is-active .slide__name')
  await ip.evaluate(() => navigator.serviceWorker.ready)
  const cdp = await profile.newCDPSession(ip)
  let inst = { installabilityErrors: [{ errorId: 'not checked' }] }
  for (let i = 0; i < 20 && inst.installabilityErrors.length; i++) {
    inst = await cdp.send('Page.getInstallabilityErrors')
    if (inst.installabilityErrors.length) await sleep(500)
  }
  check(inst.installabilityErrors.length === 0, `installable by Chrome's criteria (${inst.installabilityErrors.map((e) => e.errorId).join(', ') || 'no errors'})`)
  const man = await cdp.send('Page.getAppManifest')
  const m = JSON.parse(man.data || '{}')
  check(!man.errors.length && m.display === 'fullscreen' && m.orientation === 'landscape' && m.name === 'Kedai Bersahaja' && m.start_url === '/' && !/branch/.test(man.data), `manifest: fullscreen, landscape, start_url "/" without a branch (${man.errors.map((e) => e.message).join('; ') || 'no errors'})`)
  check(m.icons.some((i) => i.sizes === '192x192') && m.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any') && m.icons.some((i) => i.purpose === 'maskable'), 'manifest icons: 192, 512 and a maskable one')
  for (const i of m.icons) {
    const meta = await sharp(Buffer.from(await (await fetch(base + i.src)).arrayBuffer())).metadata()
    check(`${meta.width}x${meta.height}` === i.sizes, `icon ${i.src} is really ${i.sizes}`)
  }
  await profile.close()

  await openDebug()
  const wake = await debugText('debug-wake')
  check(/^aktif|^gagal: NotAllowedError/.test(wake), `wake lock requested (${wake})`)
  check((await debugText('debug-build')) === 'build pwa-test-1' && /siap offline|aktif/.test(await debugText('debug-sw')), `debug box: ${await debugText('debug-build')}, service worker ${await debugText('debug-sw')}`)
  await closeDebug()

  // ---------------------------------------------------------- 3. offline
  console.log('\n# offline')
  const failed = []
  page.on('requestfailed', (r) => failed.push(r.url()))
  await ctx.setOffline(true)
  await page.reload()
  await page.waitForSelector('.slide.is-active .slide__name', { timeout: 15000 })
  check((await heroName()) === 'Es Kopi Susu Online', 'offline reload: app shell from the service worker, synced menu from the device')
  const hero = await page.$eval('.slide.is-active .pimg--hero img', (img) => ({ src: img.getAttribute('src'), w: img.naturalWidth, complete: img.complete }))
  check(hero.src.startsWith('blob:') && hero.w > 0, `offline: synced photo shown from the device store (${hero.src.slice(0, 20)}…, ${hero.w}px)`)
  const thumbs = await page.$$eval('.rail img', (imgs) => imgs.map((i) => i.naturalWidth > 0))
  check(thumbs.length > 0 && thumbs.every(Boolean), `offline: all ${thumbs.length} rail photos load`)
  await page.evaluate(() => document.fonts.ready)
  const fonts = await page.evaluate(() => ({
    garamond: document.fonts.check('700 32px "EB Garamond"'),
    jakarta: document.fonts.check('600 16px "Plus Jakarta Sans"'),
    loaded: Array.from(document.fonts).filter((f) => f.status === 'loaded').map((f) => `${f.family} ${f.weight}`),
  }))
  check(fonts.garamond && fonts.jakarta && fonts.loaded.length >= 3, `offline: fonts loaded (${fonts.loaded.join(', ')})`)
  const appFailures = failed.filter((u) => u.startsWith(base))
  check(appFailures.length === 0, `offline: no app file failed to load (${appFailures.join(', ') || 'none'})`)
  await page.screenshot({ path: join(work, 'offline.png') })
  const adminPage = await ctx.newPage()
  const adminOffline = await adminPage.goto(`${base}/admin/`).then(
    () => 'loaded',
    (e) => (/ERR_INTERNET_DISCONNECTED|ERR_FAILED/.test(e.message) ? 'network error' : e.message),
  )
  check(adminOffline === 'network error', `offline: /admin/ is NOT served from the service worker (${adminOffline})`)
  await adminPage.close()
  const cached = await page.evaluate(async () => {
    const out = []
    for (const name of await caches.keys()) for (const req of await (await caches.open(name)).keys()) out.push(`${name} ${new URL(req.url).pathname}`)
    return out
  })
  check(!cached.some((c) => / \/admin/.test(c)), `no /admin file in any cache (${cached.length} cached entries)`)
  check(cached.some((c) => /^workbox-precache/.test(c)) && cached.some((c) => /^kb-images-v1 .*es-kopi-susu-0123456789-hero\.webp$/.test(c)), 'shell in the Workbox precache; synced photo only in the app\'s own store (kb-images-v1)')
  check(!cached.some((c) => /^workbox-precache.*storage\/v1/.test(c)), 'the service worker does not cache synced photos itself')

  // ---------------------------------------------------------- 4. update at the idle reset only
  console.log('\n# app update waits for the idle reset')
  await publish(3, { name: 'Es Kopi Susu v3', image: PHOTO, thumb: PHOTO, hiddenInBranches: ['cabang-dua'] })
  console.log('      build pwa-test-2')
  build('pwa-test-2', false)
  await ctx.setOffline(false)
  // The browser fires "online" when the connection returns (Playwright's emulation doesn't):
  // the menu sync checks, and src/pwa.ts asks for a new sw.js.
  await page.evaluate(() => {
    window.__notReloaded = true
    window.dispatchEvent(new Event('online'))
  })
  /** The menu version waiting in the app's own storage (IndexedDB kb-menu / kv / pending). */
  const pendingVersion = () =>
    page.evaluate(
      () =>
        new Promise((res) => {
          const open = indexedDB.open('kb-menu')
          open.onerror = () => res(null)
          open.onsuccess = () => {
            const get = open.result.transaction('kv').objectStore('kv').get('pending')
            get.onsuccess = () => res(get.result ? get.result.version : null)
            get.onerror = () => res(null)
          }
        }),
    )
  // A guest keeps browsing: a touch every second, so the 4 s idle reset never comes.
  let touching = true
  const guest = (async () => {
    while (touching) {
      await page.mouse.click(640, 300).catch(() => undefined)
      await sleep(1000)
    }
  })()
  const waiting = await waitFor(() => page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => !!(r && r.waiting))), 30000, 'new service worker installed')
  const menuReady = await waitFor(async () => (await pendingVersion()) === 3, 30000, 'menu v3 downloaded')
  await sleep(6000) // more than the idle time, while touching
  const during = await page.evaluate(() => ({ marker: window.__notReloaded === true, name: document.querySelector('.slide.is-active .slide__name').textContent }))
  check(waiting, 'new app version downloaded and installed in the background (waiting)')
  check(menuReady, 'new menu version downloaded meanwhile (waiting too)')
  check(during.marker && during.name !== 'Es Kopi Susu v3', `while a guest is browsing: no reload, old app and old menu stay ("${during.name}")`)
  touching = false
  await guest
  const reloaded = await waitFor(() => page.evaluate(() => window.__notReloaded !== true), 20000, 'reload at the idle reset')
  check(reloaded, 'idle reset: the new version takes over (page reloaded at the start screen)')
  await page.waitForSelector('.slide.is-active .slide__name')
  await openDebug()
  check((await debugText('debug-build')) === 'build pwa-test-2', `now running ${await debugText('debug-build')}`)
  check(/versi 3 \(tersimpan\)/.test(await debugText('debug-menu')), `the same reload applied menu version 3 (${await debugText('debug-menu')})`)
  await closeDebug()
  check((await heroName()) === 'Es Kopi Susu v3', 'start screen shows the new menu')
  check(await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => !r.waiting && !!r.active)), 'no service worker left waiting')

  // ---------------------------------------------------------- 5. branch
  console.log('\n# branch on the device')
  await page.goto(`${base}/?branch=cabang-dua`)
  await page.waitForSelector('.slide.is-active .slide__name')
  const relaunch = await ctx.newPage() // like opening the installed app: start_url "/" without parameters
  await relaunch.goto(`${base}/`)
  await relaunch.waitForSelector('.slide.is-active .slide__name')
  await openDebug(relaunch)
  check((await debugText('debug-branch', relaunch)) === 'cabang-dua', 'relaunch from the start URL keeps the stored branch')
  await closeDebug(relaunch)
  check(!(await relaunch.locator('.rail').innerText()).includes('Es Kopi Susu v3'), 'products hidden in that branch are not shown')
  await ctx.setOffline(true)
  await relaunch.reload()
  await relaunch.waitForSelector('.slide.is-active .slide__name')
  await openDebug(relaunch)
  check((await debugText('debug-branch', relaunch)) === 'cabang-dua', 'offline relaunch keeps the branch too')
  // debug box fallback: typed code (invalid, then valid) and the list from Supabase (offline: typed only)
  await relaunch.fill('[data-testid=debug-branch-panel] input', 'Cabang Satu!')
  await relaunch.click('[data-testid=debug-branch-panel] >> text=Simpan')
  check((await relaunch.locator('.debug__error').count()) === 1, 'debug box: an invalid branch code is refused with a message')
  await relaunch.fill('[data-testid=debug-branch-panel] input', 'cabang-satu')
  await Promise.all([relaunch.waitForNavigation(), relaunch.click('[data-testid=debug-branch-panel] >> text=Simpan')])
  await relaunch.waitForSelector('.slide.is-active .slide__name')
  check((await relaunch.evaluate(() => localStorage.getItem('kb-branch'))) === 'cabang-satu' && (await relaunch.locator('.rail').innerText()).includes('Es Kopi Susu v3'), 'debug box: typed branch saved (offline), menu restarted with it')
  await ctx.setOffline(false)
  await openDebug(relaunch)
  await relaunch.waitForSelector('[data-testid=debug-branch-panel] >> text=Cabang Dua')
  await Promise.all([relaunch.waitForNavigation(), relaunch.click('[data-testid=debug-branch-panel] >> text=Cabang Dua')])
  await relaunch.waitForSelector('.slide.is-active .slide__name')
  check((await relaunch.evaluate(() => localStorage.getItem('kb-branch'))) === 'cabang-dua', 'debug box: branch picked from the list (online)')
  await openDebug(relaunch)
  await Promise.all([relaunch.waitForNavigation(), relaunch.click('[data-testid=debug-branch-panel] >> text=Semua produk')])
  check((await relaunch.evaluate(() => localStorage.getItem('kb-branch'))) === null, 'debug box: "Semua produk" clears the branch')
  await relaunch.close()

  // ---------------------------------------------------------- 6. no Wake Lock API
  console.log('\n# without the Wake Lock API')
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  await ctx2.addInitScript(() => Object.defineProperty(Navigator.prototype, 'wakeLock', { get: () => undefined, configurable: true }))
  const old = await ctx2.newPage()
  const errs = []
  old.on('pageerror', (e) => errs.push(e.message))
  await old.goto(`${base}/`)
  await old.waitForSelector('.slide.is-active .slide__name')
  await openDebug(old)
  check(/^tidak didukung/.test(await debugText('debug-wake', old)) && errs.length === 0, `no Wake Lock: fails silently, shown in the debug box (${await debugText('debug-wake', old)})`)
  await ctx2.close()
} finally {
  if (browser) await browser.close()
  server.close()
}

console.log(problems.length ? `\n${problems.length} problem(s):\n- ${problems.join('\n- ')}` : '\nAll PWA checks passed.')
process.exit(problems.length ? 1 : 0)
