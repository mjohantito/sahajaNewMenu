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
  const { list, selectedId, isSearching, view } = m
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
      {/* Small caption so the guest knows what the rail lists when no pill is active. */}
      {(isSearching || view.kind === 'deals') && list.length > 0 && (
        <p className={`rail__caption${isSearching ? '' : ' rail__caption--deals'}`}>
          {isSearching ? `${list.length} hasil` : 'Promo'}
        </p>
      )}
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
      {list.length === 0 && (
        <p className="rail__empty" role="status">
          {isSearching ? 'Tidak ada hasil' : view.kind === 'deals' ? 'Belum ada promo' : 'Belum ada menu'}
        </p>
      )}
    </nav>
  )
}
