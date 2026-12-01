import { useEffect, useRef } from 'react'

/** Default: 2 minutes. For testing, `?idle=10` sets it to 10 seconds. */
export function idleMs() {
  const m = /[?&]idle=(\d+)/.exec(window.location.search)
  return m ? Math.max(1, parseInt(m[1], 10)) * 1000 : 2 * 60 * 1000
}

/** Calls onIdle after `ms` without any touch, pointer or key input. */
export function useIdleReset(ms: number, onIdle: () => void) {
  const cb = useRef(onIdle)
  cb.current = onIdle
  useEffect(() => {
    let t = 0
    const arm = () => {
      clearTimeout(t)
      t = window.setTimeout(() => {
        cb.current()
        arm()
      }, ms)
    }
    const opts = { passive: true, capture: true }
    const events = ['pointerdown', 'touchstart', 'keydown', 'wheel']
    events.forEach((e) => document.addEventListener(e, arm, opts))
    arm()
    return () => {
      clearTimeout(t)
      events.forEach((e) => document.removeEventListener(e, arm, opts))
    }
  }, [ms])
}
