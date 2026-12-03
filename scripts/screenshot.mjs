// Headless screenshots at the target viewport sizes, both themes.
// Usage: node scripts/screenshot.mjs [url] [outDir]
// Uses the locally installed Google Chrome via playwright-core (no browser download).
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const url = process.argv[2] || 'http://localhost:5173/'
const outDir = process.argv[3] || 'screenshots'
mkdirSync(outDir, { recursive: true })

const sizes = [
  { w: 1280, h: 800, dpr: 1.5 }, // MatePad SE 11 assumption
  { w: 1920, h: 1200, dpr: 1 },
  { w: 1024, h: 640, dpr: 1 }, // smallest supported
  { w: 1366, h: 860, dpr: 2 }, // the user's test iPad (Safari reports ~1373x922 at 100% zoom)
  { w: 1280, h: 854, dpr: 2.5 }, // 3:2 tablet (Xiaomi Pad 7 class, 3200x2136)
  { w: 1200, h: 800, dpr: 2 }, // 3:2 tablet at a larger display size setting
  { w: 1440, h: 900, dpr: 2 }, // 16:10 tablet at a smaller display size (e.g. 2880x1800 panels)
]

const browser = await chromium.launch({ channel: 'chrome' })
const errors = []
for (const { w, h, dpr } of sizes) {
  for (const theme of ['light', 'dark']) {
    const ctx = await browser.newContext({
      viewport: { width: w, height: h },
      deviceScaleFactor: dpr,
      hasTouch: true,
      reducedMotion: 'reduce',
    })
    await ctx.addInitScript((t) => localStorage.setItem('kb-theme', t), theme)
    const page = await ctx.newPage()
    page.on('pageerror', (e) => errors.push(`${w}x${h} ${theme}: ${e.message}`))
    page.on('console', (m) => m.type() === 'error' && errors.push(`${w}x${h} ${theme}: ${m.text()}`))
    await page.goto(url, { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    const scroll = await page.evaluate(() => ({
      docScrollH: document.documentElement.scrollHeight,
      docScrollW: document.documentElement.scrollWidth,
    }))
    if (scroll.docScrollH > h || scroll.docScrollW > w)
      errors.push(`${w}x${h} ${theme}: page overflows (${scroll.docScrollW}x${scroll.docScrollH})`)
    const file = `${outDir}/${w}x${h}-${theme}.png`
    await page.screenshot({ path: file })
    console.log('saved', file)
    await ctx.close()
  }
}
await browser.close()
if (errors.length) {
  console.log('\nIssues:\n' + errors.join('\n'))
  process.exitCode = 1
}
