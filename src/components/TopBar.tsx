import { useEffect, useRef, useState } from 'react'
import { useLongPress } from '../hooks/useLongPress.ts'
import { menu } from '../data/menu.ts'
import type { Theme } from '../hooks/useTheme.ts'
import type { MenuState } from '../state/useMenuState.ts'
import { CloseIcon, GridIcon, MoonIcon, SearchIcon, SparkleIcon, SunIcon } from './icons.tsx'
import './TopBar.css'

type Props = {
  m: MenuState
  theme: Theme
  onToggleTheme: () => void
  onOpenAll: () => void
  /** Changes on idle reset: close the search field. */
  resetKey: number
  /** Long-press (3 s) on the brand: hidden debug overlay. */
  onBrandLongPress: () => void
}

const blurInput = () => {
  const a = document.activeElement as HTMLElement | null
  if (a && a.tagName === 'INPUT') a.blur()
}

export default function TopBar({ m, theme, onToggleTheme, onOpenAll, resetKey, onBrandLongPress }: Props) {
  const isDark = theme === 'dark'
  const inputRef = useRef<HTMLInputElement>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  // The field stays open while it holds a query (e.g. after the keyboard closes).
  const open = searchOpen || m.isSearching
  const dealsActive = !m.isSearching && m.view.kind === 'deals'
  const brandPress = useLongPress(onBrandLongPress, 3000)

  useEffect(() => {
    if (resetKey) {
      setSearchOpen(false)
      blurInput()
    }
  }, [resetKey])

  const openSearch = () => {
    setSearchOpen(true)
    // Focus synchronously inside the tap handler, or iPad Safari won't show the keyboard.
    if (inputRef.current) inputRef.current.focus()
  }
  const closeSearch = () => {
    m.setQuery('')
    setSearchOpen(false)
    blurInput()
  }

  return (
    <header className="topbar">
      <h1 className="brand" {...brandPress}>
        Kedai Bersahaja
      </h1>

      <div className={`topbar__mid${open ? ' is-searching' : ''}`}>
        <div className="pills" role="tablist" aria-label="Kategori" aria-hidden={open}>
          {menu.categories.map((c) => {
            const active = !m.isSearching && m.view.kind === 'category' && m.view.categoryId === c.id
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                tabIndex={open ? -1 : 0}
                aria-selected={active}
                className={`pill pressable${active ? ' is-active' : ''}`}
                onClick={() => m.selectCategory(c.id)}
              >
                {c.label}
              </button>
            )
          })}
        </div>

        <div className="search" aria-hidden={!open}>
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
              tabIndex={open ? 0 : -1}
              value={m.query}
              onChange={(e) => m.setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') blurInput()
              }}
              onBlur={() => {
                if (!m.query.trim()) setSearchOpen(false)
              }}
            />
            <button
              type="button"
              className="search__clear pressable"
              aria-label="Hapus pencarian"
              tabIndex={open ? 0 : -1}
              // mousedown would blur the input first and close an empty field before the tap lands
              onMouseDown={(e) => e.preventDefault()}
              onClick={closeSearch}
            >
              <CloseIcon />
            </button>
          </label>
        </div>
      </div>

      <div className="topbar__actions">
        <button
          type="button"
          className={`icon-btn pressable${open ? ' is-active' : ''}`}
          aria-label={open ? 'Tutup pencarian' : 'Cari menu'}
          aria-pressed={open}
          onClick={() => (open ? closeSearch() : openSearch())}
        >
          <SearchIcon />
        </button>
        <button type="button" className="icon-btn icon-btn--label pressable" onClick={onOpenAll}>
          <GridIcon />
          <span className="icon-btn__label">Lihat semua</span>
        </button>
        <button
          type="button"
          className={`deals pressable${dealsActive ? ' is-active' : ''}`}
          aria-pressed={dealsActive}
          onClick={() => {
            blurInput()
            setSearchOpen(false)
            m.toggleDeals()
          }}
        >
          <SparkleIcon className="deals__icon" />
          <span>DEALS</span>
        </button>
        {/* Two-icon switch: the knob sits behind the active mode. Icon-only at every width. */}
        <button
          className={`theme-switch pressable${isDark ? ' is-dark' : ''}`}
          type="button"
          onClick={onToggleTheme}
          aria-pressed={isDark}
          aria-label={isDark ? 'Mode gelap aktif. Ganti ke mode terang' : 'Mode terang aktif. Ganti ke mode gelap'}
        >
          <span className="theme-switch__knob" aria-hidden="true" />
          <SunIcon className="theme-switch__icon theme-switch__icon--sun" />
          <MoonIcon className="theme-switch__icon theme-switch__icon--moon" />
        </button>
      </div>
    </header>
  )
}
