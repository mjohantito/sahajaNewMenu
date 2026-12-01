import './styles/layout.css'
import LeftPane from './components/LeftPane.tsx'
import RightPane from './components/RightPane.tsx'
import { useTheme } from './hooks/useTheme.ts'

export default function App() {
  const { theme, toggle } = useTheme()

  return (
    <div className="app">
      <LeftPane />
      <RightPane theme={theme} onToggleTheme={toggle} />
    </div>
  )
}
