import './styles/layout.css'
import LeftPane from './components/LeftPane.tsx'
import RightPane from './components/RightPane.tsx'
import { useTheme } from './hooks/useTheme.ts'
import { useMenuState } from './state/useMenuState.ts'

export default function App() {
  const { theme, toggle } = useTheme()
  const m = useMenuState()

  return (
    <div className="app">
      <LeftPane m={m} />
      <RightPane m={m} theme={theme} onToggleTheme={toggle} />
    </div>
  )
}
