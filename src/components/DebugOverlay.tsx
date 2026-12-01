import { useEffect, useState } from 'react'

/** Hidden diagnostics (long-press the brand for 3 s). Tap anywhere on it to close. */
export default function DebugOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const read = () => {
    const vv = window.visualViewport
    return {
      inner: `${window.innerWidth} x ${window.innerHeight}`,
      dpr: String(window.devicePixelRatio),
      visual: vv ? `${Math.round(vv.width)} x ${Math.round(vv.height)} (offsetTop ${Math.round(vv.offsetTop)}, scale ${vv.scale.toFixed(2)})` : 'tidak ada',
      screen: `${window.screen.width} x ${window.screen.height}`,
      appH: getComputedStyle(document.documentElement).getPropertyValue('--app-h').trim(),
      rootFont: getComputedStyle(document.documentElement).fontSize,
      ua: navigator.userAgent,
    }
  }
  const [info, setInfo] = useState(read)
  useEffect(() => {
    if (!open) return
    const update = () => setInfo(read())
    update()
    window.addEventListener('resize', update)
    const id = window.setInterval(update, 1000)
    return () => {
      window.removeEventListener('resize', update)
      clearInterval(id)
    }
  }, [open])
  if (!open) return null
  return (
    <div className="debug" role="dialog" aria-label="Info layar" onClick={onClose}>
      <dl>
        <dt>window.inner</dt>
        <dd>{info.inner}</dd>
        <dt>devicePixelRatio</dt>
        <dd>{info.dpr}</dd>
        <dt>visualViewport</dt>
        <dd>{info.visual}</dd>
        <dt>screen</dt>
        <dd>{info.screen}</dd>
        <dt>--app-h / font</dt>
        <dd>
          {info.appH} / {info.rootFont}
        </dd>
        <dt>userAgent</dt>
        <dd className="debug__ua">{info.ua}</dd>
      </dl>
      <p className="debug__hint">Ketuk untuk menutup</p>
    </div>
  )
}
