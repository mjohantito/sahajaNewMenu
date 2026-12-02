// Where published menus come from. The sync logic only needs these two calls, so the
// Supabase source (step 5b) and the fake test source share one interface.

export type RemoteSnapshot = { version: number; data: unknown }

export type RemoteSource = {
  name: string
  /** Version number of the latest published menu, or null if nothing is published yet. */
  latestVersion(): Promise<number | null>
  /** The full published menu with this version number. */
  fetchVersion(version: number): Promise<RemoteSnapshot>
}

/** fetch() with a timeout (AbortController where available) and a clear error on HTTP failures. */
export function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 20000): Promise<Response> {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
  let timer = 0
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => {
      if (ctrl) ctrl.abort()
      reject(new Error(`batas waktu habis: ${url}`))
    }, ms)
  })
  const req = fetch(url, ctrl ? { ...init, signal: ctrl.signal } : init).then((res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`)
    return res
  })
  return Promise.race([req, timeout]).then(
    (res) => {
      clearTimeout(timer)
      return res
    },
    (e) => {
      clearTimeout(timer)
      throw e
    },
  )
}

const isVersion = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0

/**
 * A single JSON document `{ "version": 3, "data": { ...menu } }` at a URL. Used by the
 * sync tests (dev-only `?remote=` override) and usable for any static host.
 */
export function jsonRemote(url: string): RemoteSource {
  let last: RemoteSnapshot | null = null
  const load = () =>
    fetchWithTimeout(url, { cache: 'no-store' })
      .then((r) => r.json())
      .then((doc: any) => {
        if (!doc || !isVersion(doc.version)) throw new Error('dokumen menu tanpa nomor versi')
        last = { version: doc.version, data: doc.data }
        return last
      })
  return {
    name: 'json',
    latestVersion: () => load().then((s) => s.version),
    fetchVersion: (version) => (last && last.version === version ? Promise.resolve(last) : load()),
  }
}

/** The configured source, or null (sync off: the bundled menu is used). */
export function createRemote(): RemoteSource | null {
  if (import.meta.env.DEV) {
    // DEV ONLY (stripped from production builds): `?remote=<url>` points at a JSON document.
    const m = /[?&]remote=([^&#]+)/.exec(window.location.search)
    if (m) return jsonRemote(decodeURIComponent(m[1]))
  }
  // Step 5b adds the Supabase source here (VITE_SUPABASE_URL + publishable key).
  return null
}
