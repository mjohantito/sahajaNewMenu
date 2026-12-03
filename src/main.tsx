import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'

// Self-hosted fonts (latin subset only, keeps the offline bundle small).
import '@fontsource/eb-garamond/latin-600.css'
import '@fontsource/eb-garamond/latin-700.css'
import '@fontsource/plus-jakarta-sans/latin-400.css'
import '@fontsource/plus-jakarta-sans/latin-500.css'
import '@fontsource/plus-jakarta-sans/latin-600.css'
import '@fontsource/plus-jakarta-sans/latin-700.css'

import './styles/tokens.css'
import './styles/global.css'
import App from './App.tsx'
import { installKioskGuards } from './kiosk.ts'
import { isPreviewUrl, startPreview } from './preview.ts'
import { startPwa } from './pwa.ts'
import { bootMenu, startSync } from './sync/menuSync.ts'
import { startWakeLock } from './wakeLock.ts'

installKioskGuards()

/** A new menu version is applied at the idle reset by remounting the whole app (fresh state). */
function Root() {
  const [rev, setRev] = useState(0)
  return <App key={rev} onMenuChanged={() => setRev((r) => r + 1)} />
}

const mount = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Root />
    </StrictMode>,
  )

function boot() {
  // Load the stored synced menu (if any) before the first render, but never wait long for it:
  // on any problem or after 2.5 s the bundled menu is shown.
  let rendered = false
  const render = () => {
    if (rendered) return
    rendered = true
    mount()
    startSync()
    startPwa()
    startWakeLock()
  }
  window.setTimeout(render, 2500)
  bootMenu(() => !rendered).then(render, render)
}

// Admin "Pratinjau" (/?pratinjau): the draft handed over by /admin; no sync, nothing stored.
if (isPreviewUrl()) startPreview().then((ok) => (ok ? mount() : boot()))
else boot()
