import { useEffect, useLayoutEffect, useRef } from 'react'
import { basePrice, imageUrl } from '../data/menu.ts'
import type { Product } from '../data/types.ts'
import AnimatedPrice from './AnimatedPrice.tsx'
import './HeroCarousel.css'

type Props = {
  items: Product[]
  selectedId: string | null
  /** Price of the selected product including option deltas. */
  selectedTotal: number
  onSelect: (id: string) => void
}

const SETTLE_MS = 120 // no scroll events for this long = the swipe/snap has finished

const prefersReducedMotion = () =>
  !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Horizontal snap carousel over the current list. Native scrolling + CSS scroll-snap
 * (no JS animation), one product per swipe (scroll-snap-stop: always).
 *
 * Sync rules (the hero, grid and sheet must never disagree):
 *  - Carousel -> selection: only when scrolling has settled AND no finger is down.
 *  - Selection -> carousel: when the selected index differs from the visible one, scroll
 *    there. While a programmatic scroll is running, settle results are ignored (`target`),
 *    so a late settle from an earlier swipe can never overwrite a newer tap in the grid.
 *  - A new touch on the hero cancels any programmatic target.
 *  - If the selection changes elsewhere (grid tap) while a finger is on the hero, that
 *    explicit tap wins: on lift we scroll to it instead of selecting what is visible.
 *  - Finger-lift is detected on the document from the remaining touches, so a lost
 *    touchend (multi-touch, browser cancel) can never leave `dragging` stuck.
 */
export default function HeroCarousel({ items, selectedId, selectedTotal, onSelect }: Props) {
  const trackRef = useRef<HTMLDivElement>(null)
  const st = useRef({ target: -1, dragging: false, pendingExternal: false, timer: 0 })
  // Latest values for the timer/event callbacks.
  const live = useRef({ items, selectedId, onSelect })
  live.current = { items, selectedId, onSelect }

  const selIndex = Math.max(0, items.findIndex((p) => p.id === selectedId))
  const liveIndex = useRef(selIndex)
  liveIndex.current = selIndex
  const listKey = items.map((p) => p.id).join(',')
  const prevKey = useRef('')

  const slideAt = (i: number) => {
    const el = trackRef.current
    return el ? (el.children[i] as HTMLElement | undefined) : undefined
  }
  const indexAt = () => {
    const el = trackRef.current
    const first = slideAt(0)
    if (!el || !first || !first.offsetWidth) return 0
    const i = Math.round(el.scrollLeft / first.offsetWidth)
    return Math.min(Math.max(i, 0), live.current.items.length - 1)
  }
  const scrollToIndex = (i: number, smooth: boolean) => {
    const el = trackRef.current
    const slide = slideAt(i)
    if (!el || !slide) return
    const left = slide.offsetLeft
    if (Math.abs(el.scrollLeft - left) < 2) {
      st.current.target = -1
      return
    }
    st.current.target = i
    if (smooth && el.scrollTo && !prefersReducedMotion()) el.scrollTo({ left, behavior: 'smooth' })
    else el.scrollLeft = left
  }

  // Selection or list changed -> bring the carousel to the selected product.
  // Layout effect: on a list change we jump before paint, so no wrong product flashes.
  useLayoutEffect(() => {
    if (prevKey.current !== listKey) {
      prevKey.current = listKey
      st.current.target = -1
      scrollToIndex(selIndex, false)
      return
    }
    if (st.current.dragging) {
      // Changed elsewhere while a finger is on the hero: apply it when the finger lifts.
      if (indexAt() !== selIndex) st.current.pendingExternal = true
      return
    }
    if (indexAt() !== selIndex || st.current.target !== -1) scrollToIndex(selIndex, true)
  }, [listKey, selIndex])

  useEffect(() => {
    const el = trackRef.current
    if (!el) return
    const s = st.current

    const settle = () => {
      if (s.dragging) return
      const i = indexAt()
      if (s.target !== -1) {
        // A programmatic scroll was running. If it got interrupted (e.g. snap fought it),
        // finish it instantly instead of selecting whatever is half-visible.
        if (i !== s.target) {
          const slide = slideAt(s.target)
          if (slide) el.scrollLeft = slide.offsetLeft
        }
        s.target = -1
        return
      }
      const { items: list, selectedId: sel, onSelect: select } = live.current
      const p = list[i]
      if (p && p.id !== sel) select(p.id)
    }
    const arm = () => {
      clearTimeout(s.timer)
      s.timer = window.setTimeout(settle, SETTLE_MS)
    }
    const down = () => {
      s.dragging = true
      s.target = -1 // the guest's finger takes over from any programmatic scroll
      s.pendingExternal = false
      clearTimeout(s.timer)
    }
    // Any touch ending anywhere: still a finger on the hero?
    const anyUp = (e: TouchEvent) => {
      if (!s.dragging) return
      const touches = e.touches
      for (let i = 0; i < touches.length; i++) {
        if (el.contains(touches[i].target as Node)) return
      }
      s.dragging = false
      if (s.pendingExternal) {
        s.pendingExternal = false
        const slide = slideAt(liveIndex.current)
        if (slide) {
          s.target = liveIndex.current
          if (el.scrollTo && !prefersReducedMotion()) el.scrollTo({ left: slide.offsetLeft, behavior: 'smooth' })
          else el.scrollLeft = slide.offsetLeft
        }
      }
      arm() // momentum/snap scroll events keep re-arming until it really stops
    }

    el.addEventListener('scroll', arm, { passive: true })
    el.addEventListener('touchstart', down, { passive: true })
    document.addEventListener('touchend', anyUp, { passive: true, capture: true })
    document.addEventListener('touchcancel', anyUp, { passive: true, capture: true })
    return () => {
      clearTimeout(s.timer)
      el.removeEventListener('scroll', arm)
      el.removeEventListener('touchstart', down)
      document.removeEventListener('touchend', anyUp, { capture: true })
      document.removeEventListener('touchcancel', anyUp, { capture: true })
    }
  }, [])

  return (
    <section className="hero" aria-label="Produk terpilih" aria-roledescription="carousel">
      <div className="hero__track scroll-x" ref={trackRef}>
        {items.map((p, i) => {
          const isSel = i === selIndex
          return (
            <div
              key={p.id}
              className={`hero__slide${isSel ? ' is-current' : ''}`}
              aria-roledescription="slide"
              aria-label={`${i + 1} dari ${items.length}`}
              aria-hidden={!isSel}
              onClick={isSel ? undefined : () => onSelect(p.id)}
            >
              <div className="hero__img">
                <img
                  src={imageUrl(p)}
                  alt={isSel ? p.name : ''}
                  width={1000}
                  height={1000}
                  loading={Math.abs(i - selIndex) <= 1 ? 'eager' : 'lazy'}
                  decoding="async"
                  draggable={false}
                />
                {p.promo && <span className="badge hero__badge">Promo</span>}
              </div>
              <div className="hero__info">
                <h2 className="hero__name">{p.name}</h2>
                <p className="hero__desc">{p.shortDescription}</p>
                <AnimatedPrice product={p} amount={isSel ? selectedTotal : basePrice(p)} className="hero__price" />
              </div>
            </div>
          )
        })}
        {/* Lets the last slide snap to the start like the others (no peek after it). */}
        <div className="hero__spacer" aria-hidden="true" />
      </div>
    </section>
  )
}
