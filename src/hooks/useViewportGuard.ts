import { useEffect, useRef } from 'react'

/**
 * Keeps the layout still while the on-screen keyboard is open.
 *
 * The search field lives in the top bar, so the keyboard never covers it. What we guard:
 *  - the app height: kiosk.ts freezes --app-h while an input is focused, so the layout never
 *    squashes when the window shrinks (older Chromium "resize" keyboards);
 *  - visual-viewport panning (iPad Safari, newer Chrome): when the browser pans the visual
 *    viewport down (visualViewport.offsetTop > 0), the top bar would slide out of view.
 *    We counter-translate the app by the same amount (transform only), so it stays put
 *    relative to the screen;
 *  - stray scrolling is reset by the capture-phase scroll lock in kiosk.ts.
 * Without visualViewport (Chrome < 61) only the first and last guards apply.
 */
export function useViewportGuard<T extends HTMLElement>() {
  const ref = useRef<T>(null)

  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    let current = 0
    const update = () => {
      const el = ref.current
      if (!el) return
      const a = document.activeElement
      const typing = !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')
      const offset = typing ? Math.max(0, Math.round(vv.offsetTop)) : 0
      if (offset === current) return
      current = offset
      el.style.transform = offset ? `translate3d(0, ${offset}px, 0)` : ''
    }
    const later = () => {
      update()
      setTimeout(update, 150)
      setTimeout(update, 400)
    }
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    document.addEventListener('focusin', later)
    document.addEventListener('focusout', later)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
      document.removeEventListener('focusin', later)
      document.removeEventListener('focusout', later)
    }
  }, [])

  return ref
}
