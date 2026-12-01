import { useEffect, useRef, useState } from 'react'
import { getProduct } from '../data/menu.ts'
import type { Product } from '../data/types.ts'
import type { MenuState } from '../state/useMenuState.ts'
import type { OptionsState } from '../state/useOptions.ts'
import OptionGroups from './OptionGroups.tsx'
import Price from './Price.tsx'
import ProductImage from './ProductImage.tsx'
import './Sheet.css'

/** Re-runs a short fade/slide-in (transform + opacity) whenever `key` changes. */
function useEnter(key: string | null) {
  const [pre, setPre] = useState(false)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    setPre(true)
    let r2 = 0
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => setPre(false))
    })
    return () => {
      cancelAnimationFrame(r1)
      cancelAnimationFrame(r2)
    }
  }, [key])
  return pre ? ' is-pre' : ''
}

/** Fixed bottom sheet (not draggable): description + price-preview options, recommendations. */
export default function Sheet({ m, options, resetKey }: { m: MenuState; options: OptionsState; resetKey: number }) {
  // Nothing on the stage (empty search / deals / category) -> no product details either.
  const p = m.list.length ? m.selected : null
  const pid = p ? p.id : null
  const recs = p ? (p.recommendationIds.map(getProduct).filter(Boolean) as Product[]).slice(0, 4) : []
  const mainRef = useRef<HTMLDivElement>(null)
  const recsRef = useRef<HTMLDivElement>(null)
  const enter = useEnter(pid)

  // Bottom fade = "there is more below"; hidden once scrolled to the end (or nothing to scroll).
  const [atEnd, setAtEnd] = useState(false)
  const checkEnd = () => {
    const el = mainRef.current
    if (!el) return
    const end = el.scrollTop + el.clientHeight >= el.scrollHeight - 4
    setAtEnd((prev) => (prev === end ? prev : end))
  }

  // New product or idle reset -> back to the top.
  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0
    if (recsRef.current) recsRef.current.scrollLeft = 0
    checkEnd()
  }, [pid, resetKey])
  // Options can change the content height (no layout shift, but re-check the fade).
  useEffect(checkEnd)

  return (
    <section className="sheet" aria-label="Detail produk">
      <div className={`sheet__mainwrap${atEnd ? ' is-at-end' : ''}`}>
        <div className="sheet__main scroll-y" ref={mainRef} onScroll={checkEnd}>
          {p && (
            <div className={`sheet__content${enter}`}>
              <p className="sheet__long">{p.longDescription}</p>
              <OptionGroups product={p} options={options} />
            </div>
          )}
          <p className="sheet__note">Ini hanya menu. Silakan pesan langsung ke kasir.</p>
        </div>
      </div>
      <aside className="sheet__recs" aria-labelledby="recs-title">
        {p && (
          <h3 className="recs__title" id="recs-title">
            Rekomendasi
          </h3>
        )}
        <div className={`recs__row scroll-x${enter}`} ref={recsRef}>
          {recs.map((r) => (
            <button type="button" className="rec pressable" key={r.id} onClick={() => m.select(r.id)}>
              <ProductImage product={r} size="thumb" className="rec__img" />
              <span className="rec__name">{r.name}</span>
              <Price product={r} className="rec__price" />
            </button>
          ))}
        </div>
      </aside>
    </section>
  )
}
