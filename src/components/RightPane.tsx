import { formatDelta, getProduct, imageUrl, thumbUrl } from '../data/menu.ts'
import type { Theme } from '../hooks/useTheme.ts'
import type { MenuState } from '../state/useMenuState.ts'
import { MoonIcon, SparkleIcon, SunIcon } from './icons.tsx'
import Price from './Price.tsx'
import './ProductCard.css'
import './RightPane.css'

type Props = { m: MenuState; theme: Theme; onToggleTheme: () => void }

// Phase 2: hero + sheet follow the selected product. Phase 3 turns the hero into a swipeable
// carousel and makes the option chips interactive (price preview).
export default function RightPane({ m, theme, onToggleTheme }: Props) {
  const isDark = theme === 'dark'
  const p = m.selected
  const idx = p ? m.list.findIndex((x) => x.id === p.id) : -1
  const next = idx >= 0 ? m.list[idx + 1] : undefined
  const recs = p ? p.recommendationIds.map(getProduct).filter(Boolean).slice(0, 4) : []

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

      <section className="hero" aria-label="Produk terpilih">
        {p && (
          <div className="hero__track">
            {[p, next].map(
              (item) =>
                item && (
                  <div className="hero__slide" key={item.id}>
                    <div className="hero__img">
                      <img src={imageUrl(item)} alt={item.name} width={1000} height={1000} decoding="async" />
                    </div>
                    <div className="hero__info">
                      <h2 className="hero__name">{item.name}</h2>
                      <p className="hero__desc">{item.shortDescription}</p>
                      <Price product={item} className="hero__price" />
                    </div>
                  </div>
                ),
            )}
          </div>
        )}
      </section>

      <section className="sheet" aria-label="Detail produk">
        <div className="sheet__main scroll-y">
          {p && (
            <>
              <h3 className="sheet__title">{p.name}</h3>
              <p className="sheet__long">{p.longDescription}</p>
              {p.optionGroups.map((g) => (
                <div className="opt" key={g.id}>
                  <div className="opt__label">
                    {g.label}
                    {g.type === 'multi' && <span className="opt__hint"> · boleh lebih dari satu</span>}
                  </div>
                  <div className="chips">
                    {g.choices.map((c) => (
                      <span className={`chip${c.default ? ' is-active' : ''}`} key={c.id}>
                        {c.label}
                        {c.priceDelta > 0 && <span className="chip__delta">{formatDelta(c.priceDelta)}</span>}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </>
          )}
          <p className="sheet__note">Ini hanya menu. Silakan pesan langsung ke kasir.</p>
        </div>
        <aside className="sheet__recs">
          <h4 className="recs__title">Rekomendasi</h4>
          <div className="recs__list scroll-y">
            {recs.map(
              (r) =>
                r && (
                  <button type="button" className="card rec pressable" key={r.id} onClick={() => m.select(r.id)}>
                    <div className="card__img">
                      <img src={thumbUrl(r)} alt="" width={600} height={600} loading="lazy" decoding="async" />
                      {r.promo && <span className="badge">Promo</span>}
                    </div>
                    <div className="rec__text">
                      <div className="card__name">{r.name}</div>
                      <Price product={r} className="card__price" />
                    </div>
                  </button>
                ),
            )}
          </div>
        </aside>
      </section>
    </main>
  )
}
