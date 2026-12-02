import { useEffect, useState } from 'react'
import { getSyncStatus } from '../sync/menuSync.ts'

const time = (t: number | null) => (t ? new Date(t).toLocaleTimeString('id-ID') : '-')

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
      sync: getSyncStatus(),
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
        <dt>cabang</dt>
        <dd>{info.sync.branch || 'semua (tidak diatur)'}</dd>
        <dt>menu</dt>
        <dd>
          {info.sync.source === 'sinkron' ? `versi ${info.sync.version} (tersimpan)` : 'bawaan aplikasi'}
          {info.sync.pendingVersion !== null ? `, versi ${info.sync.pendingVersion} menunggu` : ''}
        </dd>
        <dt>sinkron</dt>
        <dd>
          {info.sync.state}
          {info.sync.detail ? `: ${info.sync.detail}` : ''} (cek terakhir {time(info.sync.lastCheckAt)})
          {info.sync.rejected ? ` / ditolak: ${info.sync.rejected.errors.join('; ')}` : ''}
        </dd>
        <dt>penyimpanan</dt>
        <dd>
          permanen: {info.sync.persist}, foto: {info.sync.imageStore}
        </dd>
        <dt>userAgent</dt>
        <dd className="debug__ua">{info.ua}</dd>
      </dl>
      <p className="debug__hint">Ketuk untuk menutup</p>
    </div>
  )
}
