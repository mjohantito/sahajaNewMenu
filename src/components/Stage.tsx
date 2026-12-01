import { useEffect, useRef, type MouseEvent } from 'react'
import { basePrice } from '../data/menu.ts'
import type { Product } from '../data/types.ts'
import AnimatedPrice from './AnimatedPrice.tsx'
import ProductImage from './ProductImage.tsx'
import './Stage.css'
import { useCarouselSlides, type Slide } from './useCarouselSlides.ts'

type Props = {
  items: Product[]
  selectedId: string | null
  /** Price of the selected product including option deltas. */
  selectedTotal: number
  onSelect: (id: string) => void
}

// Gesture tuning
const AXIS_LOCK_PX = 8 // movement before we decide horizontal vs vertical
const FOLLOW = 0.55 // drag-follow: the track moves at ~half the finger's speed...
const FOLLOW_MAX = 0.5 // ...and at most half a slot
const COMMIT_DIST = 0.22 // fraction of a slot that always counts as a swipe
const COMMIT_VELOCITY = 0.35 // px/ms over the last ~100ms that counts as a flick
const GHOST_CLICK_MS = 450 // ignore the click the browser fires after a drag

/**
 * Hero stage: index-based looping carousel (no scroll-linked effects).
 * Selection is the single source of truth: a swipe or a neighbour tap calls onSelect(),
 * and the slides re-render from the selected index (see useCarouselSlides). That is what
 * keeps stage, rail and sheet in sync no matter how fast the swipes come.
 */
export default function Stage({ items, selectedId, selectedTotal, onSelect }: Props) {
  const n = items.length
  const index = Math.max(0, items.findIndex((p) => p.id === selectedId))
  const slides = useCarouselSlides(items, index)

  const stageRef = useRef<HTMLElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const suppressUntil = useRef(0)
  // Latest values for the native event handlers.
  const live = useRef({ items, index, onSelect })
  live.current = { items, index, onSelect }

  useEffect(() => {
    const stage = stageRef.current
    const track = trackRef.current
    if (!stage || !track) return

    let pointerId = -1
    let x0 = 0
    let y0 = 0
    let axis: '' | 'x' | 'y' = ''
    let dx = 0
    let samples: { x: number; t: number }[] = []

    const slotPx = () => {
      const s = stage.querySelector('.slide') as HTMLElement | null
      return s ? s.offsetWidth : stage.clientWidth * 0.4
    }
    const setFollow = (px: number) => {
      track.style.transform = px ? `translate3d(${px}px, 0, 0)` : ''
    }
    const endDrag = (commit: boolean) => {
      document.removeEventListener('pointermove', move)
      document.removeEventListener('pointerup', up)
      document.removeEventListener('pointercancel', cancel)
      const wasX = axis === 'x'
      pointerId = -1
      axis = ''
      if (!wasX) return
      // Spring back: CSS transition on the track (inline "none" removed), in step with the slides.
      track.style.transition = ''
      track.style.willChange = ''
      setFollow(0)
      stage.classList.remove('is-dragging')
      suppressUntil.current = Date.now() + GHOST_CLICK_MS
      if (!commit) return
      const { items: list, index: i, onSelect: select } = live.current
      const len = list.length
      if (len < 2) return
      const dir = dx < 0 ? 1 : -1 // finger to the left = next product
      select(list[(i + dir + len) % len].id)
    }
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return
      const mx = e.clientX - x0
      const my = e.clientY - y0
      if (!axis) {
        if (Math.abs(mx) < AXIS_LOCK_PX && Math.abs(my) < AXIS_LOCK_PX) return
        if (Math.abs(my) > Math.abs(mx)) {
          endDrag(false) // vertical: not ours
          return
        }
        axis = 'x'
        stage.classList.add('is-dragging') // pauses float + steam
        track.style.transition = 'none'
        track.style.willChange = 'transform' // only for the duration of the drag
      }
      dx = mx
      const now = Date.now()
      samples.push({ x: e.clientX, t: now })
      while (samples.length > 2 && now - samples[0].t > 100) samples.shift()
      const max = slotPx() * FOLLOW_MAX
      setFollow(Math.max(-max, Math.min(max, dx * FOLLOW)))
    }
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return
      let v = 0
      if (samples.length >= 2) {
        const a = samples[0]
        const b = samples[samples.length - 1]
        v = (b.x - a.x) / Math.max(1, b.t - a.t)
      }
      const far = Math.abs(dx) > slotPx() * COMMIT_DIST
      const fast = Math.abs(v) > COMMIT_VELOCITY && (v < 0) === (dx < 0)
      endDrag(far || fast)
    }
    const cancel = (e: PointerEvent) => {
      if (e.pointerId === pointerId) endDrag(false)
    }
    const down = (e: PointerEvent) => {
      if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return
      if (pointerId !== -1) endDrag(false) // a lost pointerup must never wedge the gesture
      pointerId = e.pointerId
      x0 = e.clientX
      y0 = e.clientY
      dx = 0
      axis = ''
      samples = [{ x: e.clientX, t: Date.now() }]
      document.addEventListener('pointermove', move, { passive: true })
      document.addEventListener('pointerup', up, { passive: true })
      document.addEventListener('pointercancel', cancel, { passive: true })
    }

    stage.addEventListener('pointerdown', down, { passive: true })
    return () => {
      stage.removeEventListener('pointerdown', down)
      document.removeEventListener('pointermove', move)
      document.removeEventListener('pointerup', up)
      document.removeEventListener('pointercancel', cancel)
    }
  }, [])

  // The click that follows a drag must not select the neighbour under the finger.
  const onClickCapture = (e: MouseEvent) => {
    if (Date.now() < suppressUntil.current) {
      e.stopPropagation()
      e.preventDefault()
    }
  }

  return (
    <section
      className="stage"
      ref={stageRef}
      aria-label="Produk terpilih"
      aria-roledescription="carousel"
      onClickCapture={onClickCapture}
    >
      <div className="stage__track" ref={trackRef}>
        {slides.map((s) => (
          <SlideView
            key={s.key}
            slide={s}
            total={s.offset === 0 && s.phase !== 'leave' ? selectedTotal : basePrice(s.product)}
            position={`${items.indexOf(s.product) + 1} dari ${n}`}
            onTap={s.phase === 'in' && Math.abs(s.offset) === 1 ? () => onSelect(s.product.id) : undefined}
          />
        ))}
      </div>
    </section>
  )
}

function SlideView({ slide, total, position, onTap }: { slide: Slide; total: number; position: string; onTap?: () => void }) {
  const { product: p, phase, mode } = slide
  const entering = phase === 'enter'
  const leaving = phase === 'leave'
  const offset = entering ? slide.from : slide.offset
  const active = slide.offset === 0 && !leaving
  const hidden = entering || leaving
  const cls = [
    'slide',
    offset === 0 ? 'is-center' : 'is-side',
    active ? 'is-active' : '',
    hidden ? 'is-hidden' : '',
    entering ? 'no-trans' : '',
    entering && mode === 'fade' ? 'is-fade-in' : '',
    leaving ? 'is-leaving' : '',
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <div
      className={cls}
      style={{ transform: `translate3d(${offset * 100}%, 0, 0)${entering && mode === 'fade' ? ' scale(0.96)' : ''}` }}
      aria-hidden={!active}
      aria-roledescription="slide"
      aria-label={position}
      onClick={onTap}
    >
      <div className="slide__visual">
        <div className="slide__shadow" aria-hidden="true" />
        <div className="slide__float">
          <ProductImage product={p} size="hero" eager alt={active ? p.name : ''} />
          {p.hot && active && (
            <div className="steam" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <svg key={i} className="steam__wisp" viewBox="0 0 20 60" width="20" height="60">
                  <path d="M10 58c-7-9 7-15 0-24s7-15 0-24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
                </svg>
              ))}
            </div>
          )}
        </div>
        {p.promo && <span className="badge slide__badge">Promo</span>}
      </div>
      <div className="slide__text">
        <h2 className="slide__name">{p.name}</h2>
        <p className="slide__desc">{p.shortDescription}</p>
        <AnimatedPrice product={p} amount={total} className="slide__price" />
      </div>
    </div>
  )
}
