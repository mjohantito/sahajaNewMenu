import { useEffect, useReducer, useRef } from 'react'
import type { Product } from '../data/types.ts'

/**
 * Slide model for the looping hero carousel.
 *
 * Rules (they are what makes left and right swipes identical):
 *  1. Every slide element PERSISTS for the whole life of a list, keyed by product id
 *     (+ copy number, see 3). DOM order never changes. Moving a DOM node cancels its running
 *     CSS transition (that was the right-swipe jump), so we never insert, remove or reorder
 *     slides during a slide transition.
 *  2. Each slide is positioned purely by its offset from the active one: translateX(off*100%).
 *     Offsets -2..+2 are displayed (±2 invisible, already in place for the next step);
 *     farther ones stay mounted with display:none.
 *  3. Lists of 3+ LOOP. Short looping lists are repeated virtually until there are at least
 *     5 positions (V >= 5), so n = 3, 4 use the same code path as long lists
 *     (e.g. n=3 -> A B C A B C). Lists of 1–2 do NOT loop (no duplicate neighbours):
 *     n = 2 shows the other product on one side only; n = 1 has no neighbours; n = 0 renders
 *     nothing (the stage shows an empty state instead).
 *  4. A STEP moves the virtual position by dir = ±1. A slide whose offset changes by more than
 *     one (the loop seam) is first placed, invisible and with transitions off, one slot beyond
 *     its new offset on the incoming side (newOff + dir), then two frames later it transitions
 *     in. Left and right are the same code with the sign of dir flipped.
 *  5. Anything that isn't a ±1 step (list change, far jump) is a CROSSFADE: the current layer
 *     fades out as a whole, a new layer (new generation) fades in. Only here are elements
 *     created or removed, and never inside a sliding layer.
 */
export type SlideState = {
  key: string
  product: Product
  off: number // offset to render now
  displayed: boolean // false = display:none (far away)
  hidden: boolean // opacity 0 (±2, seam pre-position, entering layer)
  noTrans: boolean // place instantly (seam pre-position, entering layer)
}
export type Layer = { gen: number; leaving: boolean; enter: boolean; slides: SlideState[] }

const LEAVE_MS = 450

type Gen = {
  gen: number
  items: Product[]
  n: number
  V: number
  vpos: number
  dir: number // last step direction, for seam pre-positioning
  seam: Set<number> // virtual indexes in their pre-position this frame
  enter: boolean
}

export const loops = (n: number) => n >= 3
const copiesFor = (n: number) => (loops(n) ? Math.ceil(5 / n) : 1)

/** Signed circular distance of virtual index v from vpos, in (-V/2, V/2]. */
function offOf(v: number, vpos: number, V: number, loop = true) {
  if (!loop) return v - vpos
  let d = (((v - vpos) % V) + V) % V
  if (d > V / 2) d -= V
  return d
}

function makeGen(gen: number, items: Product[], index: number): Gen {
  const n = items.length
  return { gen, items, n, V: n * copiesFor(n), vpos: index, dir: 0, seam: new Set(), enter: gen > 0 }
}

function slidesOf(g: Gen): SlideState[] {
  const out: SlideState[] = []
  for (let v = 0; v < g.V; v++) {
    const p = g.items[v % g.n]
    const o = offOf(v, g.vpos, g.V, loops(g.n))
    const isSeam = g.seam.has(v)
    const off = isSeam ? o + g.dir : o
    out.push({
      key: `${p.id}~${Math.floor(v / g.n)}`,
      product: p,
      off,
      displayed: Math.abs(o) <= 2 || isSeam,
      hidden: Math.abs(off) >= 2 || isSeam || g.enter,
      noTrans: isSeam || g.enter,
    })
  }
  return out
}

/**
 * @param dirHint set by the carousel just before it selects a neighbour (swipe or tap), so
 *   a 2-item list (where "next" and "previous" are the same product) knows which way to go.
 */
export function useCarouselSlides(items: Product[], index: number, dirHint: { current: number }) {
  const [, force] = useReducer((x: number) => x + 1, 0)
  const st = useRef<{ cur: Gen | null; listKey: string; index: number; leaving: { g: Gen; slides: SlideState[] }[]; gens: number }>({
    cur: null,
    listKey: '',
    index: -1,
    leaving: [],
    gens: 0,
  })
  const s = st.current
  const listKey = items.map((p) => p.id).join(',')
  const n = items.length

  // Computed during render; idempotent for identical inputs (StrictMode-safe).
  if (s.listKey !== listKey || s.index !== index) {
    const g = s.cur
    let dir = 0
    if (g && s.listKey === listKey && n >= 2) {
      const curIdx = g.vpos % n
      const hint = dirHint.current
      const wrap = (i: number) => (loops(n) ? (i + n) % n : i)
      if (hint && wrap(curIdx + hint) === index) dir = hint
      else if (wrap(curIdx + 1) === index) dir = 1
      else if (wrap(curIdx - 1) === index) dir = -1
    }
    dirHint.current = 0

    if (g && dir) {
      // STEP: same elements, new offsets; mark loop-seam slides for pre-positioning.
      const next = loops(g.n) ? (g.vpos + dir + g.V) % g.V : g.vpos + dir
      g.seam = new Set()
      for (let v = 0; v < g.V; v++) {
        const before = offOf(v, g.vpos, g.V, loops(g.n))
        const after = offOf(v, next, g.V, loops(g.n))
        if ((Math.abs(before) <= 2 || Math.abs(after) <= 2) && Math.abs(after - before) > 1) g.seam.add(v)
      }
      g.vpos = next
      g.dir = dir
    } else {
      // CROSSFADE: retire the current layer, start a new generation.
      if (g && g.n) s.leaving.push({ g, slides: slidesOf(g).map((x) => ({ ...x, hidden: true, noTrans: false })) })
      s.cur = n ? makeGen(s.gens++, items, index) : null
    }
    s.listKey = listKey
    s.index = index
  }

  const cur = s.cur
  const pending = !!cur && (cur.enter || cur.seam.size > 0)

  // Two frames after a pre-position (seam or entering layer), release it to transition.
  useEffect(() => {
    if (!pending) return
    let r2 = 0
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => {
        const c = st.current.cur
        if (c) {
          c.seam = new Set()
          c.enter = false
        }
        force()
      })
    })
    return () => {
      cancelAnimationFrame(r1)
      cancelAnimationFrame(r2)
    }
  })

  // Remove faded-out layers.
  const timers = useRef(new Map<number, number>())
  useEffect(() => {
    for (const l of st.current.leaving) {
      const gen = l.g.gen
      if (timers.current.has(gen)) continue
      timers.current.set(
        gen,
        window.setTimeout(() => {
          timers.current.delete(gen)
          st.current.leaving = st.current.leaving.filter((x) => x.g.gen !== gen)
          force()
        }, LEAVE_MS),
      )
    }
  })
  useEffect(() => {
    const t = timers.current
    return () => t.forEach((id) => clearTimeout(id))
  }, [])

  const layers: Layer[] = s.leaving.map((l) => ({ gen: l.g.gen, leaving: true, enter: false, slides: l.slides }))
  if (cur) layers.push({ gen: cur.gen, leaving: false, enter: cur.enter, slides: slidesOf(cur) })
  return layers
}
