import { useEffect, useRef, useState } from 'react'
import type { Product } from '../data/types.ts'
import Price from './Price.tsx'

const OUT_MS = 140

const prefersReducedMotion = () =>
  !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Price that fades/slides when its amount changes: the old number fades up and out,
 * the new one slides up into place. Transform + opacity only, via CSS transitions.
 */
export default function AnimatedPrice({ product, amount, className = '' }: { product: Product; amount: number; className?: string }) {
  const [shown, setShown] = useState(amount)
  const [phase, setPhase] = useState<'idle' | 'out' | 'pre'>('idle')
  const raf = useRef(0)

  useEffect(() => {
    if (amount === shown) {
      // e.g. Besar then quickly back to Kecil: the fade-out was cancelled, show it again.
      setPhase('idle')
      return
    }
    if (prefersReducedMotion()) {
      setShown(amount)
      return
    }
    setPhase('out')
    const t = window.setTimeout(() => {
      setShown(amount)
      setPhase('pre') // jump below, no transition...
      raf.current = requestAnimationFrame(() => {
        // ...then on the next frames transition into place.
        raf.current = requestAnimationFrame(() => setPhase('idle'))
      })
    }, OUT_MS)
    return () => {
      clearTimeout(t)
      cancelAnimationFrame(raf.current)
    }
    // `shown` intentionally omitted: only a new amount starts an animation.
  }, [amount])

  return (
    <span className={`price-anim ${className}${phase === 'idle' ? '' : ` is-${phase}`}`} aria-live="polite">
      <Price product={product} amount={shown} />
    </span>
  )
}
