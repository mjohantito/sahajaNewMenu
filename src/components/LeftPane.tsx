import { useState } from 'react'
import './LeftPane.css'
import './ProductCard.css'
import { SearchIcon } from './icons.tsx'

// Phase 1: static placeholders. Real data arrives in phase 2.
const CATEGORIES = [
  { id: 'kopi', label: 'Kopi' },
  { id: 'non-kopi', label: 'Non-kopi' },
  { id: 'snack', label: 'Snack' },
]
const PLACEHOLDERS = Array.from({ length: 12 }, (_, i) => ({
  id: `p${i}`,
  name: `Nama Produk ${String.fromCharCode(65 + (i % 26))}`,
  price: i % 3 === 1 ? '12,5rb' : '10rb',
}))

export default function LeftPane() {
  const [category, setCategory] = useState('kopi')
  const [selected, setSelected] = useState('p0')

  return (
    <aside className="left" aria-label="Daftar menu">
      <header>
        <h1 className="brand">Kedai Bersahaja</h1>
        <div className="pills" role="tablist" aria-label="Kategori">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              role="tab"
              aria-selected={category === c.id}
              className={`pill pressable${category === c.id ? ' is-active' : ''}`}
              onClick={() => setCategory(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>
      </header>

      <div className="left__grid scroll-y">
        <div className="grid">
          {PLACEHOLDERS.map((p) => (
            <button
              key={p.id}
              className={`card pressable${selected === p.id ? ' is-selected' : ''}`}
              onClick={() => setSelected(p.id)}
            >
              <div className="card__img">
                <div className="ph">Foto</div>
              </div>
              <div className="card__name">{p.name}</div>
              <div className="card__price">{p.price}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="search">
        <label className="search__box">
          <SearchIcon className="search__icon" />
          <span className="visually-hidden">Cari menu</span>
          <input
            className="search__input"
            type="search"
            placeholder="Cari menu…"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
          />
        </label>
      </div>
    </aside>
  )
}
