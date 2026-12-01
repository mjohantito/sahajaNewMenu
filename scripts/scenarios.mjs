// Interaction scenarios at 1280x800 (light theme), each checked and some saved as screenshots.
// Usage: node scripts/scenarios.mjs [url] [outDir]
// Layout "Concept A + carousel": top bar, rail, stage (hero), sheet, "Lihat semua" overlay.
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
  check(!!(await page.$('.rail__empty')), 'search "pizza" shows the rail empty state')
  check((await text(page, '.slide.is-active .slide__name')) === 'Es Kopi Susu', 'stage keeps the last product')
  await page.waitForTimeout(450) // let fade-ins finish
  await page.screenshot({ path: `${outDir}/a3-empty.png` })
  await page.tap('.rail__empty-btn')
  check((await railNames(page)).length === 6, 'Hapus restores the list')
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

await browser.close()
if (problems.length) {
  console.log('\nProblems:\n' + problems.join('\n'))
  process.exitCode = 1
}
