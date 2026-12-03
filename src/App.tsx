import { useCallback, useState } from 'react'
import './styles/layout.css'
import AllProductsOverlay from './components/AllProductsOverlay.tsx'
import DebugOverlay from './components/DebugOverlay.tsx'
import Rail from './components/Rail.tsx'
import Sheet from './components/Sheet.tsx'
import Stage, { type EmptyInfo } from './components/Stage.tsx'
import { menu } from './data/menu.ts'
import TopBar from './components/TopBar.tsx'
import { idleMs, useIdleReset } from './hooks/useIdleReset.ts'
import { useTheme } from './hooks/useTheme.ts'
import { useViewportGuard } from './hooks/useViewportGuard.ts'
import { useMenuState } from './state/useMenuState.ts'
import { useOptions } from './state/useOptions.ts'
import { applyUpdateAtIdle } from './pwa.ts'
import { syncAtIdle } from './sync/menuSync.ts'

/**
 * Layout "Concept A + carousel":
 *   top bar (full width)
 *   rail | stage (hero carousel)
 *        | bottom sheet
 */
export default function App({ onMenuChanged }: { onMenuChanged: () => void }) {
  const { theme, toggle } = useTheme()
  const m = useMenuState()
  const options = useOptions(m.selected)
  const [allOpen, setAllOpen] = useState(false)
  const [debugOpen, setDebugOpen] = useState(false)
  const [resetKey, setResetKey] = useState(0)
  const appRef = useViewportGuard<HTMLDivElement>()

  // Idle: back to the first category, first product, empty search, default options,
  // sheet at the top, overlays closed. The theme is kept. A newly synced menu version is
  // applied only here: the whole app remounts with it (same visible result as a reset).
  useIdleReset(
    idleMs(),
    useCallback(() => {
      const a = document.activeElement as HTMLElement | null
      if (a && a.blur) a.blur()
      // A new app version (service worker) reloads the page here; that reload also applies a
      // downloaded menu version (bootMenu), so it goes first. Otherwise a new menu remounts.
      if (!applyUpdateAtIdle() && syncAtIdle()) return onMenuChanged()
      m.reset()
      options.reset()
      setAllOpen(false)
      setDebugOpen(false)
      setResetKey((k) => k + 1)
    }, [m.reset, options.reset, onMenuChanged]),
  )

  const firstCategory = menu.categories[0]
  const empty: EmptyInfo = m.isSearching
    ? {
        icon: 'search',
        title: `Menu “${m.query.trim()}” belum ada di sini`,
        text: 'Coba kata lain, misalnya “kopi”, “teh”, atau “goreng”.',
        action: { label: 'Hapus pencarian', onClick: () => m.setQuery('') },
      }
    : m.view.kind === 'deals'
      ? {
          icon: 'deals',
          title: 'Belum ada promo saat ini',
          text: 'Nantikan promo berikutnya, ya. Sementara itu, silakan lihat menu lainnya.',
          action: { label: `Lihat menu ${firstCategory.label}`, onClick: () => m.selectCategory(firstCategory.id) },
        }
      : { icon: 'menu', title: 'Menu di kategori ini belum tersedia', text: 'Coba kategori lain, ya.' }

  return (
    <div className={`app${allOpen ? ' is-overlay-open' : ''}`} ref={appRef}>
      <TopBar
        m={m}
        theme={theme}
        onToggleTheme={toggle}
        onOpenAll={() => setAllOpen(true)}
        resetKey={resetKey}
        onBrandLongPress={() => setDebugOpen(true)}
      />
      <div className="app__body">
        <Rail m={m} resetKey={resetKey} />
        <div className="app__main">
          <Stage items={m.list} selectedId={m.selectedId} selectedTotal={options.total} onSelect={m.select} empty={empty} />
          <Sheet m={m} options={options} resetKey={resetKey} />
        </div>
      </div>
      <AllProductsOverlay open={allOpen} selectedId={m.selectedId} onSelect={m.select} onClose={() => setAllOpen(false)} />
      <DebugOverlay open={debugOpen} onClose={() => setDebugOpen(false)} />
    </div>
  )
}
