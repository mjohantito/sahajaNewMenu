import { useState } from 'react'
import './styles/layout.css'
import AllProductsOverlay from './components/AllProductsOverlay.tsx'
import Rail from './components/Rail.tsx'
import Sheet from './components/Sheet.tsx'
import Stage from './components/Stage.tsx'
import TopBar from './components/TopBar.tsx'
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
  const appRef = useViewportGuard<HTMLDivElement>()

  // If a search has no results, keep showing the selected product on the stage.
  const stageItems = m.list.length ? m.list : m.selected ? [m.selected] : []

  return (
    <div className="app" ref={appRef}>
      <TopBar m={m} theme={theme} onToggleTheme={toggle} onOpenAll={() => setAllOpen(true)} />
      <div className="app__body">
        <Rail m={m} />
        <div className="app__main">
          <Stage items={stageItems} selectedId={m.selectedId} selectedTotal={options.total} />
          <Sheet m={m} options={options} />
        </div>
      </div>
      <AllProductsOverlay open={allOpen} selectedId={m.selectedId} onSelect={m.select} onClose={() => setAllOpen(false)} />
    </div>
  )
}
