import { useEffect, useRef, type MouseEvent } from 'react'
import { basePrice, formatPrice, promoSaving } from '../data/menu.ts'
import type { Product } from '../data/types.ts'
import AnimatedPrice from './AnimatedPrice.tsx'
import { GridIcon, SearchIcon, SparkleIcon } from './icons.tsx'
import ProductImage from './ProductImage.tsx'
import './Stage.css'
import { loops, useCarouselSlides, type SlideState } from './useCarouselSlides.ts'

export type EmptyInfo = {
  icon: 'search' | 'deals' | 'menu'
  title: string
  text: string
  action?: { label: string; onClick: () => void }
}

type Props = {
  items: Product[]
  selectedId: string | null
  /** Price of the selected product including option deltas. */
  selectedTotal: number
  onSelect: (id: string) => void
  /** Shown when `items` is empty (no search results, no promos, empty category). */
  empty: EmptyInfo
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
export default function Stage({ items, selectedId, selectedTotal, onSelect, empty }: Props) {
  const n = items.length
  const index = Math.max(0, items.findIndex((p) => p.id === selectedId))
  // Direction of the selection the carousel itself is about to make (swipe or neighbour tap).
  const dirHint = useRef(0)
  const layers = useCarouselSlides(items, index, dirHint)

  const stageRef = useRef<HTMLElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const suppressUntil = useRef(0)
  // Latest values for the native event handlers.
  const live = useRef({ items, index, onSelect, dirHint })
  live.current = { items, index, onSelect, dirHint }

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
      const { items: list, index: i, onSelect: select, dirHint: hint } = live.current
      const len = list.length
      // Same path for both directions, only the sign differs.
      const dir = dx < 0 ? 1 : -1 // finger to the left = next product
      const target = loops(len) ? (i + dir + len) % len : i + dir
      if (target < 0 || target >= len) return // 2 products, no loop: nothing on that side
      hint.current = dir
      select(list[target].id)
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
      // Edge of a non-looping list: only a slight rubber-band, so it reads as "nothing there".
      const { items: list, index: i } = live.current
      const edge = !loops(list.length) && (dx > 0 ? i === 0 : i === list.length - 1)
      const f = edge ? 0.15 : FOLLOW
      setFollow(Math.max(-max, Math.min(max, dx * f)))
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
      if (live.current.items.length < 2) return // one product: swiping disabled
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
        {layers.map((layer) => (
          <div key={layer.gen} className={`stage__layer${layer.leaving ? ' is-leaving' : ''}`}>
            {layer.slides.map((sl) => {
              const active = sl.off === 0 && !layer.leaving
              const side = Math.abs(sl.off) === 1 && !layer.leaving && !sl.hidden
              return (
                <SlideView
                  key={sl.key}
                  slide={sl}
                  active={active}
                  fadeIn={layer.enter}
                  total={active ? selectedTotal : basePrice(sl.product)}
                  position={`${items.indexOf(sl.product) + 1} dari ${n}`}
                  onTap={
                    side
                      ? () => {
                          dirHint.current = sl.off // tapping the right one = +1, left = -1
                          onSelect(sl.product.id)
                        }
                      : undefined
                  }
                />
              )
            })}
          </div>
        ))}
      </div>
      {n === 0 && (
        <div className="stage__empty" role="status">
          {empty.icon === 'deals' ? (
            <SparkleIcon className="stage__empty-icon stage__empty-icon--deals" />
          ) : empty.icon === 'menu' ? (
            <GridIcon className="stage__empty-icon" />
          ) : (
            <SearchIcon className="stage__empty-icon" />
          )}
          <p className="stage__empty-title">{empty.title}</p>
          <p className="stage__empty-text">{empty.text}</p>
          {empty.action && (
            <button type="button" className="stage__empty-btn pressable" onClick={empty.action.onClick}>
              {empty.action.label}
            </button>
          )}
        </div>
      )}
    </section>
  )
}

type SlideProps = { slide: SlideState; active: boolean; fadeIn: boolean; total: number; position: string; onTap?: () => void }

function SlideView({ slide, active, fadeIn, total, position, onTap }: SlideProps) {
  const { product: p, off, displayed, hidden, noTrans } = slide
  const cls = [
    'slide',
    off === 0 ? 'is-center' : 'is-side',
    active ? 'is-active' : '',
    hidden ? 'is-hidden' : '',
    noTrans ? 'no-trans' : '',
    fadeIn ? 'is-fade-in' : '',
  ]
    .filter(Boolean)
    .join(' ')
  const style = {
    transform: `translate3d(${off * 100}%, 0, 0)${fadeIn ? ' scale(0.96)' : ''}`,
    display: displayed ? undefined : 'none',
  }
  // Far-away slides stay mounted (stable DOM order) but empty: no image to load or paint.
  if (!displayed) return <div className={cls} style={style} aria-hidden="true" />
  return (
    <div
      className={cls}
      style={style}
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
        {p.promo && <span className="badge slide__badge">Promo · hemat {formatPrice(promoSaving(p))}</span>}
      </div>
      <div className="slide__text">
        <h2 className="slide__name">{p.name}</h2>
        <p className="slide__desc">{p.shortDescription}</p>
        <AnimatedPrice product={p} amount={total} className="slide__price" />
      </div>
    </div>
  )
}
