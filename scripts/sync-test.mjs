// Menu sync tests against a FAKE remote (no Supabase needed). Run on the dev server:
//   node scripts/sync-test.mjs [url]
// The fake remote lives at https://remote.test/ and is served by Playwright request routing;
// the app is pointed at it with the dev-only `?remote=` parameter. Covers: valid update
// (applied only at the idle reset, never mid-use), restart without network, offline + back
// online, invalid update (rejected, last good copy kept), interrupted image download
// (resumes without refetching), pending version applied at the next launch, per-branch
// hiding, the scheduled check while idle, persistent storage request.
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const base = process.argv[2] || 'http://localhost:5173/'
const MENU = JSON.parse(readFileSync(new URL('../src/data/menu.json', import.meta.url), 'utf8'))
const REMOTE = 'https://remote.test/menu.json'
const browser = await chromium.launch({ channel: 'chrome' })
const problems = []
const check = (ok, msg) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`)
  if (!ok) problems.push(msg)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const clone = (v) => JSON.parse(JSON.stringify(v))

// ---------- fake remote
const svg = (fill) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="${fill}"/></svg>`
function makeRemote() {
  const r = { doc: null, down: false, failImages: new Set(), hits: {} }
  r.install = (ctx) =>
    ctx.route('https://remote.test/**', (route) => {
      const url = route.request().url()
      r.hits[url] = (r.hits[url] || 0) + 1
      if (r.down) return route.abort('internetdisconnected')
      if (url.startsWith(REMOTE)) {
        if (!r.doc) return route.fulfill({ status: 404, body: 'none' })
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(r.doc) })
      }
      const name = url.split('/').pop()
      if (r.failImages.has(name)) return route.abort('connectionreset')
      return route.fulfill({
        status: 200,
        contentType: 'image/svg+xml',
        headers: { 'access-control-allow-origin': '*' },
        body: svg('#c0392b'),
      })
    })
  return r
}
// Menu data holds relative paths; the fake remote serves them next to menu.json.
const path = (name) => `images/${name}`
const img = (name) => `https://remote.test/images/${name}`

function v2() {
  const data = clone(MENU)
  data.branches = [
    { slug: 'cabang-satu', label: 'Cabang Satu' },
    { slug: 'cabang-dua', label: 'Cabang Dua' },
  ]
  const eks = data.products.find((p) => p.id === 'es-kopi-susu')
  eks.name = 'Es Kopi Susu Spesial'
  eks.image = path('eks-v2.svg')
  data.products.find((p) => p.id === 'americano').hiddenInBranches = ['cabang-dua']
  for (const p of data.products) if (p.categoryId === 'snack') p.hiddenInBranches = ['cabang-dua']
  return { version: 2, data }
}

// ---------- page helpers
async function open(ctx, query) {
  const page = await ctx.newPage()
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
  await page.goto(base + query, { waitUntil: 'load' })
  await page.waitForSelector('.slide.is-active .slide__name')
  return page
}
const q = (extra = '') => `?remote=${encodeURIComponent(REMOTE)}&idle=3${extra}`
const status = (page) => page.evaluate(() => window.__kbSync.status())
const syncNow = (page) => page.evaluate(() => window.__kbSync.check())
const activeName = (page) => page.$eval('.slide.is-active .slide__name', (e) => e.textContent.trim())
const heroSrc = (page) => page.$eval('.slide.is-active .pimg--hero img', (e) => e.getAttribute('src'))
const railNames = (page) => page.$$eval('.rail__name', (els) => els.map((e) => e.textContent.trim()))
const pills = (page) => page.$$eval('.pill', (els) => els.map((e) => e.textContent.trim()))
async function waitFor(page, fn, ms = 8000) {
  const end = Date.now() + ms
  for (;;) {
    const s = await status(page)
    if (fn(s)) return s
    if (Date.now() > end) return s
    await sleep(150)
  }
}
/** Keeps "using" the app (taps the active pill) for `ms`. */
async function busy(page, ms) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    await page.tap('.pill.is-active')
    await sleep(700)
  }
}
const cachedUrls = (page) =>
  page.evaluate(() => caches.open('kb-images-v1').then((c) => c.keys()).then((k) => k.map((r) => r.url)))

// ======================================================================================
// A. One device across updates (storage persists within the context)
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true })
const remote = makeRemote()
await remote.install(ctx)

// A1. valid update: downloaded in the background, applied only at the idle reset
remote.doc = v2()
let page = await open(ctx, q())
check((await activeName(page)) === 'Es Kopi Susu', 'first launch shows the bundled menu')
let s = await waitFor(page, (st) => st.pendingVersion === 2)
check(s.state === 'siap' && s.version === 0, `v2 downloaded + validated, waiting (state ${s.state}, on screen v${s.version})`)
check(s.persist === 'ya' || s.persist === 'tidak', `persistent storage requested (${s.persist}), images in ${s.imageStore}`)
await busy(page, 4200) // idle timeout is 3 s; a guest keeps tapping for 4.2 s
check((await activeName(page)) === 'Es Kopi Susu' && (await status(page)).version === 0, 'not applied while a guest is using the menu')
await sleep(4200)
s = await status(page)
check((await activeName(page)) === 'Es Kopi Susu Spesial' && s.version === 2 && s.source === 'sinkron', `applied at the idle reset (v${s.version}, ${await activeName(page)})`)
check((await heroSrc(page)).startsWith('blob:'), 'hero image comes from device storage (blob: URL)')
await sleep(500)
const urls = await cachedUrls(page)
check(urls.includes(img('eks-v2.svg')) && urls.every((u) => u.startsWith('https://remote.test/images/')), `relative paths resolved against the source; all ${urls.length} images stored`)
await page.close()

// A2. restart while the remote is unreachable -> stored v2, images from storage
remote.down = true
const eksHits = remote.hits[img('eks-v2.svg')]
page = await open(ctx, q())
check((await activeName(page)) === 'Es Kopi Susu Spesial', 'restart without network: stored v2 shown immediately')
check((await heroSrc(page)).startsWith('blob:') && remote.hits[img('eks-v2.svg')] === eksHits, 'image served from storage (no new download)')
s = await waitFor(page, (st) => st.state !== 'memeriksa' && st.state !== 'belum')
check(s.state === 'gagal' && s.version === 2, `failed check keeps v2 (state ${s.state}: ${s.detail})`)

// A3. offline, then the connection returns -> automatic check
await ctx.setOffline(true)
await syncNow(page)
s = await status(page)
check(s.state === 'offline', `offline -> state "${s.state}"`)
remote.down = false
const before = s.checks
await ctx.setOffline(false)
s = await waitFor(page, (st) => st.checks > before && st.state === 'terbaru')
check(s.checks > before && s.state === 'terbaru' && s.lastReason === 'online', `back online -> checks again (${s.lastReason}, ${s.state})`)

// A4. invalid update -> rejected, last good copy kept
const bad = v2()
bad.version = 3
bad.data.products[1].id = bad.data.products[0].id
bad.data.products[2].promo = { price: 999999 }
remote.doc = bad
await syncNow(page)
s = await status(page)
check(s.state === 'ditolak' && s.rejected && s.rejected.version === 3 && s.pendingVersion === null, `invalid v3 rejected (${s.rejected && s.rejected.errors.length} errors)`)
check(!!s.rejected && /dipakai dua kali/.test(s.rejected.errors.join()), `rejection reasons in Indonesian ("${s.rejected && s.rejected.errors[0]}")`)
await sleep(3600)
check((await status(page)).version === 2 && (await activeName(page)) === 'Es Kopi Susu Spesial', 'idle reset after rejection: still v2')
await page.close()
page = await open(ctx, q())
check((await activeName(page)) === 'Es Kopi Susu Spesial' && (await status(page)).version === 2, 'restart after rejection: still v2')

// A5. interrupted image download -> nothing pending; the retry fetches only what is missing
const v4 = v2()
v4.version = 4
v4.data.products.find((p) => p.id === 'americano').image = path('americano-v4.svg')
v4.data.products.find((p) => p.id === 'cappuccino').image = path('cappuccino-v4.svg')
remote.doc = v4
remote.failImages.add('cappuccino-v4.svg')
await syncNow(page)
s = await status(page)
check(s.state === 'gagal' && s.pendingVersion === null && s.version === 2, `interrupted download: no pending version, still v2 (${s.detail})`)
remote.failImages.clear()
await syncNow(page)
s = await status(page)
check(s.state === 'siap' && s.pendingVersion === 4, `retry completes v4 (state ${s.state})`)
check(remote.hits[img('americano-v4.svg')] === 1 && remote.hits[img('cappuccino-v4.svg')] === 2, `retry only fetched the missing image (americano ${remote.hits[img('americano-v4.svg')]}x, cappuccino ${remote.hits[img('cappuccino-v4.svg')]}x)`)

// A6. a downloaded version not yet applied is used at the next launch
await page.close()
remote.down = true
page = await open(ctx, q())
s = await status(page)
check(s.version === 4 && s.pendingVersion === null, `pending v4 applied at the next launch (v${s.version})`)

// A7. next version drops an image -> it is removed from the image cache after applying
const v5 = clone(v4)
v5.version = 5
v5.data.products.find((p) => p.id === 'americano').image = 'images/americano.svg'
remote.down = false
remote.doc = v5
await syncNow(page)
await sleep(3600)
await sleep(500)
const after = await cachedUrls(page)
check((await status(page)).version === 5 && !after.includes(img('americano-v4.svg')) && after.includes(img('cappuccino-v4.svg')), `unused image removed after applying v5 (${after.length} stored)`)

// A8. an absolute image URL is rejected (data must stay portable between projects)
const v6 = clone(v5)
v6.version = 6
v6.data.products[0].image = 'https://abcd.supabase.co/storage/v1/object/public/menu-images/images/x.webp'
remote.doc = v6
await syncNow(page)
s = await status(page)
check(s.state === 'ditolak' && /bukan alamat web/.test(s.rejected.errors.join()), `absolute image URL rejected (${s.rejected && s.rejected.errors[0]})`)
await page.close()
await ctx.close()

// A9. the tablet moves to another source (new Supabase project): same version number, but it
// re-downloads from the new source and switches at the idle reset
{
  const c = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true })
  const r = makeRemote()
  await r.install(c)
  await c.route('https://new-project.test/**', (route) => {
    const url = route.request().url()
    r.hits[url] = (r.hits[url] || 0) + 1
    if (url.endsWith('menu.json')) {
      const d = v2()
      d.data.products[0].name = 'Dari Proyek Baru'
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(d) })
    }
    return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg('#2e7155') })
  })
  r.doc = v2()
  let p = await open(c, q())
  await waitFor(p, (st) => st.pendingVersion === 2)
  await sleep(3600)
  await p.close()
  p = await open(c, `?remote=${encodeURIComponent('https://new-project.test/menu.json')}&idle=3`)
  check((await activeName(p)) === 'Es Kopi Susu Spesial', 'after the move: old copy still shown (works offline)')
  const st = await waitFor(p, (x) => x.pendingVersion === 2)
  await sleep(3600)
  check(st.pendingVersion === 2 && (await activeName(p)) === 'Dari Proyek Baru', 'same version number from the new source is downloaded and applied at idle')
  check((await heroSrc(p)).startsWith('blob:') && (r.hits['https://new-project.test/images/eks-v2.svg'] || 0) === 1, 'images re-downloaded from the new source')
  await c.close()
}

// ======================================================================================
// B. Branch: products hidden in "cabang-dua" (Americano + every snack)
{
  const c = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true })
  const r = makeRemote()
  await r.install(c)
  r.doc = v2()
  let p = await open(c, q('&branch=cabang-dua'))
  await waitFor(p, (st) => st.pendingVersion === 2)
  await sleep(3600)
  const st = await status(p)
  check(st.branch === 'cabang-dua' && st.version === 2, `branch stored: ${st.branch}, v${st.version}`)
  let names = await railNames(p)
  check(!names.includes('Americano') && names.includes('Kopi Tubruk'), `Kopi rail without Americano (${names.join(', ')})`)
  check((await pills(p)).join() === 'Kopi,Non-kopi', `category with only hidden products disappears (${(await pills(p)).join(', ')})`)
  const recs = await p.$$eval('.rec__name', (els) => els.map((e) => e.textContent.trim()))
  check(!recs.includes('Pisang Goreng') && !recs.includes('Roti Bakar'), `recommendations skip hidden products (${recs.join(', ')})`)
  await p.close()
  p = await open(c, q()) // installed app starts without ?branch
  names = await railNames(p)
  check((await status(p)).branch === 'cabang-dua' && !names.includes('Americano'), 'next launch without ?branch keeps the branch')
  await p.close()
  p = await open(c, q('&branch=')) // empty clears it
  check((await status(p)).branch === null && (await railNames(p)).includes('Americano'), '?branch= (empty) clears it: all products')
  await c.close()
}

// ======================================================================================
// C. Scheduled check (dev-only ?sync=2 = every 2 s instead of 30 min) only while idle
{
  const c = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true })
  const r = makeRemote()
  await r.install(c)
  r.doc = v2()
  const p = await open(c, q('&sync=2'))
  await waitFor(p, (st) => st.pendingVersion === 2)
  let st = await status(p)
  const n0 = st.checks
  await sleep(4500)
  st = await status(p)
  check(st.checks >= n0 + 2 && st.lastReason === 'jadwal', `idle: scheduled checks run (${st.checks - n0} in 4.5 s)`)
  await p.tap('.pill.is-active')
  const n1 = (await status(p)).checks
  await busy(p, 2800) // < idle timeout between taps, so no idle reset
  const n2 = (await status(p)).checks
  check(n2 === n1, `while a guest browses, the scheduled check waits (${n2 - n1} checks)`)
  await sleep(3500)
  check((await status(p)).checks > n2, 'deferred check runs at the idle reset')
  await c.close()
}

// D. No remote configured -> sync off, bundled menu
{
  const c = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const p = await open(c, '')
  const st = await status(p)
  if (st.remote === 'supabase') console.log('SKIP  no-remote check (.env.local configures Supabase)')
  else check(st.state === 'nonaktif' && st.source === 'bawaan', `no remote configured: ${st.state}, ${st.source}`)
  await c.close()
}

await browser.close()
console.log(problems.length ? `\n${problems.length} problem(s):\n- ${problems.join('\n- ')}` : '\nAll sync checks passed.')
process.exit(problems.length ? 1 : 0)
