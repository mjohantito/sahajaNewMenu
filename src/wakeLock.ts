// Keeps the tablet screen on (Screen Wake Lock API, Chrome 84+, https/localhost only).
// Acquired at start and again whenever the page becomes visible (the browser releases it
// when the page is hidden). Not available -> nothing happens; the debug box shows why
// (set "Layar tetap menyala" in the tablet's settings as the fallback, see README).

type WakeState = 'belum' | 'aktif' | 'dilepas' | 'tidak didukung' | 'gagal'
const status = { state: 'belum' as WakeState, detail: '' }
let held: { released?: boolean; addEventListener: (t: string, cb: () => void) => void } | null = null
let pending = false

export const getWakeLockStatus = () => ({ ...status })

export function startWakeLock() {
  const nav = navigator as unknown as { wakeLock?: { request: (type: 'screen') => Promise<NonNullable<typeof held>> } }
  const api = nav.wakeLock
  if (!api || typeof api.request !== 'function') {
    status.state = 'tidak didukung'
    status.detail = window.isSecureContext ? 'peramban belum mendukung Wake Lock' : 'butuh https'
    return
  }
  const acquire = () => {
    if (document.visibilityState !== 'visible' || pending || (held && !held.released)) return
    pending = true
    api.request('screen').then(
      (lock) => {
        pending = false
        held = lock
        status.state = 'aktif'
        status.detail = ''
        lock.addEventListener('release', () => {
          held = null
          status.state = 'dilepas'
          status.detail = 'diminta lagi saat layar aktif'
        })
      },
      (e: unknown) => {
        pending = false
        status.state = 'gagal'
        status.detail = e instanceof Error ? `${e.name}: ${e.message}` : String(e)
      },
    )
  }
  acquire()
  document.addEventListener('visibilitychange', acquire)
  window.addEventListener('focus', acquire)
  // Some engines refuse until the page has been touched once: try again on any touch.
  document.addEventListener('pointerdown', acquire, { passive: true, capture: true })
}
