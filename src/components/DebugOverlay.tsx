import { useEffect, useState, type FormEvent, type MouseEvent } from 'react'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, supabaseConfigured } from '../config.ts'
import { getPwaStatus } from '../pwa.ts'
import { currentBranch, setStoredBranch } from '../sync/branch.ts'
import { getSyncStatus } from '../sync/menuSync.ts'
import { fetchWithTimeout } from '../sync/remote.ts'
import { getWakeLockStatus } from '../wakeLock.ts'

const time = (t: number | null) => (t ? new Date(t).toLocaleTimeString('id-ID') : '-')

function displayMode() {
  const mm = window.matchMedia
  if (!mm) return 'tidak diketahui'
  for (const m of ['fullscreen', 'standalone', 'minimal-ui']) if (mm(`(display-mode: ${m})`).matches) return `${m} (aplikasi terpasang)`
  return 'browser (belum dipasang / tab biasa)'
}

/** Hidden diagnostics (long-press the brand for 3 s). Tap anywhere outside the branch panel to close. */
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
      pwa: getPwaStatus(),
      wake: getWakeLockStatus(),
      mode: displayMode(),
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
    <div className="debug scroll-y" role="dialog" aria-label="Info layar" onClick={onClose} data-testid="debug">
      <dl>
        <dt>aplikasi</dt>
        <dd data-testid="debug-build">build {__APP_BUILD__}</dd>
        <dt>mode</dt>
        <dd>{info.mode}</dd>
        <dt>service worker</dt>
        <dd data-testid="debug-sw">
          {info.pwa.state}
          {info.pwa.detail ? `: ${info.pwa.detail}` : ''}
          {info.pwa.lastCheckAt ? ` (cek ${time(info.pwa.lastCheckAt)})` : ''}
        </dd>
        <dt>layar menyala</dt>
        <dd data-testid="debug-wake">
          {info.wake.state}
          {info.wake.detail ? `: ${info.wake.detail}` : ''}
        </dd>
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
        <dd data-testid="debug-branch">{info.sync.branch || 'semua (tidak diatur)'}</dd>
        <dt>menu</dt>
        <dd data-testid="debug-menu">
          {info.sync.source === 'sinkron' ? `versi ${info.sync.version} (tersimpan)` : 'bawaan aplikasi'}
          {info.sync.pendingVersion !== null ? `, versi ${info.sync.pendingVersion} menunggu` : ''}
        </dd>
        <dt>sinkron</dt>
        <dd data-testid="debug-sync">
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
      <BranchPanel />
      <p className="debug__hint">Ketuk di luar panel cabang untuk menutup</p>
    </div>
  )
}

type Branch = { slug: string; label: string }

/** On-device fallback for ?branch=: pick or type this tablet's branch. */
function BranchPanel() {
  const [list, setList] = useState<Branch[] | null>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const cur = currentBranch()

  useEffect(() => {
    if (!supabaseConfigured) return setList([])
    let alive = true
    fetchWithTimeout(`${SUPABASE_URL}/rest/v1/branches?select=slug,label&order=sort`, { cache: 'no-store', headers: { apikey: SUPABASE_PUBLISHABLE_KEY } }, 8000)
      .then((r) => r.json())
      .then(
        (rows: unknown) => alive && setList(Array.isArray(rows) ? (rows as Branch[]).filter((b) => b && typeof b.slug === 'string') : []),
        () => alive && setList([]),
      )
    return () => {
      alive = false
    }
  }, [])

  const choose = (slug: string | null) => {
    setError('')
    if (!setStoredBranch(slug)) setError('Kode cabang hanya huruf kecil, angka, dan tanda hubung (misalnya cabang-dua).')
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (text.trim()) choose(text)
  }
  const stop = (e: MouseEvent) => e.stopPropagation()

  return (
    <div className="debug__branch" onClick={stop} data-testid="debug-branch-panel">
      <p className="debug__branch-title">Cabang tablet ini: {cur || 'semua produk'}</p>
      <div className="debug__branch-row">
        <button type="button" className={`debug__btn pressable${!cur ? ' is-on' : ''}`} onClick={() => choose(null)}>
          Semua produk
        </button>
        {(list || []).map((b) => (
          <button key={b.slug} type="button" className={`debug__btn pressable${cur === b.slug ? ' is-on' : ''}`} onClick={() => choose(b.slug)}>
            {b.label}
          </button>
        ))}
        {list === null ? <span className="debug__muted">memuat daftar cabang…</span> : null}
      </div>
      <form className="debug__branch-row" onSubmit={submit}>
        <input
          className="debug__input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="kode cabang, mis. cabang-dua"
          aria-label="Kode cabang"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
        <button type="submit" className="debug__btn pressable">
          Simpan
        </button>
      </form>
      {error ? <p className="debug__error">{error}</p> : null}
    </div>
  )
}
