import { useCallback, useState } from 'react'
import './styles/layout.css'
import AllProductsOverlay from './components/AllProductsOverlay.tsx'
import DebugOverlay from './components/DebugOverlay.tsx'
import Rail from './components/Rail.tsx'
import Sheet from './components/Sheet.tsx'
import Stage from './components/Stage.tsx'
import TopBar from './components/TopBar.tsx'
import { idleMs, useIdleReset } from './hooks/useIdleReset.ts'
import { useTheme } from './hooks/useTheme.ts'
import { useViewportGuard } from './hooks/useViewportGuard.ts'
import { useMenuState } from './state/useMenuState.ts'
import { useOptions } from './state/useOptions.ts'

/**
 * Layout "Concept A + carousel":
 *   top bar (full width)
 *   rail | stage (hero carousel)
 *        | bottom sheet
 */
export default function App() {
  const { theme, toggle } = useTheme()
  const m = useMenuState()
  const options = useOptions(m.selected)
  const [allOpen, setAllOpen] = useState(false)
  const [debugOpen, setDebugOpen] = useState(false)
  const [resetKey, setResetKey] = useState(0)
  const appRef = useViewportGuard<HTMLDivElement>()

  // Idle: back to the first category, first product, empty search, default options,
  // sheet at the top, overlays closed. The theme is kept.
  useIdleReset(
    idleMs(),
    useCallback(() => {
      const a = document.activeElement as HTMLElement | null
      if (a && a.blur) a.blur()
      m.reset()
      options.reset()
      setAllOpen(false)
      setDebugOpen(false)
      setResetKey((k) => k + 1)
    }, [m.reset, options.reset]),
  )

  // If a search has no results, keep showing the selected product on the stage.
  const stageItems = m.list.length ? m.list : m.selected ? [m.selected] : []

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
          <Stage items={stageItems} selectedId={m.selectedId} selectedTotal={options.total} onSelect={m.select} />
          <Sheet m={m} options={options} resetKey={resetKey} />
        </div>
      </div>
      <AllProductsOverlay open={allOpen} selectedId={m.selectedId} onSelect={m.select} onClose={() => setAllOpen(false)} />
      <DebugOverlay open={debugOpen} onClose={() => setDebugOpen(false)} />
    </div>
  )
}
