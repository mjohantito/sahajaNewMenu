import './RightPane.css'
import './ProductCard.css'
import type { Theme } from '../hooks/useTheme.ts'
import { MoonIcon, SparkleIcon, SunIcon } from './icons.tsx'

type Props = { theme: Theme; onToggleTheme: () => void }

// Phase 1: static placeholders for hero + sheet. Real content arrives in phase 3.
export default function RightPane({ theme, onToggleTheme }: Props) {
  const isDark = theme === 'dark'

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
        <div className="hero__track">
          {['A', 'B'].map((k) => (
            <div className="hero__slide" key={k}>
              <div className="hero__img">
                <div className="ph">Foto Produk {k}</div>
              </div>
              <div className="hero__info">
                <h2 className="hero__name">Nama Produk {k}</h2>
                <p className="hero__desc">Deskripsi singkat produk tampil di sini.</p>
                <p className="hero__price">18rb</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="sheet" aria-label="Detail produk">
        <div className="sheet__main scroll-y">
          <h3 className="sheet__title">Nama Produk A</h3>
          <p className="sheet__long">
            Deskripsi panjang produk: asal biji, cara seduh, rasa, dan saran penyajian. Teks ini
            hanya contoh dan akan diganti dengan data menu.
          </p>
          <div className="opt">
            <div className="opt__label">Ukuran</div>
            <div className="chips">
              <span className="chip is-active">Besar</span>
              <span className="chip">Kecil</span>
            </div>
          </div>
          <div className="opt">
            <div className="opt__label">Gula</div>
            <div className="chips">
              <span className="chip">Less Sugar</span>
              <span className="chip">Half Sugar</span>
              <span className="chip is-active">Normal</span>
            </div>
          </div>
          <p className="sheet__note">Ini hanya menu. Silakan pesan langsung ke kasir.</p>
        </div>
        <aside className="sheet__recs">
          <h4 className="recs__title">Rekomendasi</h4>
          <div className="recs__list scroll-y">
            {['C', 'D', 'E'].map((k) => (
              <div className="card rec" key={k}>
                <div className="card__img">
                  <div className="ph">Foto</div>
                </div>
                <div className="rec__text">
                  <div className="card__name">Produk {k}</div>
                  <div className="card__price">10rb</div>
                </div>
              </div>
            ))}
          </div>
        </aside>
      </section>
    </main>
  )
}
