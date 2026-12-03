// End-to-end test of the /admin page in a real browser, against the LOCAL Supabase stack only
// (supabase start). Also saves the admin screenshots. Usage:
//   node scripts/admin-e2e.mjs [outDir]          (default screenshots/admin)
// Steps: db reset + seed -> Vite dev server on :5175 with the local keys -> a non-owner login
// (friendly message) -> the owner edits, uploads a cut-out (and a photo through the Safari
// WebAssembly encoder path), previews, publishes, rolls back, reorders, cleans up, logs out.
// Checks what tablets get through the REST API at each step. The "Kembali" round trip of
// Pratinjau runs in Chrome AND WebKit (Safari's engine), portrait and landscape.
import { createClient } from '@supabase/supabase-js'
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, webkit } from 'playwright-core'
import sharp from 'sharp'

const outDir = process.argv[2] || 'screenshots/admin'
mkdirSync(outDir, { recursive: true })
const problems = []
const check = (ok, msg) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`)
  if (!ok) problems.push(msg)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const sh = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })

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
const OWNER = 'owner@example.test'
const INTRUDER = 'intruder@example.test'
const PASSWORD = 'test-password-123'
const work = mkdtempSync(join(tmpdir(), 'kb-admin-'))
const envFile = join(work, '.env.test')
writeFileSync(envFile, `VITE_SUPABASE_URL=${url}\nVITE_SUPABASE_PUBLISHABLE_KEY=${publishable}\nSUPABASE_SECRET_KEY=${secret}\nOWNER_EMAIL=${OWNER}\n`)
const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })

console.log('# setup: db reset, seed, users')
sh('supabase', ['db', 'reset', '--local', '--no-seed'])
for (let i = 0; i < 40; i++) {
  if (!(await admin.from('menu_versions').select('version', { head: true })).error) break
  await sleep(500)
}
sh('node', ['scripts/seed.mjs', '--env', envFile, '--branches', 'cabang-satu:Cabang Satu,cabang-dua:Cabang Dua'])
for (const email of [OWNER, INTRUDER]) {
  const { data } = await admin.auth.admin.listUsers()
  for (const u of data.users) if (u.email === email) await admin.auth.admin.deleteUser(u.id)
  const { error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true })
  if (error) throw error
}
const latestForTablets = async () => {
  const res = await fetch(`${url}/rest/v1/menu_versions?select=version,data&published=eq.true&order=version.desc&limit=1`, { headers: { apikey: publishable } })
  return (await res.json())[0]
}
const draftRow = async () => (await admin.from('menu_draft').select('data').eq('id', 1)).data[0].data
const publicPhoto = async (path) => Buffer.from(await (await fetch(`${url}/storage/v1/object/public/menu-images/${path}`)).arrayBuffer())

// test photos: a cut-out (transparent, subject off-centre with wide empty borders) and a photo
const cutoutPng = join(work, 'cutout.png')
await sharp({ create: { width: 2400, height: 1800, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1400"><circle cx="700" cy="700" r="700" fill="#7a4a24"/><rect x="500" y="300" width="400" height="600" fill="#f3e2c0"/></svg>'), left: 700, top: 300 }])
  .png()
  .toFile(cutoutPng)
const photoJpg = join(work, 'photo.jpg')
await sharp({ create: { width: 1600, height: 1000, channels: 3, background: { r: 60, g: 110, b: 80 } } })
  .composite([{ input: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><circle cx="300" cy="300" r="280" fill="#e9d6a8"/></svg>'), left: 500, top: 200 }])
  .jpeg({ quality: 90 })
  .toFile(photoJpg)

// ---------------------------------------------------------------- dev server
const PORT = 5175
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(PORT), '--strictPort', '--bypass-lock'], {
  env: { ...process.env, VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: publishable },
  stdio: 'ignore',
})
const base = `http://localhost:${PORT}`
let browser
try {
  for (let i = 0; i < 80; i++) {
    if (await fetch(`${base}/admin/`).then((r) => r.ok, () => false)) break
    await sleep(250)
  }
  browser = await chromium.launch({ channel: 'chrome' })
  const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
  const ctx = await browser.newContext({ ...phone, colorScheme: 'light', reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && problems.push(`console: ${m.text()}`))
  const shot = (name, opts = {}) => page.screenshot({ path: `${outDir}/phone-light-${name}.png`, ...opts })
  // One full autosave cycle after an edit: "Menyimpan…" then "Tersimpan".
  const saved = async () => {
    await page.waitForSelector('.save--pending, .save--saving', { timeout: 30000 })
    await page.waitForSelector('.save--saved', { timeout: 15000 })
  }
  const login = async (email) => {
    await page.fill('input[type=email]', email)
    await page.fill('input[autocomplete=current-password]', PASSWORD)
    await page.click('button[type=submit]')
  }

  // ---------------------------------------------------------- page basics
  console.log('\n# page basics')
  const html = await (await fetch(`${base}/admin/`)).text()
  check(/<meta name="robots" content="noindex, nofollow"/.test(html), 'noindex meta on /admin/')
  await page.goto(`${base}/`)
  await page.waitForSelector('.slide.is-active .slide__name')
  check((await page.$$('a[href*="admin"]')).length === 0 && !(await page.content()).includes('/admin'), 'tablet menu has no link to /admin')

  // ---------------------------------------------------------- non-owner
  console.log('\n# a logged-in account that is not the owner')
  await page.goto(`${base}/admin/`)
  await page.waitForSelector('input[type=email]')
  await page.evaluate(() => document.fonts.ready)
  await shot('01-login')
  await page.fill('input[type=email]', OWNER)
  await page.fill('input[autocomplete=current-password]', 'wrong-password')
  await page.click('button[type=submit]')
  await page.waitForSelector('.notice--error')
  check((await page.textContent('.notice--error')).includes('E-mail atau kata sandi salah'), 'wrong password: Indonesian message')
  await login(INTRUDER)
  await page.waitForSelector('text=Belum ada akses')
  check((await page.textContent('.gate')).includes(INTRUDER) && !(await page.$('.nav')), 'non-owner sees a friendly message, no editor')
  await shot('02-bukan-pemilik')
  await page.click('text=Keluar')
  await page.waitForSelector('input[type=email]')

  // ---------------------------------------------------------- owner: list + edit + autosave
  console.log('\n# the owner edits the draft')
  await login(OWNER)
  await page.waitForSelector('.item__name')
  check((await page.$$eval('.item__name', (e) => e.length)) === 15, 'product list shows all 15 products')
  await shot('03-produk')
  await page.click('text=Es Kopi Susu')
  await page.waitForSelector('text=Harga normal')
  await page.getByLabel('Harga normal', { exact: true }).fill('20.000')
  check((await page.textContent('.price-input__rb')) === '20rb', 'price input accepts "20.000" and shows 20rb')
  await page.getByText('Tampil di Cabang Dua').click()
  await page.getByText('Sajian panas').click()
  await saved()
  let d = await draftRow()
  let p = d.products.find((x) => x.id === 'es-kopi-susu')
  check(p.price === 20000 && p.hot === true && p.hiddenInBranches.join() === 'cabang-dua', 'edits are saved to the draft automatically')
  await page.reload()
  await page.waitForSelector('text=Harga normal')
  check(!(await page.$('input[type=email]')) && (await page.getByLabel('Harga normal', { exact: true }).inputValue()) === '20000', 'session kept after reload, saved value shown')

  // ---------------------------------------------------------- photos
  console.log('\n# photo upload')
  await page.setInputFiles('[data-testid=photo-input]', cutoutPng)
  await page.waitForSelector('.photo__info', { timeout: 30000 })
  check((await page.textContent('.photo__info')).includes('Latar transparan'), 'transparent PNG detected as a cut-out')
  await saved()
  d = await draftRow()
  p = d.products.find((x) => x.id === 'es-kopi-susu')
  check(/^images\/es-kopi-susu-[0-9a-f]{10}-hero\.webp$/.test(p.image) && p.thumb === p.image.replace('-hero', '-thumb') && p.imageType === 'cutout', `hashed relative paths in the draft (${p.image})`)
  const hero = await sharp(await publicPhoto(p.image)).metadata()
  const thumb = await sharp(await publicPhoto(p.thumb)).metadata()
  check(hero.format === 'webp' && hero.width === 1000 && hero.height === 1000 && hero.hasAlpha, `hero: WebP 1000x1000 with transparency (${hero.format} ${hero.width}x${hero.height} alpha=${hero.hasAlpha})`)
  check(thumb.format === 'webp' && thumb.width === 600 && thumb.hasAlpha, `thumb: WebP 600x600 (${thumb.width}x${thumb.height})`)
  const trimmed = await sharp(await publicPhoto(p.image)).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 10 }).toBuffer({ resolveWithObject: true })
  check(Math.abs(trimmed.info.width - 926) <= 12, `empty borders trimmed: subject fills ${trimmed.info.width}px of 1000 (4% margin each side)`)
  const firstHero = p.image
  await shot('04-produk-edit')
  await page.screenshot({ path: `${outDir}/phone-light-04b-produk-edit-penuh.png`, fullPage: true })

  // Same photo again -> same name (nothing new stored); a different photo -> a new name.
  await page.setInputFiles('[data-testid=photo-input]', cutoutPng)
  await page.waitForSelector('.photo__busy', { state: 'detached', timeout: 30000 })
  await saved()
  check((await draftRow()).products.find((x) => x.id === 'es-kopi-susu').image === firstHero, 'identical photo keeps the same hashed name')

  // A JPEG photo for another product through the Safari path: canvas.toBlob ignores WebP there.
  await page.goto(`${base}/admin/#/produk/kopi-v60`)
  await page.waitForSelector('text=Harga normal')
  await page.evaluate(() => {
    const orig = HTMLCanvasElement.prototype.toBlob
    HTMLCanvasElement.prototype.toBlob = function (cb, type, q) {
      return orig.call(this, cb, type === 'image/webp' ? 'image/png' : type, q)
    }
  })
  check(!(await page.$('.photo__info')), 'another product opens with a fresh photo editor')
  await page.setInputFiles('[data-testid=photo-input]', photoJpg)
  await page.waitForSelector('.photo__info, .photo .notice--error', { timeout: 60000 })
  if (await page.$('.photo .notice--error')) problems.push(`upload error: ${await page.textContent('.photo .notice--error')}`)
  await saved()
  d = await draftRow()
  const v60 = d.products.find((x) => x.id === 'kopi-v60')
  const v60hero = await sharp(await publicPhoto(v60.image)).metadata()
  check(v60.imageType === 'photo' && v60hero.format === 'webp' && v60hero.width === 1000 && v60hero.height === 1000, `JPEG -> square WebP photo via the WebAssembly encoder (Safari path): ${v60hero.format} ${v60hero.width}x${v60hero.height}`)
  await page.reload() // drop the toBlob patch

  // ---------------------------------------------------------- categories
  console.log('\n# categories')
  await page.goto(`${base}/admin/#/kategori`)
  await page.waitForSelector('text=Urutan di sini')
  await page.getByLabel('Naikkan Snack').click()
  await saved()
  check((await draftRow()).categories.map((c) => c.id).join() === 'kopi,snack,non-kopi', 'category reordered and saved')
  await shot('08-kategori')
  await page.getByLabel('Turunkan Snack').click()
  await saved()

  // ---------------------------------------------------------- preview
  console.log('\n# Pratinjau')
  await page.goto(`${base}/admin/#/pratinjau`)
  const frame = page.frameLocator('iframe')
  await frame.locator('.slide.is-active .slide__name').waitFor({ timeout: 20000 })
  const frameText = await frame.locator('body').innerText()
  check(frameText.includes('20rb') && (await frame.locator('html.is-preview').count()) === 1, 'preview shows the DRAFT (20rb) in the tablet layout, with the badge')
  await frame.locator('.pimg--hero img').first().waitFor()
  await sleep(600)
  await shot('05-pratinjau')
  await page.selectOption('.preview__bar select', 'cabang-dua')
  await sleep(1500)
  const railNames = await frame.locator('.rail').innerText()
  check(!railNames.includes('Es Kopi Susu'), 'preview as Cabang Dua hides the product hidden there')
  const tabletTab = await ctx.newPage()
  await tabletTab.goto(`${base}/`)
  await tabletTab.waitForSelector('.slide.is-active .slide__name')
  check(!(await tabletTab.$('html.is-preview')) && (await tabletTab.evaluate(() => localStorage.getItem('kb-branch'))) === null, 'normal menu unaffected by the preview (no badge, no stored branch)')
  await tabletTab.close()

  // ---------------------------------------------------------- publish
  console.log('\n# Terbitkan')
  await page.goto(`${base}/admin/#/terbitkan`)
  await page.waitForSelector('.ok-line', { timeout: 20000 })
  const changesText = await page.textContent('.changes')
  check(/harga 18rb → 20rb/.test(changesText) && /foto diganti/.test(changesText) && /disembunyikan di Cabang Dua/.test(changesText) && /Kopi V60/.test(changesText), 'change summary lists price, photo, branch and the second product')
  await page.fill('input[placeholder^="Misalnya: harga baru"]', 'Harga baru + foto')
  await shot('06-terbitkan')
  await page.click('text=Terbitkan ke tablet')
  await page.waitForSelector('.dialog')
  await page.click('text=Ya, terbitkan')
  await page.waitForSelector('text=Versi 2 sudah terbit', { timeout: 20000 })
  let tab = await latestForTablets()
  check(tab.version === 2 && tab.data.products[0].price === 20000 && tab.data.products[0].image === firstHero, 'tablets get version 2 with the new price and hashed photo')
  check((await admin.from('menu_versions').select('note').eq('version', 2)).data[0].note === 'Harga baru + foto', 'note stored with the version')
  await shot('06b-terbit')

  // invalid draft cannot be published
  await page.goto(`${base}/admin/#/produk/es-kopi-susu`)
  await page.waitForSelector('text=Harga normal')
  await page.getByLabel('Harga normal', { exact: true }).fill('')
  await saved()
  await page.goto(`${base}/admin/#/terbitkan`)
  await page.waitForSelector('.issue-line')
  check((await page.textContent('.issues')).includes('harga harus angka rupiah bulat') && (await page.isDisabled('text=Terbitkan ke tablet')), 'a draft with an error cannot be published (Indonesian message, button disabled)')
  await page.goto(`${base}/admin/#/produk/es-kopi-susu`)
  await page.getByLabel('Harga normal', { exact: true }).fill('20000')
  await saved()

  // ---------------------------------------------------------- history + rollback
  console.log('\n# Riwayat + rollback')
  await page.goto(`${base}/admin/#/riwayat`)
  await page.waitForSelector('.version')
  check((await page.textContent('.version.is-live')).includes('Versi 2'), 'version 2 marked as live')
  await page.locator('.version').nth(0).getByText('Perubahan').click()
  await page.waitForSelector('.version__changes .changes')
  await shot('07-riwayat')
  await page.locator('.version').nth(1).getByText('Terbitkan lagi').click()
  await page.waitForSelector('text=Yang berubah di tablet')
  await page.click('text=Ya, terbitkan lagi')
  await page.waitForSelector('text=terbit lagi sebagai versi 3')
  tab = await latestForTablets()
  check(tab.version === 3 && tab.data.products[0].price === 18000, 'rollback: tablets get version 3 = the data of version 1')
  check((await draftRow()).products[0].price === 20000, 'rollback leaves the draft alone')

  // ---------------------------------------------------------- more: cleanup + logout
  console.log('\n# Lainnya')
  await page.goto(`${base}/admin/#/lainnya`)
  await page.click('text=Periksa foto')
  await page.waitForSelector('text=Semua foto di penyimpanan masih terpakai', { timeout: 15000 })
  check(true, 'photo check: everything in use (recent uploads are kept)')
  await shot('09-lainnya')
  const storage = await ctx.storageState()

  // ---------------------------------------------------------- Pratinjau -> Kembali
  const versionCount = async () => (await admin.from('menu_versions').select('version', { count: 'exact', head: true })).count
  const draftStamp = async () => (await admin.from('menu_draft').select('updated_at').eq('id', 1)).data[0].updated_at
  const apiHost = new URL(url).host

  async function previewBackChecks(engine, name, viewport) {
    const label = `${name} ${viewport.width > viewport.height ? 'landscape' : 'portrait'}`
    console.log(`\n# Pratinjau -> Kembali (${label})`)
    const b = engine === chromium ? browser : await engine.launch()
    const c = await b.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true, storageState: storage, reducedMotion: 'reduce' })
    const pg = await c.newPage()
    pg.on('pageerror', (e) => problems.push(`pageerror (${label}): ${e.message}`))
    const hash = () => pg.evaluate(() => decodeURIComponent(location.hash))
    const editorShown = async (id) =>
      (await pg.locator('.preview').count()) === 0 && (await pg.locator('.topbar').isVisible()) && (await hash()) === `#/produk/${id}` && (await pg.getByLabel('Harga normal', { exact: true }).isVisible())
    const versionsBefore = await versionCount()
    try {
      // 1. unsaved edit + scroll position survive the round trip, no page reload
      await pg.goto(`${base}/admin/#/produk/es-kopi-susu`)
      await pg.waitForSelector('text=Harga normal')
      const nameInput = pg.getByLabel('Nama', { exact: true })
      const original = await nameInput.inputValue()
      await pg.evaluate(() => (window.__noReload = true))
      await nameInput.fill(`${original} Spesial`) // (scrolls the field into view)
      await pg.getByText('Harga normal', { exact: true }).scrollIntoViewIfNeeded()
      const y = await pg.evaluate(() => window.scrollY)
      await pg.tap('.topbar >> text=Pratinjau') // within the 0.8 s autosave delay: still unsaved
      await pg.waitForSelector('.preview iframe')
      check((await hash()) === '#/pratinjau?kembali=produk/es-kopi-susu', `${label}: preview URL remembers the editor screen (${await hash()})`)
      await pg.frameLocator('.preview iframe').locator(`text=${original} Spesial`).first().waitFor({ timeout: 15000 })
      check((await pg.frameLocator('.preview iframe').locator('[data-testid=preview-back-tab]').count()) === 0, `${label}: preview shows the unsaved edit; no extra back button inside the frame`)
      await pg.tap('[data-testid=preview-back]')
      await pg.waitForSelector('.preview', { state: 'detached', timeout: 5000 })
      const y2 = await pg.evaluate(() => window.scrollY)
      check(await editorShown('es-kopi-susu'), `${label}: Kembali -> editor of the same product (${await hash()})`)
      check((await nameInput.inputValue()) === `${original} Spesial` && (await pg.evaluate(() => window.__noReload === true)), `${label}: unsaved edit still there, page not reloaded`)
      check(Math.abs(y2 - y) <= 30, `${label}: same scroll position (${y} -> ${y2})`)
      await pg.waitForSelector('.save--saved', { timeout: 15000 })
      check((await draftRow()).products.find((x) => x.id === 'es-kopi-susu').name === `${original} Spesial`, `${label}: the edit is autosaved as usual`)
      await nameInput.fill(original)
      await pg.waitForSelector('.save--pending, .save--saving')
      await pg.waitForSelector('.save--saved', { timeout: 15000 })

      // From here on, nothing may write the draft.
      const stamp = await draftStamp()

      // 2. reload of the preview, then Kembali
      await pg.tap('.topbar >> text=Pratinjau')
      await pg.waitForSelector('.preview iframe')
      await pg.reload()
      await pg.frameLocator('.preview iframe').locator('.slide.is-active .slide__name').waitFor({ timeout: 20000 })
      await pg.tap('[data-testid=preview-back]')
      await pg.waitForSelector('.preview', { state: 'detached', timeout: 5000 })
      check((await editorShown('es-kopi-susu')) && (await nameInput.inputValue()) === original, `${label}: after reloading the preview, Kembali -> same product, draft intact`)

      // 3. no history at all: the preview URL opened directly in a fresh tab
      const fresh = await c.newPage()
      await fresh.goto(`${base}/admin/#/pratinjau?kembali=${encodeURIComponent('produk/kopi-v60')}`)
      await fresh.waitForSelector('.preview iframe')
      const histLen = await fresh.evaluate(() => history.length)
      await fresh.tap('[data-testid=preview-back]')
      await fresh.waitForSelector('.preview', { state: 'detached', timeout: 5000 })
      await fresh.waitForSelector('text=Harga normal')
      const direct = await fresh.evaluate(() => [decodeURIComponent(location.hash), document.querySelectorAll('.preview').length].join(' '))
      check(direct === '#/produk/kopi-v60 0', `${label}: opened directly (history.length ${histLen}), Kembali -> editor (${direct})`)
      await fresh.goto(`${base}/admin/#/pratinjau`)
      await fresh.waitForSelector('.preview iframe')
      await fresh.tap('[data-testid=preview-back]')
      await fresh.waitForSelector('.preview', { state: 'detached', timeout: 5000 })
      check((await fresh.evaluate(() => location.hash)) === '#/produk', `${label}: preview without a return address, Kembali -> product list`)
      await fresh.close()

      // 4. "Tab baru": the tablet page in its own tab, with its own way back
      await pg.tap('.topbar >> text=Pratinjau')
      await pg.waitForSelector('.preview iframe')
      const [tab] = await Promise.all([c.waitForEvent('page'), pg.click('[data-testid=preview-new-tab]')])
      // API calls (data/auth) from the preview page; photos from the public bucket are fine.
      const apiCalls = []
      const onReq = (r) => {
        const u = new URL(r.url())
        if (u.host === apiHost && !u.pathname.startsWith('/storage/v1/object/public/')) apiCalls.push(`${r.method()} ${u.pathname}`)
      }
      tab.on('request', onReq)
      await tab.waitForSelector('[data-testid=preview-back-tab]', { timeout: 20000 })
      check((await tab.locator('html.is-preview').count()) === 1, `${label}: new tab shows the draft preview with a "Kembali ke pengelola menu" button`)
      await tab.waitForLoadState('networkidle')
      tab.off('request', onReq)
      await tab.tap('[data-testid=preview-back-tab]')
      await tab.waitForSelector('text=Harga normal', { timeout: 20000 })
      check((await tab.evaluate(() => decodeURIComponent(location.pathname + location.hash))) === '/admin/#/produk/es-kopi-susu', `${label}: new tab -> admin editor of the same product`)
      check(apiCalls.length === 0, `${label}: the preview page made no Supabase data/auth requests (${apiCalls.join(', ') || 'none'})`)
      await tab.close()
      await pg.tap('[data-testid=preview-back]')
      await pg.waitForSelector('.preview', { state: 'detached', timeout: 5000 })

      // 5. the preview never published anything or changed the draft
      check((await versionCount()) === versionsBefore, `${label}: no version published by the preview`)
      check((await draftStamp()) === stamp, `${label}: draft not written by the preview`)
    } finally {
      await c.close()
      if (b !== browser) await b.close()
    }
  }
  for (const [engine, name] of [[chromium, 'Chrome'], [webkit, 'WebKit/Safari']])
    for (const viewport of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) await previewBackChecks(engine, name, viewport)

  // ---------------------------------------------------------- more screenshots
  console.log('\n# screenshots')
  const shots = async (opts, prefix, list) => {
    const c = await browser.newContext({ ...opts, storageState: storage, reducedMotion: 'reduce' })
    const pg = await c.newPage()
    pg.on('pageerror', (e) => problems.push(`pageerror (${prefix}): ${e.message}`))
    for (const [name, hash, wait] of list) {
      await pg.goto(`${base}/admin/${hash}`)
      await pg.waitForSelector(wait, { timeout: 20000 })
      await pg.evaluate(() => document.fonts.ready)
      if (hash === '#/pratinjau') {
        await pg.frameLocator('iframe').locator('.pimg--hero img').first().waitFor()
        await sleep(800)
      } else await sleep(300)
      await pg.screenshot({ path: `${outDir}/${prefix}-${name}.png` })
    }
    // no horizontal scroll at this width
    const over = await pg.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
    check(!over, `${prefix}: no horizontal page scroll`)
    await c.close()
  }
  await shots({ ...phone, colorScheme: 'dark' }, 'phone-dark', [
    ['03-produk', '#/produk', '.item__name'],
    ['04-produk-edit', '#/produk/es-kopi-susu', 'text=Harga normal'],
    ['06-terbitkan', '#/terbitkan', '.ok-line'],
  ])
  await shots({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: 'light' }, 'phone-landscape', [['05-pratinjau', '#/pratinjau', 'iframe']])
  await shots({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: 'light' }, 'laptop-light', [
    ['03-produk', '#/produk', '.item__name'],
    ['04-produk-edit', '#/produk/es-kopi-susu', 'text=Harga normal'],
    ['06-terbitkan', '#/terbitkan', '.ok-line'],
    ['07-riwayat', '#/riwayat', '.version'],
    ['05-pratinjau', '#/pratinjau', 'iframe'],
  ])
  await shots({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: 'dark' }, 'laptop-dark', [['04-produk-edit', '#/produk/es-kopi-susu', 'text=Harga normal']])

  // ---------------------------------------------------------- logout (last: it ends the session)
  await page.getByRole('button', { name: 'Keluar', exact: true }).click()
  await page.locator('.dialog').getByRole('button', { name: 'Keluar', exact: true }).click()
  await page.waitForSelector('input[type=email]')
  check((await page.evaluate(() => localStorage.getItem('kb-admin-auth'))) === null, 'logout clears the stored session')
} finally {
  if (browser) await browser.close()
  vite.kill()
}

console.log(problems.length ? `\n${problems.length} problem(s):\n- ${problems.join('\n- ')}` : `\nAll admin checks passed. Screenshots in ${outDir}/`)
process.exit(problems.length ? 1 : 0)
