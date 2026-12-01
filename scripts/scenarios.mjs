// Interaction scenarios at 1280x800 (light theme), each checked and some saved as screenshots.
// Usage: node scripts/scenarios.mjs [url] [outDir]
// Layout "Concept A + carousel": top bar, rail, stage (hero), sheet, "Lihat semua" overlay.
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const url = process.argv[2] || 'http://localhost:5173/'
const outDir = process.argv[3] || 'screenshots'
mkdirSync(outDir, { recursive: true })

const MENU = JSON.parse(readFileSync(new URL('../src/data/menu.json', import.meta.url), 'utf8'))
const byName = (name) => MENU.products.find((p) => p.name === name)
const W = 1280
const H = 800
const browser = await chromium.launch({ channel: 'chrome' })
const problems = []
const check = (ok, msg) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`)
  if (!ok) problems.push(msg)
}

async function open(path = '') {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1.5, hasTouch: true })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
  await page.goto(url + path, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  return { ctx, page }
}
const rect = (page, sel) => page.$eval(sel, (el) => el.getBoundingClientRect().toJSON())
const texts = (page, sel) => page.$$eval(sel, (els) => els.map((e) => e.textContent.trim()))
const text = (page, sel) => page.$eval(sel, (e) => e.textContent.trim()).catch(() => null)
const railNames = (page) => texts(page, '.rail__name')
const railTap = (page, name) => page.locator('.rail__item', { hasText: name }).first().tap()
const heroPrice = (page) => text(page, '.slide.is-active .price__now')

/** Every place that shows "the selected product" must agree. */
async function sync(page) {
  return {
    stage: await text(page, '.slide.is-active .slide__name'),
    rail: await text(page, '.rail__item.is-selected .rail__name'),
    railVisible: await page
      .$eval('.rail__item.is-selected', (el) => {
        const r = el.getBoundingClientRect()
        const c = el.parentElement.getBoundingClientRect()
        return r.top >= c.top - 1 && r.bottom <= c.bottom + 1
      })
      .catch(() => false),
  }
}
const inSync = (s, name) => s.stage === name && s.rail === name && s.railVisible

// 1. Categories + rail selection
{
  const { ctx, page } = await open()
  let s = await sync(page)
  check(inSync(s, 'Es Kopi Susu'), `start: Es Kopi Susu selected in rail + stage (${JSON.stringify(s)})`)
  await page.tap('.pill:nth-child(3)')
  const names = await railNames(page)
  check(names.join() === 'Pisang Goreng,Roti Bakar,Singkong Goreng,Kentang Goreng', `Snack -> rail ${names.join(', ')}`)
  await railTap(page, 'Singkong Goreng')
  s = await sync(page)
  check(inSync(s, 'Singkong Goreng'), `tap rail item -> stage + rail on Singkong Goreng`)
  const desc = await text(page, '.sheet__long')
  check(!!desc && desc.indexOf('Singkong') === 0, 'sheet shows the selected product description')
  await page.waitForTimeout(450) // let fade-ins finish
  await page.screenshot({ path: `${outDir}/a1-snack.png` })
  await ctx.close()
}

// 2. Search: icon expands the field, filters rail + stage, x clears and closes
{
  const { ctx, page } = await open()
  await page.tap('.icon-btn[aria-label="Cari menu"]')
  const focused = await page.evaluate(() => document.activeElement && document.activeElement.className)
  check(focused === 'search__input', 'search icon opens the field and focuses it')
  await page.keyboard.type('teh')
  const names = await railNames(page)
  check(names.join() === 'Teh Tarik,Es Teh Lemon', `search "teh" -> rail ${names.join(', ')}`)
  await page.waitForTimeout(400)
  check(Number(await page.$eval('.pills', (e) => getComputedStyle(e).opacity)) === 0, 'pills hidden while searching')
  let s = await sync(page)
  check(inSync(s, 'Teh Tarik'), 'stage follows the first result')
  await railTap(page, 'Es Teh Lemon')
  await page.waitForTimeout(450) // let fade-ins finish
  await page.screenshot({ path: `${outDir}/a2-search.png` })
  await page.tap('.search__clear')
  await page.waitForTimeout(400)
  const stillOpen = await page.$eval('.topbar__mid', (e) => e.classList.contains('is-searching'))
  const pill = await text(page, '.pill.is-active')
  s = await sync(page)
  check(!stillOpen && pill === 'Non-kopi' && inSync(s, 'Es Teh Lemon'), `x closes search -> ${pill}, still Es Teh Lemon`)
  await ctx.close()
}

// 3. Empty search
{
  const { ctx, page } = await open()
  await page.tap('.icon-btn[aria-label="Cari menu"]')
  await page.keyboard.type('pizza')
  check(!!(await page.$('.rail__empty')), 'search "pizza" shows the rail empty note')
  await page.waitForTimeout(500) // old layer fades out
  const title = await text(page, '.stage__empty-title')
  const visibleSlides = await page.$$eval('.stage__layer:not(.is-leaving) .slide:not(.is-hidden)', (e) => e.length)
  const sheetDetails = await page.$('.sheet__content')
  check(title === 'Menu “pizza” belum ada di sini' && visibleSlides === 0 && !sheetDetails, `stage shows the empty state, no product, no sheet details ("${title}")`)
  await page.screenshot({ path: `${outDir}/a3-empty.png` })
  await page.tap('.stage__empty-btn')
  check((await railNames(page)).length === 6 && !!(await page.$('.sheet__content')), '"Hapus pencarian" restores the list and the sheet')
  await ctx.close()
}

// 4. On-screen keyboard (older-engine mode: the window shrinks while the input is focused)
{
  const { ctx, page } = await open()
  const parts = ['.topbar', '.rail', '.stage', '.sheet']
  const before = {}
  for (const p of parts) before[p] = await rect(page, p)
  await page.tap('.icon-btn[aria-label="Cari menu"]')
  const KB = 360
  await page.setViewportSize({ width: W, height: H - KB })
  await page.waitForTimeout(900)
  await page.keyboard.type('kopi')
  await page.waitForTimeout(300)
  for (const p of parts) {
    const a = await rect(page, p)
    const b = before[p]
    check(Math.abs(a.top - b.top) < 1 && Math.abs(a.height - b.height) < 1 && Math.abs(a.width - b.width) < 1, `keyboard open: ${p} did not move or resize`)
  }
  const field = await rect(page, '.search__box')
  check(field.top >= 0 && field.bottom <= H - KB, `search field visible above keyboard (${Math.round(field.top)}-${Math.round(field.bottom)})`)
  const scrolled = await page.evaluate(() =>
    [document.documentElement, document.body, document.getElementById('root'), document.querySelector('.app'), document.querySelector('.app__body')].map((e) => e.scrollTop),
  )
  check(scrolled.every((v) => v === 0), `no container scrolled by the browser (${scrolled.join(',')})`)
  await page.waitForTimeout(450) // let fade-ins finish
  await page.screenshot({ path: `${outDir}/a4-keyboard.png` })
  await page.evaluate(() => document.activeElement.blur())
  await page.setViewportSize({ width: W, height: H })
  await page.waitForTimeout(900)
  const appH = await page.$eval('.app', (e) => e.getBoundingClientRect().height)
  check(appH === H, `keyboard closed: app height back to ${appH}`)
  await ctx.close()
}

// 5. "Lihat semua" overlay
{
  const { ctx, page } = await open()
  await page.tap('.icon-btn--label')
  await page.waitForTimeout(400)
  const cards = await page.$$('.overlay .card')
  check(cards.length === 15, `overlay shows all ${cards.length} products`)
  await page.waitForTimeout(450) // let fade-ins finish
  await page.screenshot({ path: `${outDir}/a5-overlay.png` })
  await page.locator('.overlay .card', { hasText: 'Kentang Goreng' }).tap()
  await page.waitForTimeout(400)
  const openNow = await page.$eval('.overlay', (e) => e.classList.contains('is-open'))
  const s = await sync(page)
  const pill = await text(page, '.pill.is-active')
  check(!openNow && pill === 'Snack' && inSync(s, 'Kentang Goreng'), `tap card -> overlay closes, Snack, Kentang Goreng (rail visible: ${s.railVisible})`)
  await ctx.close()
}

// 6. DEALS
{
  const { ctx, page } = await open()
  await page.tap('.deals')
  let names = await railNames(page)
  const pills = await page.$$('.pill.is-active')
  check(names.join() === 'Es Kopi Susu,Teh Tarik,Pisang Goreng' && pills.length === 0, `DEALS -> rail ${names.join(', ')}, no pill active`)
  check(await page.$eval('.deals', (e) => e.classList.contains('is-active')), 'DEALS shows as active')
  await railTap(page, 'Teh Tarik')
  const was = await text(page, '.slide.is-active .price__was')
  check((await heroPrice(page)) === '12,5rb' && was === '15rb', `promo price 12,5rb with 15rb struck (${await heroPrice(page)} / ${was})`)
  await page.waitForTimeout(450) // let fade-ins finish
  await page.screenshot({ path: `${outDir}/a6-deals.png` })
  await page.tap('.deals')
  const pill = await text(page, '.pill.is-active')
  names = await railNames(page)
  check(pill === 'Non-kopi' && names.indexOf('Teh Tarik') !== -1, `DEALS again -> back to ${pill}, Teh Tarik kept`)
  await ctx.close()
}

// 7. Options price preview + reset, recommendation
{
  const { ctx, page } = await open()
  const chip = (label) => page.locator('.chip', { hasText: label }).first()
  await chip('Besar').tap()
  await chip('Extra Shot').tap()
  await chip('Sirup Karamel').tap()
  await page.waitForTimeout(500)
  const was = await text(page, '.slide.is-active .price__was')
  check((await heroPrice(page)) === '27rb' && was === '30rb', `options -> ${await heroPrice(page)} (normal ${was})`)
  for (let i = 0; i < 4; i++) {
    await chip('Kecil').tap()
    await chip('Besar').tap()
  }
  await chip('Kecil').tap()
  await page.waitForTimeout(600)
  const op = await page.$eval('.slide.is-active .price-anim', (e) => getComputedStyle(e).opacity)
  check((await heroPrice(page)) === '23rb' && op === '1', `rapid size taps -> 23rb, visible (opacity ${op})`)
  await page.locator('.rec', { hasText: 'Roti Bakar' }).tap()
  await page.waitForTimeout(400)
  const s = await sync(page)
  const active = await texts(page, '.chip.is-active')
  check(inSync(s, 'Roti Bakar') && (await text(page, '.pill.is-active')) === 'Snack', 'recommendation -> Roti Bakar in Snack, rail in sync')
  check(active.join() === 'Cokelat' && (await heroPrice(page)) === '18rb', `new product -> options reset (${active.join()}), ${await heroPrice(page)}`)
  await ctx.close()
}

// ---------- Step 3b: carousel gestures ----------
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
/** Real touch events via CDP (Chrome turns them into pointer events too). */
async function swipe(cdp, { x = 900, y = 330, dx = -300, steps = 8, stepMs = 16, hold = 0 }) {
  const pt = (px) => [{ x: px, y, id: 1 }]
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x) })
  for (let i = 1; i <= steps; i++) {
    await wait(stepMs)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x + (dx * i) / steps) })
  }
  if (hold) await wait(hold)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}
/** Full state: stage, rail, sheet must name the same product; carousel must be settled. */
async function full(page) {
  const s = await sync(page)
  const sheet = await text(page, '.sheet__long')
  const dom = await page.evaluate(() => ({
    // visible slides in the current layer (prev, active, next); ±2 are mounted but hidden
    slides: document.querySelectorAll('.stage__layer:not(.is-leaving) .slide:not(.is-hidden)').length,
    leaving: document.querySelectorAll('.stage__layer.is-leaving').length,
    track: document.querySelector('.stage__track').style.transform,
  }))
  const p = byName(s.stage)
  return { ...s, sheetOk: !!p && sheet === p.longDescription, ...dom }
}
const settledIn = (f, name) => inSync(f, name) && f.sheetOk && f.slides === 3 && f.leaving === 0 && !f.track

// 8. Swipes, loop, threshold, velocity
{
  const { ctx, page } = await open()
  const cdp = await ctx.newCDPSession(page)
  await swipe(cdp, { dx: -320 })
  await wait(600)
  let f = await full(page)
  check(settledIn(f, 'Americano'), `swipe left -> Americano everywhere, 3 slides (${JSON.stringify(f)})`)
  await swipe(cdp, { dx: 320 })
  await swipe(cdp, { dx: 320 })
  await wait(600)
  f = await full(page)
  check(settledIn(f, 'Kopi V60'), `swipe right past the first -> loops to Kopi V60 (${f.stage})`)
  await swipe(cdp, { dx: -40, steps: 8, stepMs: 40 }) // short and slow
  await wait(600)
  f = await full(page)
  check(settledIn(f, 'Kopi V60'), `short slow drag -> no change, springs back (${f.stage}, track "${f.track}")`)
  await swipe(cdp, { dx: -70, steps: 3, stepMs: 10 }) // short but fast flick
  await wait(600)
  f = await full(page)
  check(settledIn(f, 'Es Kopi Susu'), `short fast flick -> next (loops to ${f.stage})`)
  await ctx.close()
}

// 9. Ghost click after a drag + neighbour taps
{
  const { ctx, page } = await open()
  const cdp = await ctx.newCDPSession(page)
  const sideBoxes = async () => {
    // visible neighbours only (±2 are mounted but hidden; far ones are display:none)
    const els = await page.$$('.stage__layer:not(.is-leaving) .slide.is-side:not(.is-hidden) .slide__visual')
    const boxes = await Promise.all(els.map((e) => e.evaluate((v) => v.getBoundingClientRect().toJSON())))
    return boxes.sort((a, b) => a.x - b.x)
  }
  const [left] = await sideBoxes()
  // Swipe LEFT starting on the LEFT neighbour (Kopi V60): must go next, not select that neighbour.
  await swipe(cdp, { x: left.x + left.width / 2, y: left.y + left.height / 2, dx: -300 })
  await wait(700)
  let f = await full(page)
  check(settledIn(f, 'Americano'), `swipe starting on a neighbour -> next only, no ghost click (${f.stage})`)
  const right = (await sideBoxes())[1]
  await page.touchscreen.tap(right.x + right.width / 2, right.y + right.height / 2)
  await wait(700)
  f = await full(page)
  check(settledIn(f, 'Kopi Tubruk'), `tap right neighbour -> Kopi Tubruk (${f.stage})`)
  await ctx.close()
}

// 10. Fast repeated swipes never desync (explicit requirement)
{
  const { ctx, page } = await open()
  const cdp = await ctx.newCDPSession(page)
  const kopi = MENU.products.filter((p) => p.categoryId === 'kopi').map((p) => p.name)
  for (let i = 0; i < 9; i++) await swipe(cdp, { dx: -260, steps: 4, stepMs: 8 })
  await wait(800)
  let f = await full(page)
  check(settledIn(f, kopi[9 % kopi.length]), `9 fast swipes -> ${kopi[9 % kopi.length]}; stage/rail/sheet agree, 3 slides (${JSON.stringify(f)})`)
  // Alternating directions, no waiting: 3 left, 4 right -> net -1
  for (const dx of [-260, -260, 260, -260, 260, 260, 260]) await swipe(cdp, { dx, steps: 3, stepMs: 8 })
  await wait(800)
  f = await full(page)
  const expect = kopi[(9 - 1 + kopi.length) % kopi.length]
  check(settledIn(f, expect), `7 alternating fast swipes -> ${expect} (${f.stage})`)
  // Swipes mixed with rail taps and a pill change
  await swipe(cdp, { dx: -260, steps: 3, stepMs: 8 })
  await railTap(page, 'Kopi Tubruk')
  await swipe(cdp, { dx: -260, steps: 3, stepMs: 8 })
  await swipe(cdp, { dx: -260, steps: 3, stepMs: 8 })
  await wait(800)
  f = await full(page)
  check(settledIn(f, 'Es Kopi Gula Aren'), `swipe, rail tap, 2 swipes -> Es Kopi Gula Aren (${f.stage})`)
  await page.tap('.pill:nth-child(3)')
  await swipe(cdp, { dx: 260, steps: 3, stepMs: 8 })
  await wait(800)
  f = await full(page)
  check(settledIn(f, 'Kentang Goreng'), `pill Snack then swipe right -> loops to Kentang Goreng (${f.stage})`)
  await ctx.close()
}

// 11. Far jump crossfades (no slide-through); steam; pauses
{
  const { ctx, page } = await open()
  const cdp = await ctx.newCDPSession(page)
  // Record every transform each slide element gets during a transition (fresh log each call).
  const recordSlides = () =>
    page.evaluate(() => {
    if (window.__slideObs) window.__slideObs.disconnect()
    const log = (window.__slideLog = [])
    const seen = new WeakMap()
    const rec = (el) => {
      if (!el.classList || !el.classList.contains('slide')) return
      if (!seen.has(el)) seen.set(el, log.push({ fadeIn: false, tfs: [] }) - 1)
      const entry = log[seen.get(el)]
      entry.tfs.push(el.style.transform)
      if (el.classList.contains('is-fade-in')) entry.fadeIn = true
    }
    document.querySelectorAll('.slide').forEach(rec)
    window.__slideObs = new MutationObserver((ms) =>
      ms.forEach((m) =>
        m.type === 'childList'
          ? m.addedNodes.forEach((node) => {
              rec(node)
              // a crossfade adds a whole new .stage__layer: record the slides inside it
              if (node.querySelectorAll) node.querySelectorAll('.slide').forEach(rec)
            })
          : rec(m.target),
      ),
    )
    window.__slideObs.observe(document.querySelector('.stage__track'), { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] })
  })
  await recordSlides()
  await railTap(page, 'Cappuccino') // index 0 -> 3: a far jump (0 -> 5 would be "previous", it loops)
  await wait(700)
  const log = await page.evaluate(() => window.__slideLog)
  const off = (tf) => {
    const m = /translate3d\((-?\d+)%/.exec(tf)
    return m ? parseInt(m[1], 10) / 100 : 0
  }
  const moved = log.filter((e) => new Set(e.tfs.map(off)).size > 1)
  const fadedIn = log.filter((e) => e.fadeIn && Math.abs(off(e.tfs[e.tfs.length - 1])) <= 1).length
  check(fadedIn === 3 && moved.length === 0, `rail jump -> crossfade: 3 new visible slides faded in place, no slide moved (${fadedIn} faded, ${moved.length} moved)`)
  // and a loop step DOES slide: Cappuccino -> Kopi Tubruk is "previous"
  await recordSlides()
  await railTap(page, 'Kopi Tubruk')
  await wait(700)
  const log2 = await page.evaluate(() => window.__slideLog)
  check(log2.some((e) => new Set(e.tfs.map(off)).size > 1), 'neighbour change (rail, +-1) slides instead of fading')
  await railTap(page, 'Kopi V60')
  await wait(700)
  check(!(await page.$('.slide.is-active .steam')), 'no steam on Kopi V60 (iced)')
  await railTap(page, 'Americano')
  await wait(700)
  check(!!(await page.$('.slide.is-active .steam')), 'steam on Americano (hot)')
  const playState = () => page.$eval('.slide.is-active .slide__float', (e) => getComputedStyle(e).animationPlayState)
  check((await playState()) === 'running', 'float runs on the active product')
  const pending = swipe(cdp, { dx: -30, steps: 6, stepMs: 30, hold: 300 })
  await wait(200)
  const during = await playState()
  await pending
  check(during === 'paused', `float paused while dragging (${during})`)
  await wait(500)
  await page.tap('.icon-btn--label')
  await wait(300)
  check((await playState()) === 'paused', 'float paused while "Lihat semua" is open')
  await page.tap('.overlay__head .icon-btn')
  await wait(300)
  check((await playState()) === 'running', 'float resumes after closing the overlay')
  await ctx.close()
}

// 12. Rail names wrap, sheet fade, theme switch label
{
  const { ctx, page } = await open()
  const h = await page.$$eval('.rail__name', (els) => els.map((e) => [e.textContent, e.getBoundingClientRect().height]))
  const one = h.find((x) => x[0] === 'Americano')[1]
  const two = h.find((x) => x[0] === 'Es Kopi Gula Aren')[1]
  check(two > one * 1.6, `rail: "Es Kopi Gula Aren" wraps to 2 lines (${Math.round(two)} vs ${Math.round(one)}px)`)
  check(!(await page.$eval('.sheet__mainwrap', (e) => e.classList.contains('is-at-end'))), 'sheet shows the bottom fade (more content)')
  await page.$eval('.sheet__main', (e) => (e.scrollTop = e.scrollHeight))
  await wait(300)
  check(await page.$eval('.sheet__mainwrap', (e) => e.classList.contains('is-at-end')), 'fade hides when scrolled to the end')
  const label = await page.$eval('.theme-switch', (e) => e.getAttribute('aria-label'))
  const visibleText = await page.$eval('.theme-switch', (e) => e.innerText.trim())
  check(!!label && !visibleText, `theme switch: aria-label "${label}", icon-only`)
  await ctx.close()
}

// 14. Short lists: 1 and 2 products (search) and DEALS with 0/1/2/3 promos.
//     No loop, no duplicate neighbours, no swiping with one product.
/** Names of the visible slides, left to right, and which is active. */
const visibleSlides = (page) =>
  page.$$eval('.stage__layer:not(.is-leaving) .slide:not(.is-hidden)', (els) =>
    els
      .map((e) => ({ x: e.getBoundingClientRect().left, name: e.querySelector('.slide__name').textContent, active: e.classList.contains('is-active') }))
      .sort((a, b) => a.x - b.x)
      .map((s) => (s.active ? `[${s.name}]` : s.name))
      .join(' '),
  )
const searchFor = async (page, q) => {
  await page.tap('.icon-btn[aria-label="Cari menu"]')
  await page.keyboard.type(q)
  await page.evaluate(() => document.activeElement.blur())
  await wait(600)
}
{
  const { ctx, page } = await open()
  const cdp = await ctx.newCDPSession(page)
  // one product
  await searchFor(page, 'tubruk')
  check((await visibleSlides(page)) === '[Kopi Tubruk]', `search 1 result: only the product, no neighbours (${await visibleSlides(page)})`)
  await swipe(cdp, { dx: -300 })
  await wait(100)
  const follow = await page.$eval('.stage__track', (e) => e.style.transform)
  await wait(500)
  let f = await full(page)
  check(f.stage === 'Kopi Tubruk' && !follow && (await visibleSlides(page)) === '[Kopi Tubruk]', `1 product: swiping disabled (no drag-follow, still Kopi Tubruk)`)
  // two products
  await page.tap('.search__clear')
  await searchFor(page, 'teh')
  check((await visibleSlides(page)) === '[Teh Tarik] Es Teh Lemon', `search 2 results: one neighbour, no duplicate (${await visibleSlides(page)})`)
  await swipe(cdp, { dx: 300 }) // nothing on the left: springs back
  await wait(700)
  check((await visibleSlides(page)) === '[Teh Tarik] Es Teh Lemon', 'swipe right at the first of 2: no loop, stays')
  await swipe(cdp, { dx: -300 })
  await wait(700)
  f = await full(page)
  check(f.stage === 'Es Teh Lemon' && f.rail === 'Es Teh Lemon' && f.sheetOk && (await visibleSlides(page)) === 'Teh Tarik [Es Teh Lemon]', `swipe left -> Es Teh Lemon, neighbour on the left only (${await visibleSlides(page)})`)
  await swipe(cdp, { dx: -300 }) // nothing on the right
  await wait(700)
  check((await visibleSlides(page)) === 'Teh Tarik [Es Teh Lemon]', 'swipe left at the last of 2: no loop, stays')
  await page.tap('.search__clear')
  await ctx.close()
}
for (const [promo, expect] of [
  ['', ''],
  ['teh-tarik', '[Teh Tarik]'],
  ['es-kopi-susu,pisang-goreng', '[Es Kopi Susu] Pisang Goreng'],
]) {
  const { ctx, page } = await open(`?promo=${promo}`)
  await page.tap('.deals')
  await wait(600)
  const names = await railNames(page)
  const n = promo ? promo.split(',').length : 0
  if (names.length !== n) {
    // production build: the ?promo= override is stripped, DEALS shows the real promos
    console.log(`SKIP  DEALS with ${n} promo(s): ?promo= override is dev-only (got ${names.length})`)
    await ctx.close()
    continue
  }
  if (!n) {
    const title = await text(page, '.stage__empty-title')
    check(title === 'Belum ada promo saat ini' && !!(await page.$('.rail__empty')), `DEALS with 0 promos: empty state ("${title}")`)
    await page.waitForTimeout(450)
    await page.screenshot({ path: `${outDir}/a7-deals-empty.png` })
    await page.tap('.stage__empty-btn')
    check((await text(page, '.pill.is-active')) === 'Kopi', 'empty DEALS button -> back to Kopi')
  } else {
    check((await visibleSlides(page)) === expect, `DEALS with ${n} promo(s): ${await visibleSlides(page)}`)
  }
  await ctx.close()
}
{
  const { ctx, page } = await open()
  await page.tap('.deals')
  await wait(600)
  const v = await visibleSlides(page)
  check(v === 'Pisang Goreng [Es Kopi Susu] Teh Tarik', `DEALS with 3 promos loops, 3 different products (${v})`)
  await ctx.close()
}

// 13. Idle reset (?idle=2 -> 2 seconds)
{
  const { ctx, page } = await open('?idle=2')
  await page.tap('.theme-switch')
  await page.tap('.pill:nth-child(2)')
  await railTap(page, 'Coklat Dingin')
  await page.locator('.chip', { hasText: 'Besar' }).first().tap()
  await page.$eval('.sheet__main', (e) => (e.scrollTop = 200))
  await page.tap('.icon-btn[aria-label="Cari menu"]')
  await page.keyboard.type('teh')
  await wait(2800)
  const f = await full(page)
  const st = await page.evaluate(() => ({
    query: document.querySelector('.search__input').value,
    open: document.querySelector('.topbar__mid').classList.contains('is-searching'),
    sheetTop: document.querySelector('.sheet__main').scrollTop,
    theme: document.documentElement.getAttribute('data-theme'),
    chips: Array.from(document.querySelectorAll('.chip.is-active')).map((e) => e.textContent.trim()).join(','),
  }))
  const pill = await text(page, '.pill.is-active')
  check(
    settledIn(f, 'Es Kopi Susu') && pill === 'Kopi' && !st.query && !st.open && st.sheetTop === 0 && st.chips === 'Kecil,Normal' && st.theme === 'dark',
    `idle -> Kopi / Es Kopi Susu, search cleared, default options, sheet top, theme kept (${JSON.stringify(st)})`,
  )
  await ctx.close()
}

await browser.close()
if (problems.length) {
  console.log('\nProblems:\n' + problems.join('\n'))
  process.exitCode = 1
}
