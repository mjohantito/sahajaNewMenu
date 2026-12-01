import { useEffect, useRef, useState } from 'react'
import { getProduct, thumbUrl } from '../data/menu.ts'
import type { Product } from '../data/types.ts'
import type { Theme } from '../hooks/useTheme.ts'
import type { MenuState } from '../state/useMenuState.ts'
import type { OptionsState } from '../state/useOptions.ts'
import HeroCarousel from './HeroCarousel.tsx'
import { MoonIcon, SparkleIcon, SunIcon } from './icons.tsx'
import OptionGroups from './OptionGroups.tsx'
import Price from './Price.tsx'
import './ProductCard.css'
import './RightPane.css'

type Props = { m: MenuState; options: OptionsState; theme: Theme; onToggleTheme: () => void }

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

export default function RightPane({ m, options, theme, onToggleTheme }: Props) {
  const isDark = theme === 'dark'
  const p = m.selected
  const pid = p ? p.id : null
  const recs = p ? (p.recommendationIds.map(getProduct).filter(Boolean) as Product[]).slice(0, 4) : []
  // If a search has no results, keep showing the selected product in the hero.
  const heroItems = m.list.length ? m.list : p ? [p] : []

  const mainRef = useRef<HTMLDivElement>(null)
  const recsRef = useRef<HTMLDivElement>(null)
  const enter = useEnter(pid)

  // New product -> sheet content back to the top.
  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0
    if (recsRef.current) recsRef.current.scrollTop = 0
  }, [pid])

  return (
    <main className="right">
      <div className="topbar">
        <button className="deals pressable" type="button">
          <SparkleIcon className="deals__icon" />
          <span>DEALS</span>
        </button>
        <button
          className="theme-toggle pressable"
          type="button"
          onClick={onToggleTheme}
          aria-pressed={isDark}
        >
          {isDark ? <SunIcon className="theme-toggle__icon" /> : <MoonIcon className="theme-toggle__icon" />}
          <span>{isDark ? 'Mode terang' : 'Mode gelap'}</span>
        </button>
      </div>

      <HeroCarousel items={heroItems} selectedId={pid} selectedTotal={options.total} onSelect={m.select} />

      <section className="sheet" aria-label="Detail produk">
        <div className="sheet__main scroll-y" ref={mainRef}>
          {p && (
            <div className={`sheet__content${enter}`}>
              <h3 className="sheet__title">{p.name}</h3>
              <p className="sheet__long">{p.longDescription}</p>
              <OptionGroups product={p} options={options} />
            </div>
          )}
          <p className="sheet__note">Ini hanya menu. Silakan pesan langsung ke kasir.</p>
        </div>
        <aside className="sheet__recs" aria-labelledby="recs-title">
          <h4 className="recs__title" id="recs-title">
            Rekomendasi
          </h4>
          <div className={`recs__list scroll-y${enter}`} ref={recsRef}>
            {recs.map((r) => (
              <button type="button" className="card rec pressable" key={r.id} onClick={() => m.select(r.id)}>
                <div className="card__img">
                  <img src={thumbUrl(r)} alt="" width={600} height={600} loading="lazy" decoding="async" draggable={false} />
                  {r.promo && <span className="badge">Promo</span>}
                </div>
                <div className="rec__text">
                  <div className="card__name">{r.name}</div>
                  <Price product={r} className="card__price" />
                </div>
              </button>
            ))}
          </div>
        </aside>
      </section>
    </main>
  )
}
