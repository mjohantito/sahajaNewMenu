import { useEffect, useRef } from 'react'
import type { MenuState } from '../state/useMenuState.ts'
import { ensureVisible } from '../utils/scroll.ts'
import ProductImage from './ProductImage.tsx'
import './Rail.css'

const EAGER_COUNT = 8

const blurInput = () => {
  const a = document.activeElement as HTMLElement | null
  if (a && a.tagName === 'INPUT') a.blur()
}

/** Slim vertical thumbnail rail: current category, deals or search results. */
export default function Rail({ m, resetKey }: { m: MenuState; resetKey: number }) {
  const { list, selectedId, isSearching, query } = m
  const ref = useRef<HTMLDivElement>(null)

  // New list -> back to top. Selection -> keep its thumbnail visible.
  const listKey = list.map((p) => p.id).join(',')
  const prevKey = useRef(listKey)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (prevKey.current !== listKey) {
      prevKey.current = listKey
      el.scrollTop = 0
    }
    const item = selectedId ? (el.querySelector(`[data-id="${selectedId}"]`) as HTMLElement | null) : null
    if (item) ensureVisible(el, item, 'y', 12)
  }, [listKey, selectedId])

  // Idle reset: back to the top even when the list itself did not change.
  useEffect(() => {
    if (resetKey && ref.current) ref.current.scrollTop = 0
  }, [resetKey])

  return (
    <nav className="rail scroll-y" ref={ref} aria-label="Daftar produk">
      {list.map((p, i) => {
        const sel = p.id === selectedId
        return (
          <button
            key={p.id}
            type="button"
            data-id={p.id}
            className={`rail__item pressable${sel ? ' is-selected' : ''}`}
            aria-pressed={sel}
            onClick={() => {
              blurInput()
              m.select(p.id)
            }}
          >
            <span className="rail__thumb">
              <ProductImage product={p} size="thumb" eager={i < EAGER_COUNT} />
              {p.promo && <span className="rail__promo" aria-label="Promo">%</span>}
            </span>
            <span className="rail__name">{p.name}</span>
          </button>
        )
      })}
      {list.length === 0 && isSearching && (
        <div className="rail__empty" role="status">
          <p className="rail__empty-title">Tidak ketemu</p>
          <p className="rail__empty-text">Belum ada menu “{query.trim()}”. Coba kata lain.</p>
          <button type="button" className="rail__empty-btn pressable" onClick={() => m.setQuery('')}>
            Hapus
          </button>
        </div>
      )}
    </nav>
  )
}
