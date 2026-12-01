const prefersReducedMotion = () =>
  !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Scroll `container` (only it, never its ancestors, unlike scrollIntoView) so that `el`
 * is fully visible, with `margin` px of breathing room. `container` must be the
 * offsetParent of `el` (give it `position: relative`).
 */
export function ensureVisible(container: HTMLElement, el: HTMLElement, axis: 'x' | 'y', margin = 8) {
  const start = axis === 'y' ? el.offsetTop : el.offsetLeft
  const size = axis === 'y' ? el.offsetHeight : el.offsetWidth
  const viewStart = axis === 'y' ? container.scrollTop : container.scrollLeft
  const viewSize = axis === 'y' ? container.clientHeight : container.clientWidth
  const a = start - margin
  const b = start + size + margin
  if (a >= viewStart && b <= viewStart + viewSize) return
  const target = a < viewStart ? a : b - viewSize
  const smooth = !prefersReducedMotion()
  if (container.scrollTo) {
    container.scrollTo(axis === 'y' ? { top: target, behavior: smooth ? 'smooth' : 'auto' } : { left: target, behavior: smooth ? 'smooth' : 'auto' })
  } else if (axis === 'y') container.scrollTop = target
  else container.scrollLeft = target
}
