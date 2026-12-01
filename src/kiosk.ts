/**
 * Kiosk guards for a shared guest tablet: no pinch-zoom, no long-press menus,
 * no text selection, and a stable app height (CSS var --app-h) that does not
 * rely on `dvh`, which older engines do not support.
 */
export function installKioskGuards() {
  const doc = document

  // Lets :active styles fire on touch in older WebKit/Chromium builds.
  doc.addEventListener('touchstart', () => {}, { passive: true })

  // Block pinch-zoom (multi-touch moves) and Safari-style gesture events.
  doc.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 1) e.preventDefault()
    },
    { passive: false },
  )
  doc.addEventListener('gesturestart', (e) => e.preventDefault())

  // No long-press context menu (image save, copy, etc.).
  doc.addEventListener('contextmenu', (e) => e.preventDefault())

  // No accidental text selection outside inputs.
  doc.addEventListener('selectstart', (e) => {
    const t = e.target as HTMLElement | null
    if (!t || !t.closest || !t.closest('input, textarea')) e.preventDefault()
  })

  // Stable full-screen height. Updated on rotate/resize, but NOT while an input is
  // focused (the on-screen keyboard shrinks innerHeight; we handle that separately).
  const setAppHeight = () => {
    const active = doc.activeElement
    if (active && active.tagName === 'INPUT') return
    doc.documentElement.style.setProperty('--app-h', `${window.innerHeight}px`)
  }
  setAppHeight()
  window.addEventListener('resize', setAppHeight)
  window.addEventListener('orientationchange', () => setTimeout(setAppHeight, 300))
}
