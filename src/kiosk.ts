/**
 * Kiosk guards for a shared guest tablet: no pinch-zoom, no long-press menus,
 * no text selection, no stray scrolling, and a stable app height (CSS var --app-h)
 * that does not rely on `dvh`, which older engines do not support.
 */

const isTextInput = (el: Element | null) => !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')

export function installKioskGuards() {
  const doc = document
  const root = doc.documentElement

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

  // Scroll lock: only elements marked .scroll-y / .scroll-x may scroll. When the on-screen
  // keyboard opens, the browser tries to "scroll the focused input into view" by scrolling
  // whatever clips it (body, #root, .app, .left). Undo that immediately, so the layout
  // never jumps. (scroll does not bubble, so listen in the capture phase.)
  doc.addEventListener(
    'scroll',
    (e) => {
      const t = e.target
      if (t === doc || t === window) {
        if (window.scrollX || window.scrollY) window.scrollTo(0, 0)
        return
      }
      const el = t as HTMLElement
      if (!el.classList || el.classList.contains('scroll-y') || el.classList.contains('scroll-x')) return
      if (el.scrollTop) el.scrollTop = 0
      if (el.scrollLeft) el.scrollLeft = 0
    },
    true,
  )

  // Stable full-screen height. The on-screen keyboard shrinks innerHeight on older engines;
  // we must NOT follow that, or the whole layout squashes. Rules:
  //  - never update while a text input is focused (keyboard is or will be open);
  //  - after blur, wait until the keyboard has finished closing (debounced);
  //  - only accept a big height drop when the width changed too (= rotation/resize).
  let lastW = window.innerWidth
  let lastH = window.innerHeight
  let timer = 0
  const apply = () => {
    if (isTextInput(doc.activeElement)) return
    const w = window.innerWidth
    const h = window.innerHeight
    const bigDrop = h < lastH * 0.85
    if (bigDrop && w === lastW) return // keyboard still on its way down
    lastW = w
    lastH = h
    root.style.setProperty('--app-h', `${h}px`)
  }
  const schedule = () => {
    clearTimeout(timer)
    timer = window.setTimeout(apply, 150)
  }
  root.style.setProperty('--app-h', `${lastH}px`)
  window.addEventListener('resize', schedule)
  window.addEventListener('orientationchange', () => setTimeout(apply, 300))
  doc.addEventListener('focusout', () => setTimeout(apply, 400))
}
