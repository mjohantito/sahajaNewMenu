import { storagePublicBase, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, supabaseConfigured } from '../config.ts'

// Where published menus come from. The sync logic only needs these two calls, so the
// Supabase source (step 5b) and the fake test source share one interface.

export type RemoteSnapshot = { version: number; data: unknown }

export type RemoteSource = {
  name: string
  /** Identifies the source (project URL). A tablet that moves to another source re-downloads. */
  id: string
  /** Absolute URL prefix for the menu's relative image paths. */
  imageBase: string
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
    id: url,
    imageBase: new URL('./', url).href,
    latestVersion: () => load().then((s) => s.version),
    fetchVersion: (version) => (last && last.version === version ? Promise.resolve(last) : load()),
  }
}

/**
 * Published menus in Supabase, read with the publishable key through the REST API (plain
 * fetch: no client library in the tablet bundle). Row-level security only returns rows
 * with published = true to this key. Photos come from the public bucket.
 */
export function supabaseRemote(url: string, key: string): RemoteSource {
  const table = `${url}/rest/v1/menu_versions`
  // Only `apikey`: the request then runs as the anon role, with legacy anon JWTs and with the
  // new sb_publishable_ keys alike.
  const init: RequestInit = { cache: 'no-store', headers: { apikey: key } }
  const rows = (query: string) =>
    fetchWithTimeout(`${table}?${query}`, init)
      .then((r) => r.json())
      .then((json: unknown) => {
        if (!Array.isArray(json)) throw new Error('jawaban server tidak dikenali')
        return json as any[]
      })
  return {
    name: 'supabase',
    id: url,
    imageBase: storagePublicBase(url),
    latestVersion: () =>
      rows('select=version&published=eq.true&order=version.desc&limit=1').then((r) =>
        r.length && isVersion(r[0].version) ? r[0].version : null,
      ),
    fetchVersion: (version) =>
      rows(`select=version,data&published=eq.true&version=eq.${version}`).then((r) => {
        if (!r.length || !isVersion(r[0].version)) throw new Error(`versi ${version} tidak ditemukan`)
        return { version: r[0].version, data: r[0].data }
      }),
  }
}

/** The configured source, or null (sync off: the bundled menu is used). */
export function createRemote(): RemoteSource | null {
  if (import.meta.env.DEV) {
    // DEV ONLY (stripped from production builds): `?remote=<url>` points at a JSON document.
    const m = /[?&]remote=([^&#]+)/.exec(window.location.search)
    if (m) return jsonRemote(decodeURIComponent(m[1]))
  }
  return supabaseConfigured ? supabaseRemote(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY) : null
}
