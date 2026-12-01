import { useEffect, useRef } from 'react'

/**
 * Keeps an element (the search bar) above the on-screen keyboard WITHOUT resizing
 * the layout: the app keeps its full height (--app-h) and only this element moves,
 * via transform. The amount is also written to `--kb-shift` on `containerRef`, so
 * the grid can add matching bottom padding and stay scrollable behind the keyboard.
 *
 * Works for both keyboard modes:
 *  - layout viewport shrinks (older Chromium, the tablet's likely engine): innerHeight drops;
 *  - visual viewport shrinks / pans (newer Chrome, Safari): visualViewport changes.
 * Writes to the DOM directly inside the event handler (not via React state), so the
 * element is already in view before the browser decides to scroll anything.
 */
export function useKeyboardShift<C extends HTMLElement, T extends HTMLElement>() {
  const containerRef = useRef<C>(null)
  const targetRef = useRef<T>(null)

  useEffect(() => {
    const vv = window.visualViewport
    const root = document.documentElement
    let current = -1

    const update = () => {
      const target = targetRef.current
      const container = containerRef.current
      if (!target || !container) return
      const active = document.activeElement
      const focused = !!active && target.contains(active)
      let shift = 0
      if (focused) {
        const appH = parseFloat(getComputedStyle(root).getPropertyValue('--app-h')) || window.innerHeight
        const visibleBottom = vv ? vv.offsetTop + vv.height : window.innerHeight
        shift = Math.max(0, Math.round(appH - visibleBottom))
        if (shift < 80) shift = 0 // ignore browser toolbar wobble; a keyboard is much taller
      }
      if (shift === current) return
      current = shift
      target.style.transform = shift ? `translate3d(0, ${-shift}px, 0)` : ''
      container.style.setProperty('--kb-shift', `${shift}px`)
      container.classList.toggle('kb-open', shift > 0)
    }

    const later = () => {
      update()
      // Keyboards animate in; re-measure a few times while they settle.
      setTimeout(update, 120)
      setTimeout(update, 350)
      setTimeout(update, 700)
    }

    window.addEventListener('resize', update)
    if (vv) {
      vv.addEventListener('resize', update)
      vv.addEventListener('scroll', update)
    }
    document.addEventListener('focusin', later)
    document.addEventListener('focusout', later)
    return () => {
      window.removeEventListener('resize', update)
      if (vv) {
        vv.removeEventListener('resize', update)
        vv.removeEventListener('scroll', update)
      }
      document.removeEventListener('focusin', later)
      document.removeEventListener('focusout', later)
    }
  }, [])

  return { containerRef, targetRef }
}
