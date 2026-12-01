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
  const hero = await page.textContent('.hero__slide:first-child .hero__name')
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

await browser.close()
if (problems.length) {
  console.log('\nProblems:\n' + problems.join('\n'))
  process.exitCode = 1
}
