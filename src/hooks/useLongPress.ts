import { useRef, type PointerEvent } from 'react'

/** Long-press handlers (pointer events). Cancelled by lifting or moving > 10px. */
export function useLongPress(onLongPress: () => void, ms: number) {
  const t = useRef(0)
  const start = useRef({ x: 0, y: 0 })
  const cancel = () => clearTimeout(t.current)
  return {
    onPointerDown: (e: PointerEvent) => {
      start.current = { x: e.clientX, y: e.clientY }
      cancel()
      t.current = window.setTimeout(onLongPress, ms)
    },
    onPointerMove: (e: PointerEvent) => {
      if (Math.abs(e.clientX - start.current.x) > 10 || Math.abs(e.clientY - start.current.y) > 10) cancel()
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
  }
}
