import { useCallback, useEffect, useRef } from 'react'
import { menu } from '../data/menu.ts'
import { useKeyboardShift } from '../hooks/useKeyboardShift.ts'
import type { MenuState } from '../state/useMenuState.ts'
import { CloseIcon, SearchIcon } from './icons.tsx'
import './LeftPane.css'
import ProductCard from './ProductCard.tsx'

const EAGER_COUNT = 9 // first three rows load immediately, the rest lazily

const blurInput = () => {
  const a = document.activeElement as HTMLElement | null
  if (a && a.tagName === 'INPUT') a.blur()
}

export default function LeftPane({ m }: { m: MenuState }) {
  const { view, query, isSearching, list, selectedId } = m
  const { containerRef, targetRef } = useKeyboardShift<HTMLElement, HTMLDivElement>()
  const gridRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const onSelect = useCallback(
    (id: string) => {
      blurInput() // closes the keyboard once the guest has picked something
      m.select(id)
    },
    [m.select],
  )

  // Different list (category / deals / search) -> start at the top.
  const listKey = list.map((p) => p.id).join(',')
  const prevListKey = useRef(listKey)
  useEffect(() => {
    const el = gridRef.current
    if (!el) return
    if (prevListKey.current !== listKey) {
      prevListKey.current = listKey
      el.scrollTop = 0
    }
    // Keep the selected card in view (e.g. when it is chosen from the hero or a recommendation).
    const card = selectedId ? (el.querySelector(`[data-id="${selectedId}"]`) as HTMLElement | null) : null
    if (!card) return
    const kb = parseFloat(getComputedStyle(containerRef.current!).getPropertyValue('--kb-shift')) || 0
    const viewTop = el.scrollTop
    const viewBottom = viewTop + el.clientHeight - kb
    const top = card.offsetTop - 8 // .left__grid is the offsetParent
    const bottom = top + card.offsetHeight + 16
    if (top >= viewTop && bottom <= viewBottom) return
    const target = top < viewTop ? top : bottom - (viewBottom - viewTop)
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (el.scrollTo) el.scrollTo({ top: target, behavior: reduce ? 'auto' : 'smooth' })
    else el.scrollTop = target
  }, [listKey, selectedId, containerRef])

  return (
    <aside className="left" aria-label="Daftar menu" ref={containerRef}>
      <header>
        <h1 className="brand">Kedai Bersahaja</h1>
        <div className="pills" role="tablist" aria-label="Kategori">
          {menu.categories.map((c) => {
            const active = !isSearching && view.kind === 'category' && view.categoryId === c.id
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`pill pressable${active ? ' is-active' : ''}`}
                onClick={() => {
                  blurInput()
                  m.selectCategory(c.id)
                }}
              >
                {c.label}
              </button>
            )
          })}
        </div>
      </header>

      <div className="left__grid scroll-y" ref={gridRef}>
        {isSearching && list.length > 0 && (
          <p className="results-label">
            {list.length} menu cocok dengan “{query.trim()}”
          </p>
        )}
        {list.length > 0 ? (
          <div className="grid">
            {list.map((p, i) => (
              <ProductCard
                key={p.id}
                product={p}
                selected={p.id === selectedId}
                eager={i < EAGER_COUNT}
                onSelect={onSelect}
              />
            ))}
          </div>
        ) : (
          <div className="empty" role="status">
            <div className="empty__icon" aria-hidden="true">
              <SearchIcon />
            </div>
            <p className="empty__title">Belum ada menu “{query.trim()}”</p>
            <p className="empty__text">Coba kata lain, misalnya “kopi”, “teh”, atau “goreng”.</p>
            <button
              type="button"
              className="empty__btn pressable"
              onClick={() => {
                m.setQuery('')
                inputRef.current?.focus()
              }}
            >
              Hapus pencarian
            </button>
          </div>
        )}
      </div>

      <div className="search" ref={targetRef}>
        <label className="search__box">
          <SearchIcon className="search__icon" />
          <span className="visually-hidden">Cari menu</span>
          <input
            ref={inputRef}
            className="search__input"
            type="text"
            inputMode="search"
            enterKeyHint="search"
            placeholder="Cari menu…"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            value={query}
            onChange={(e) => m.setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') blurInput()
            }}
          />
          {query && (
            <button
              type="button"
              className="search__clear pressable"
              aria-label="Hapus pencarian"
              onClick={() => {
                m.setQuery('')
                blurInput()
              }}
            >
              <CloseIcon />
            </button>
          )}
        </label>
      </div>
    </aside>
  )
}
