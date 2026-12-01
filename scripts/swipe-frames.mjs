// Frame-by-frame swipe test: records the on-screen position of every visible slide on every
// animation frame during real touch swipes (CDP), left and right, in the middle of a list and
// at both loop seams, for list sizes 6, 4, 3, 2 and 1.
//
// FAILS when:
//  - JUMP: in the first frame after release, a slide moves by a different amount than in the
//    following frames (velocity more than 2x the next frames' and > 1.2 px/ms), or any frame
//    later shows such a spike;
//  - MIRROR: the right swipe is not the mirror image of the left swipe from the same start:
//    outgoing and incoming slides must follow the same progress curve over time (progress =
//    share of the way from their release position to their final position, tolerance 0.06;
//    this ignores how far the finger happened to drag before release, which varies with
//    test timing) and end at mirrored positions (within 2px), with mirrored opacity;
//  - the swipe ends on the wrong product or out of place.
//
// Usage: node scripts/swipe-frames.mjs [url] [width] [height]
import { chromium } from 'playwright-core'

const url = process.argv[2] || 'http://localhost:5173/'
const W = Number(process.argv[3] || 1373)
const H = Number(process.argv[4] || 922)

const browser = await chromium.launch({ channel: 'chrome' })
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(url, { waitUntil: 'networkidle' })
await page.evaluate(() => document.fonts.ready)
const cdp = await ctx.newCDPSession(page)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

// ---- page-side recorder: element identity -> id; every rAF: centre x + opacity of visible slides
await page.evaluate(() => {
  const ids = new WeakMap()
  let next = 1
  const idOf = (el) => {
    if (!ids.has(el)) ids.set(el, next++)
    return ids.get(el)
  }
  window.__rec = { on: false, frames: [], release: 0 }
  document.addEventListener('pointerup', () => (window.__rec.release = performance.now()), true)
  const tick = (t) => {
    const r = window.__rec
    if (r.on) {
      const stage = document.querySelector('.stage').getBoundingClientRect()
      const cx = stage.left + stage.width / 2
      const slides = []
      document.querySelectorAll('.slide').forEach((el) => {
        // skip outgoing slides (leaving layer, or the pre-fix .slide.is-leaving)
        if (el.closest('.stage__layer.is-leaving') || el.classList.contains('is-leaving')) return
        const cs = getComputedStyle(el)
        if (cs.display === 'none') return
        const b = el.getBoundingClientRect()
        const name = el.querySelector('.slide__name')
        slides.push({ id: idOf(el), x: b.left + b.width / 2 - cx, op: parseFloat(cs.opacity), name: name ? name.textContent : '' })
      })
      r.frames.push({ t, slides })
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})

const text = (sel) => page.$eval(sel, (e) => e.textContent.trim()).catch(() => null)
const railTap = async (name) => {
  await page.locator('.rail__item', { hasText: name }).first().tap()
  await wait(700)
}
async function swipe(dx) {
  const y = (await page.$eval('.stage', (e) => e.getBoundingClientRect().top)) + 200
  const x = W * 0.62
  const pt = (px) => [{ x: px, y, id: 1 }]
  await page.evaluate(() => Object.assign(window.__rec, { on: true, frames: [], release: 0 }))
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x) })
  for (let i = 1; i <= 8; i++) {
    await wait(16)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x + (dx * i) / 8) })
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await wait(750)
  const rec = await page.evaluate(() => {
    window.__rec.on = false
    return { frames: window.__rec.frames, release: window.__rec.release }
  })
  return rec
}

/** Per-slide series [{t, x, op}] from the frames. */
function series(rec) {
  const m = new Map()
  for (const f of rec.frames) for (const s of f.slides) {
    if (!m.has(s.id)) m.set(s.id, [])
    m.get(s.id).push({ t: f.t, x: s.x, op: s.op, name: s.name })
  }
  return m
}

/** Jump detection on visible frames after release. */
function jumps(rec) {
  const out = []
  let worstRatio = 0
  for (const [id, pts] of series(rec)) {
    const vis = pts.filter((p) => p.op > 0.02)
    // velocities (px/ms) between consecutive visible frames, from the frame before release on
    const v = []
    for (let i = 1; i < vis.length; i++) {
      if (vis[i].t < rec.release) continue
      const dt = vis[i].t - vis[i - 1].t
      if (dt <= 0 || dt > 60) continue // a gap (slide was invisible) is not a frame step
      v.push({ v: Math.abs(vis[i].x - vis[i - 1].x) / dt, t: vis[i].t })
    }
    const moving = v.filter((x) => x.v > 0.01)
    if (moving.length < 3) continue
    // first frame vs the following frames
    const first = moving[0].v
    const follow = Math.max(moving[1].v, moving[2].v)
    const ratio = first / Math.max(follow, 0.05)
    worstRatio = Math.max(worstRatio, ratio)
    if (first > 2 * follow && first > 1.2) out.push(`slide ${id} (${pts[0].name}): first frame ${first.toFixed(2)} px/ms vs next ${follow.toFixed(2)}`)
    // spikes anywhere later
    for (let i = 1; i < moving.length - 1; i++) {
      const a = moving[i - 1].v
      const b = moving[i].v
      const c = moving[i + 1].v
      if (b > 2.5 * Math.max(a, c) && b > 1.5) out.push(`slide ${id} (${pts[0].name}): spike ${b.toFixed(2)} px/ms at +${Math.round(moving[i].t - rec.release)}ms`)
    }
  }
  return { out, worstRatio }
}

/** Position of the slide that is at `fromX` at release, sampled at times after release. */
const SAMPLES = [16, 48, 96, 160, 240, 320, 420]
function trajectory(rec, pick) {
  const m = series(rec)
  let best = null
  for (const pts of m.values()) {
    const atRelease = pts.filter((p) => p.t <= rec.release).pop() || pts[0]
    if (pick(atRelease) && (!best || Math.abs(atRelease.x) < Math.abs(best.atRelease.x) || pick === pickIncoming)) best = { pts, atRelease }
  }
  if (!best) return null
  const interp = (t) => {
    const pts = best.pts
    for (let i = 1; i < pts.length; i++) {
      if (pts[i].t >= t) {
        const a = pts[i - 1]
        const b = pts[i]
        const k = (t - a.t) / Math.max(1, b.t - a.t)
        return { x: a.x + (b.x - a.x) * k, op: a.op + (b.op - a.op) * k }
      }
    }
    return { x: pts[pts.length - 1].x, op: pts[pts.length - 1].op }
  }
  return SAMPLES.map((dt) => interp(rec.release + dt))
}
let slot = 0
const pickActive = (p) => Math.abs(p.x) < slot * 0.5
let incomingSign = 1
const pickIncoming = (p) => Math.abs(p.x - incomingSign * slot) < slot * 0.5
const pickIncomingL = (p) => Math.abs(p.x - slot) < slot * 0.5
const pickIncomingR = (p) => Math.abs(p.x + slot) < slot * 0.5

const results = []
async function pair(label, startName, expectLeft, expectRight, startRight = startName) {
  // left swipe (finger right-to-left = next)
  await railTap(startName)
  slot = await page.$eval('.slide.is-center', (e) => e.offsetWidth)
  const L = await swipe(-300)
  const endL = await text('.slide.is-active .slide__name')
  const railL = await text('.rail__item.is-selected .rail__name')
  // right swipe from the same start (or, for a non-looping 2-item list, from the other end)
  await railTap(startRight)
  const R = await swipe(300)
  const endR = await text('.slide.is-active .slide__name')
  const railR = await text('.rail__item.is-selected .rail__name')

  const jl = jumps(L)
  const jr = jumps(R)
  // mirror: outgoing (active at release) and incoming (next/prev) trajectories
  incomingSign = 1
  const outL = trajectory(L, pickActive)
  const inL = trajectory(L, pickIncoming)
  incomingSign = -1
  const outR = trajectory(R, pickActive)
  const inR = trajectory(R, pickIncoming)
  // progress curves: (x(t) - x(release)) / (x(end) - x(release)), compared left vs right
  const progress = (tr, endX, startX) => tr.map((p) => (Math.abs(endX - startX) < 1 ? 1 : (p.x - startX) / (endX - startX)))
  let mirrorErr = 0 // worst progress difference
  let endErr = 0 // px
  let opErr = 0
  const cmp = (a, b, recA, recB, pickA, pickB) => {
    if (!a || !b) return false
    const sA = series(recA)
    const sB = series(recB)
    const one = (s, pick) => {
      for (const pts of s.values()) {
        const r = pts.filter((p) => p.t <= recA.release).pop() || pts[0]
        if (pick(r)) return pts
      }
      return null
    }
    incomingSign = 1
    const ptsA = one(sA, pickA)
    incomingSign = -1
    const ptsB = one(sB, pickB)
    if (!ptsA || !ptsB) return false
    const relA = ptsA.filter((p) => p.t <= recA.release).pop() || ptsA[0]
    const relB = ptsB.filter((p) => p.t <= recB.release).pop() || ptsB[0]
    const endA = ptsA[ptsA.length - 1]
    const endB = ptsB[ptsB.length - 1]
    // Align on the frame where the motion actually starts after release (removes one-frame
    // scheduling differences between two runs; the motion itself must still match).
    const startOf = (pts, rel, rec) => {
      const m = pts.find((p) => p.t > rec.release && Math.abs(p.x - rel.x) > 0.5)
      return m ? m.t : rec.release
    }
    const sample = (pts, t0) =>
      SAMPLES.map((dt) => {
        const t = t0 + dt
        for (let i = 1; i < pts.length; i++) {
          if (pts[i].t >= t) {
            const k = (t - pts[i - 1].t) / Math.max(1, pts[i].t - pts[i - 1].t)
            return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k, op: pts[i - 1].op + (pts[i].op - pts[i - 1].op) * k }
          }
        }
        return { x: pts[pts.length - 1].x, op: pts[pts.length - 1].op }
      })
    a = sample(ptsA, startOf(ptsA, relA, recA))
    b = sample(ptsB, startOf(ptsB, relB, recB))
    const pa = progress(a, endA.x, relA.x)
    const pb = progress(b, endB.x, relB.x)
    for (let i = 0; i < SAMPLES.length; i++) {
      mirrorErr = Math.max(mirrorErr, Math.abs(pa[i] - pb[i]))
      opErr = Math.max(opErr, Math.abs(a[i].op - b[i].op))
    }
    endErr = Math.max(endErr, Math.abs(endA.x + endB.x))
    return true
  }
  const haveOut = cmp(outL, outR, L, R, pickActive, pickActive)
  const haveIn = cmp(inL, inR, L, R, pickIncomingL, pickIncomingR)
  const mirrorOk = haveOut && haveIn && mirrorErr <= 0.06 && endErr <= 2 && opErr <= 0.08
  const endOk = endL === expectLeft && endR === expectRight && railL === endL && railR === endR
  const ok = !jl.out.length && !jr.out.length && mirrorOk && endOk
  results.push({
    label,
    ok,
    frames: `${L.frames.length}/${R.frames.length}`,
    firstFrameRatio: `${jl.worstRatio.toFixed(2)} / ${jr.worstRatio.toFixed(2)}`,
    mirrorErrPx: `progress ${mirrorErr.toFixed(3)} (max 0.06), end ${endErr.toFixed(1)}px, opacity ${opErr.toFixed(2)}`,
    ends: `${endL} | ${endR}`,
    problems: [...jl.out.map((x) => 'left: ' + x), ...jr.out.map((x) => 'right: ' + x), ...(mirrorOk ? [] : ['mirror mismatch']), ...(endOk ? [] : [`ended on ${endL}/${endR}, rail ${railL}/${railR}`])],
  })
}

// n = 6 (Kopi)
await pair('Kopi n=6, middle (Kopi Tubruk)', 'Kopi Tubruk', 'Cappuccino', 'Americano')
await pair('Kopi n=6, seam at start (Es Kopi Susu)', 'Es Kopi Susu', 'Americano', 'Kopi V60')
await pair('Kopi n=6, seam at end (Kopi V60)', 'Kopi V60', 'Es Kopi Susu', 'Es Kopi Gula Aren')
// n = 4 (Snack)
await page.tap('.pill:nth-child(3)')
await wait(600)
await pair('Snack n=4, middle (Roti Bakar)', 'Roti Bakar', 'Singkong Goreng', 'Pisang Goreng')
await pair('Snack n=4, seam at start', 'Pisang Goreng', 'Roti Bakar', 'Kentang Goreng')
await pair('Snack n=4, seam at end', 'Kentang Goreng', 'Pisang Goreng', 'Singkong Goreng')
// n = 3 (DEALS)
await page.tap('.deals')
await wait(600)
await pair('DEALS n=3, middle (Teh Tarik)', 'Teh Tarik', 'Pisang Goreng', 'Es Kopi Susu')
await pair('DEALS n=3, seam at start', 'Es Kopi Susu', 'Teh Tarik', 'Pisang Goreng')
await pair('DEALS n=3, seam at end', 'Pisang Goreng', 'Es Kopi Susu', 'Teh Tarik')
// n = 2 (search "teh")
await page.tap('.icon-btn[aria-label="Cari menu"]')
await page.keyboard.type('teh')
await page.evaluate(() => document.activeElement.blur())
await wait(600)
// n = 2 does not loop: left from the first, right from the second (mirror images)
await pair('Search n=2 ("teh"), no loop', 'Teh Tarik', 'Es Teh Lemon', 'Teh Tarik', 'Es Teh Lemon')

// n = 1: swipe must spring back, no neighbours, no jump
await page.tap('.search__clear')
await page.tap('.icon-btn[aria-label="Cari menu"]')
await page.keyboard.type('tubruk')
await page.evaluate(() => document.activeElement.blur())
await wait(600)
{
  const one = await swipe(-300)
  const j = jumps(one)
  const visible = await page.$$eval('.stage__layer:not(.is-leaving) .slide:not(.is-hidden)', (els) => els.length)
  const end = await text('.slide.is-active .slide__name')
  const ok = !j.out.length && visible === 1 && end === 'Kopi Tubruk'
  results.push({ label: 'Search n=1 ("tubruk")', ok, frames: String(one.frames.length), firstFrameRatio: j.worstRatio.toFixed(2), mirrorErrPx: '-', ends: end, problems: [...j.out, ...(visible === 1 ? [] : [`${visible} visible slides`])] })
}
// n = 0: no results -> stage keeps the last product (1 slide)
await page.tap('.search__clear')
await page.tap('.icon-btn[aria-label="Cari menu"]')
await page.keyboard.type('pizza')
await wait(500)
{
  const visible = await page.$$eval('.stage__layer:not(.is-leaving) .slide:not(.is-hidden)', (els) => els.length)
  const emptyShown = !!(await page.$('.stage__empty'))
  results.push({ label: 'Search n=0 ("pizza")', ok: visible === 0 && emptyShown, frames: '-', firstFrameRatio: '-', mirrorErrPx: '-', ends: `${visible} slides, empty state ${emptyShown ? 'shown' : 'MISSING'}`, problems: [] })
}

await browser.close()
console.log(`\nSwipe frame test at ${W}x${H} (${url})\n`)
for (const r of results) {
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.label}`)
  console.log(`      frames L/R ${r.frames} | worst first-frame ratio L/R ${r.firstFrameRatio} | mirror ${r.mirrorErrPx} | ends ${r.ends}`)
  for (const p of r.problems) console.log(`      ! ${p}`)
}
if (errors.length) console.log('\npage errors:\n' + errors.join('\n'))
const failed = results.filter((r) => !r.ok).length + errors.length
console.log(`\n${results.length - results.filter((r) => !r.ok).length}/${results.length} passed`)
process.exitCode = failed ? 1 : 0
