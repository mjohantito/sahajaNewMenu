// Interaction scenarios at 1280x800 (light theme), each saved as a screenshot and checked.
// Usage: node scripts/scenarios.mjs [url] [outDir]
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const url = process.argv[2] || 'http://localhost:5173/'
const outDir = process.argv[3] || 'screenshots'
mkdirSync(outDir, { recursive: true })

const W = 1280
const H = 800
const browser = await chromium.launch({ channel: 'chrome' })
const problems = []
const check = (ok, msg) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`)
  if (!ok) problems.push(msg)
}

async function open() {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1.5, hasTouch: true })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  return { ctx, page }
}
const rect = (page, sel) => page.$eval(sel, (el) => el.getBoundingClientRect().toJSON())
const texts = (page, sel) => page.$$eval(sel, (els) => els.map((e) => e.textContent.trim()))

// 1. Category switch + selection sync
{
  const { ctx, page } = await open()
  await page.tap('.pill:nth-child(3)')
  const names = await texts(page, '.grid .card__name')
  check(names.includes('Pisang Goreng') && !names.includes('Americano'), `Snack category shows snacks (${names.join(', ')})`)
  await page.tap('.grid .card:nth-child(2)')
  const hero = await page.textContent('.hero__slide.is-current .hero__name')
  const sheet = await page.textContent('.sheet__title')
  check(hero === names[1] && sheet === names[1], `tap card -> hero/sheet show "${names[1]}"`)
  await page.screenshot({ path: `${outDir}/s1-snack-selected.png` })
  await ctx.close()
}

// 2. Search across categories, then clear back to the selected product's category
{
  const { ctx, page } = await open()
  await page.tap('.search__input')
  await page.keyboard.type('teh')
  const names = await texts(page, '.grid .card__name')
  check(names.length === 2 && names.includes('Teh Tarik') && names.includes('Es Teh Lemon'), `search "teh" -> ${names.join(', ')}`)
  const activePills = await page.$$('.pill.is-active')
  check(activePills.length === 0, 'no category pill active while searching')
  await page.tap('.grid .card:nth-child(1)')
  await page.screenshot({ path: `${outDir}/s2-search-teh.png` })
  await page.tap('.search__clear')
  const pill = await page.textContent('.pill.is-active')
  const sel = await page.textContent('.card.is-selected .card__name')
  check(pill === 'Non-kopi' && sel === names[0], `clear search -> category "${pill}", still selected "${sel}"`)
  await ctx.close()
}

// 3. Empty search state
{
  const { ctx, page } = await open()
  await page.tap('.search__input')
  await page.keyboard.type('pizza')
  check(!!(await page.$('.empty')), 'search "pizza" shows the empty state')
  await page.screenshot({ path: `${outDir}/s3-empty.png` })
  await ctx.close()
}

// 4. On-screen keyboard (older-engine mode: the window shrinks while the input is focused)
{
  const { ctx, page } = await open()
  const before = {
    grid: await rect(page, '.left__grid'),
    brand: await rect(page, '.brand'),
    sheet: await rect(page, '.sheet'),
    hero: await rect(page, '.hero'),
  }
  await page.tap('.search__input')
  const KB = 360
  await page.setViewportSize({ width: W, height: H - KB })
  await page.waitForTimeout(900)
  const after = {
    grid: await rect(page, '.left__grid'),
    brand: await rect(page, '.brand'),
    sheet: await rect(page, '.sheet'),
    hero: await rect(page, '.hero'),
    search: await rect(page, '.search__box'),
  }
  const same = (a, b) => Math.abs(a.top - b.top) < 1 && Math.abs(a.height - b.height) < 1
  check(same(before.brand, after.brand), 'keyboard open: brand did not move')
  check(same(before.grid, after.grid), 'keyboard open: grid kept its size and position (no collapse)')
  check(same(before.hero, after.hero) && same(before.sheet, after.sheet), 'keyboard open: right pane unchanged')
  check(after.search.bottom <= H - KB && after.search.top > after.brand.bottom, `search box visible above keyboard (bottom ${Math.round(after.search.bottom)} <= ${H - KB})`)
  const scrolled = await page.evaluate(() =>
    [document.documentElement, document.body, document.getElementById('root'), document.querySelector('.app'), document.querySelector('.left')].map((e) => e.scrollTop),
  )
  check(scrolled.every((v) => v === 0), `no container scrolled by the browser (${scrolled.join(',')})`)
  await page.keyboard.type('kopi')
  await page.waitForTimeout(200)
  await page.screenshot({ path: `${outDir}/s4-keyboard.png` })
  // Close keyboard: blur, then restore the window size
  await page.evaluate(() => document.activeElement.blur())
  await page.setViewportSize({ width: W, height: H })
  await page.waitForTimeout(900)
  const restored = await rect(page, '.search__box')
  const appH = await page.$eval('.app', (e) => e.getBoundingClientRect().height)
  check(Math.abs(restored.bottom - (H - 24)) < 30 && appH === H, `keyboard closed: search back at bottom, app height ${appH}`)
  await ctx.close()
}


// ---------- Phase 3: carousel, options, recommendations ----------
// Reads every place that shows "the selected product" and checks they agree.
async function syncState(page) {
  return page.evaluate(() => {
    const track = document.querySelector('.hero__track')
    const slides = track.querySelectorAll('.hero__slide')
    const w = slides[0].offsetWidth
    const idx = Math.round(track.scrollLeft / w)
    const t = (sel) => {
      const e = document.querySelector(sel)
      return e ? e.textContent.trim() : null
    }
    return {
      visible: slides[idx].querySelector('.hero__name').textContent.trim(),
      aligned: Math.abs(track.scrollLeft - slides[idx].offsetLeft) < 2,
      current: t('.hero__slide.is-current .hero__name'),
      grid: t('.card.is-selected .card__name'),
      sheet: t('.sheet__title'),
    }
  })
}
const inSync = (s) => s.aligned && s.visible === s.current && s.current === s.grid && s.grid === s.sheet
const heroPrice = (page) => page.textContent('.hero__slide.is-current .price__now')
const swipe = (cdp, dx, speed = 2500) =>
  cdp.send('Input.synthesizeScrollGesture', {
    x: 1000, y: 300, xDistance: dx, yDistance: 0, gestureSourceType: 'touch', speed,
  })

// 5. Real touch swipes (one product per swipe) keep grid + sheet in sync
{
  const { ctx, page } = await open()
  const cdp = await ctx.newCDPSession(page)
  await swipe(cdp, -500)
  await page.waitForTimeout(700)
  let s = await syncState(page)
  check(inSync(s) && s.current === 'Americano', `swipe left -> Americano everywhere (${JSON.stringify(s)})`)
  await swipe(cdp, -500)
  await page.waitForTimeout(700)
  s = await syncState(page)
  check(inSync(s) && s.current === 'Kopi Tubruk', `second swipe -> Kopi Tubruk, one product per swipe`)
  await swipe(cdp, 500)
  await page.waitForTimeout(700)
  s = await syncState(page)
  check(inSync(s) && s.current === 'Americano', `swipe right -> back to Americano`)
  await page.screenshot({ path: `${outDir}/s5-swiped.png` })
  await ctx.close()
}

// 6. Fast flick bursts + interleaved grid taps never leave things out of sync
{
  const { ctx, page } = await open()
  const cdp = await ctx.newCDPSession(page)
  for (let round = 0; round < 3; round++) {
    await swipe(cdp, -700, 6000)
    await swipe(cdp, -700, 6000)
    await swipe(cdp, 700, 6000)
  }
  await page.waitForTimeout(900)
  let s = await syncState(page)
  check(inSync(s), `after 9 fast flicks: in sync on "${s.current}" (${JSON.stringify(s)})`)
  // Swipe and tap a grid card before the swipe has settled
  const p1 = swipe(cdp, -600, 5000)
  await page.waitForTimeout(60)
  await page.tap('.grid .card:nth-child(6)')
  await p1
  await page.waitForTimeout(1000)
  s = await syncState(page)
  check(inSync(s) && s.grid === 'Kopi V60', `swipe + immediate grid tap -> grid tap wins, all on "${s.current}" (${JSON.stringify(s)})`)
  // Rapid grid taps
  for (const n of [2, 5, 1, 4, 3]) await page.tap(`.grid .card:nth-child(${n})`)
  await page.waitForTimeout(1000)
  s = await syncState(page)
  check(inSync(s) && s.current === 'Kopi Tubruk', `5 rapid grid taps -> last tap wins ("${s.current}") (${JSON.stringify(s)})`)
  await ctx.close()
}

// 7. Tap the peek, category change, recommendation
{
  const { ctx, page } = await open()
  // Tap the visible peek at the right edge of the hero
  await page.tap('.hero', { position: { x: (await rect(page, '.hero')).width - 40, y: 200 } })
  await page.waitForTimeout(900)
  let s = await syncState(page)
  check(inSync(s) && s.current === 'Americano', `tap peek -> next product "${s.current}"`)
  await page.tap('.pill:nth-child(2)')
  await page.waitForTimeout(400)
  s = await syncState(page)
  check(inSync(s) && s.current === 'Matcha Latte', `category Non-kopi -> carousel jumps to first item "${s.current}"`)
  await page.tap('.rec:nth-child(1)')
  await page.waitForTimeout(900)
  s = await syncState(page)
  const pill = await page.textContent('.pill.is-active')
  check(inSync(s) && s.current === 'Roti Bakar' && pill === 'Snack', `recommendation -> "${s.current}" in ${pill}, all in sync`)
  await ctx.close()
}

// 8. Option price preview (promo base), reset on product change
{
  const { ctx, page } = await open()
  check((await heroPrice(page)) === '15rb', 'Es Kopi Susu starts at promo price 15rb')
  const chip = (label) => page.locator('.chip', { hasText: label }).first()
  await chip('Besar').tap()
  await page.waitForTimeout(500)
  check((await heroPrice(page)) === '19rb', `Besar (+4rb) -> ${await heroPrice(page)}`)
  await chip('Extra Shot').tap()
  await chip('Sirup Karamel').tap()
  await page.waitForTimeout(500)
  const was = await page.textContent('.hero__slide.is-current .price__was')
  check((await heroPrice(page)) === '27rb' && was === '30rb', `+Extra Shot +Karamel -> ${await heroPrice(page)} (normal ${was})`)
  await page.screenshot({ path: `${outDir}/s8-options.png` })
  await chip('Extra Shot').tap()
  await page.waitForTimeout(500)
  check((await heroPrice(page)) === '22rb', `multi toggle off Extra Shot -> ${await heroPrice(page)}`)
  // Rapid changes back and forth must end visible and correct
  for (let i = 0; i < 4; i++) {
    await chip('Kecil').tap()
    await chip('Besar').tap()
  }
  await chip('Kecil').tap()
  await page.waitForTimeout(600)
  const op = await page.$eval('.hero__slide.is-current .price-anim', (e) => getComputedStyle(e).opacity)
  check((await heroPrice(page)) === '18rb' && op === '1', `rapid size taps -> ends on 18rb, visible (opacity ${op})`)
  await page.tap('.grid .card:nth-child(2)')
  await page.waitForTimeout(600)
  const active = await page.$$eval('.chip.is-active', (els) => els.map((e) => e.textContent.trim()))
  check((await heroPrice(page)) === '20rb' && active.join() === 'Dingin,Kecil', `new product -> options reset (${active.join()}), price ${await heroPrice(page)}`)
  await ctx.close()
}

await browser.close()
if (problems.length) {
  console.log('\nProblems:\n' + problems.join('\n'))
  process.exitCode = 1
}
