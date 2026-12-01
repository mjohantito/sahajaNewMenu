import { useEffect, useReducer, useRef } from 'react'
import type { Product } from '../data/types.ts'

/**
 * Which slides the stage renders, and how they move between selections.
 *
 * Steady state: only prev / active / next (looping), at offsets -1, 0, +1.
 * - STEP (new index = old ±1 in the same list, n >= 3): slides keep their keys and move one
 *   slot (CSS transform transition). The newcomer enters from ±2; the one pushed out leaves
 *   to ∓2 and fades, then is removed.
 * - JUMP (anything else: rail, "Lihat semua", recommendation, search, DEALS, category, or
 *   lists of 1–2 items): crossfade. Old slides fade out in place, new ones fade/scale in.
 *
 * Phases: "enter" renders the start state without transition; two frames later it becomes
 * "in" and transitions to its target. "leave" slides are removed after LEAVE_MS.
 */
export type SlideMode = 'slide' | 'fade'
export type Slide = {
  key: string
  product: Product
  offset: number // target offset
  phase: 'enter' | 'in' | 'leave'
  mode: SlideMode
  from: number // start offset while entering
}

const LEAVE_MS = 450

type Mem = { listKey: string; index: number; slides: Slide[]; seq: number }

function trioFor(items: Product[], index: number) {
  const n = items.length
  if (!n) return []
  const act = { off: 0, p: items[index] }
  if (n === 1) return [act]
  return [{ off: -1, p: items[(index - 1 + n) % n] }, act, { off: 1, p: items[(index + 1) % n] }]
}

export function useCarouselSlides(items: Product[], index: number) {
  const [, force] = useReducer((x: number) => x + 1, 0)
  const mem = useRef<Mem>({ listKey: '', index: -1, slides: [], seq: 0 })
  const listKey = items.map((p) => p.id).join(',')
  const m = mem.current
  const n = items.length

  // Computed during render (idempotent: a repeated render with the same inputs is a no-op,
  // which also keeps React StrictMode's double render harmless).
  if (m.listKey !== listKey || m.index !== index) {
    let dir = 0
    if (m.listKey === listKey && n >= 3) {
      if (index === (m.index + 1) % n) dir = 1
      else if (index === (m.index - 1 + n) % n) dir = -1
    }
    const trio = trioFor(items, index)
    const kept = m.slides.filter((s) => s.phase === 'leave') // already leaving: let them finish
    const live = m.slides.filter((s) => s.phase !== 'leave')
    const next: Slide[] = []

    if (dir !== 0) {
      const used = new Set<string>()
      for (const t of trio) {
        const old = live.find((s) => !used.has(s.key) && s.product.id === t.p.id && Math.abs(s.offset - t.off) <= 1)
        if (old) {
          used.add(old.key)
          next.push({ ...old, offset: t.off, phase: 'in' })
        } else {
          next.push({ key: `${t.p.id}#${m.seq++}`, product: t.p, offset: t.off, phase: 'enter', mode: 'slide', from: t.off + dir })
        }
      }
      for (const s of live) {
        if (!used.has(s.key)) kept.push({ ...s, phase: 'leave', mode: 'slide', offset: s.offset - dir })
      }
    } else {
      for (const s of live) kept.push({ ...s, phase: 'leave', mode: 'fade' })
      for (const t of trio) {
        next.push({ key: `${t.p.id}#${m.seq++}`, product: t.p, offset: t.off, phase: 'enter', mode: 'fade', from: t.off })
      }
    }
    m.listKey = listKey
    m.index = index
    m.slides = kept.concat(next)
  }

  // enter -> in, two frames later (so the start state is painted first).
  const hasEnter = m.slides.some((s) => s.phase === 'enter')
  useEffect(() => {
    if (!hasEnter) return
    let r2 = 0
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => {
        mem.current.slides = mem.current.slides.map((s) => (s.phase === 'enter' ? { ...s, phase: 'in' } : s))
        force()
      })
    })
    return () => {
      cancelAnimationFrame(r1)
      cancelAnimationFrame(r2)
    }
  })

  // Remove leaving slides once their transition is over.
  const timers = useRef<Map<string, number>>(new Map())
  useEffect(() => {
    for (const s of mem.current.slides) {
      if (s.phase !== 'leave' || timers.current.has(s.key)) continue
      const key = s.key
      timers.current.set(
        key,
        window.setTimeout(() => {
          timers.current.delete(key)
          mem.current.slides = mem.current.slides.filter((x) => x.key !== key)
          force()
        }, LEAVE_MS),
      )
    }
  })
  useEffect(() => {
    const t = timers.current
    return () => t.forEach((id) => clearTimeout(id))
  }, [])

  return m.slides
}
