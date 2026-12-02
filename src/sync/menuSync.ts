// Menu sync: keeps a published menu (and its images) on the device and swaps it in safely.
//
//  Sources  bundled menu.json (offline default)  <-  current synced copy (IndexedDB + images)
//  Checks   at app start, every 30 minutes while idle (deferred to the next idle reset if a
//           guest is browsing), and when the connection comes back.
//  Download data -> shared validator (any error = rejected, the last good copy stays) ->
//           every image into the image store -> only then saved as "pending". An interrupted
//           download leaves no pending record; the next check resumes and skips the images
//           already stored.
//  Apply    only at the idle reset (App remounts with the new menu), or at the next launch.
import { absoluteImageUrl, appImageBase, setActiveMenu } from '../data/menu.ts'
import type { Menu } from '../data/types.ts'
import { formatIssue, validateMenu } from '../data/validate.ts'
import { currentBranch } from './branch.ts'
import { createRemote, fetchWithTimeout, type RemoteSource } from './remote.ts'
import { imageStore, kvDel, kvGet, kvSet, persistState, requestPersistentStorage } from './storage.ts'

/**
 * A stored copy remembers where it came from: `source` (project URL) and `imageBase`
 * (where its relative image paths live). Images are stored under their absolute URL.
 */
type Stored = { version: number; data: Menu; savedAt: number; source?: string; imageBase?: string }
type Prepared = { stored: Stored; images: Record<string, string> }

export type SyncState = 'belum' | 'nonaktif' | 'memeriksa' | 'mengunduh' | 'terbaru' | 'siap' | 'ditolak' | 'offline' | 'gagal'

const status = {
  state: 'belum' as SyncState,
  detail: '',
  /** 0 = the bundled menu. */
  version: 0,
  pendingVersion: null as number | null,
  lastCheckAt: null as number | null,
  lastReason: '',
  checks: 0,
  rejected: null as { version: number; errors: string[] } | null,
}

let remote: RemoteSource | null = null
let current: Prepared | null = null
let prepared: Prepared | null = null
let running: Promise<void> | null = null
let idle = true
let due = false
let started = false

const setState = (state: SyncState, detail = '') => {
  status.state = state
  status.detail = detail
}
const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

export function getSyncStatus() {
  return {
    ...status,
    branch: currentBranch(),
    source: current ? ('sinkron' as const) : ('bawaan' as const),
    persist: persistState(),
    imageStore: imageStore().kind,
    remote: remote ? remote.name : null,
  }
}

const baseOf = (s: Stored) => s.imageBase || appImageBase()

/** Every image the menu needs, as absolute URLs (all branches, so a branch change needs no download). */
function imageUrls(s: Stored): string[] {
  const base = baseOf(s)
  const set = new Set<string>()
  for (const p of s.data.products) {
    set.add(absoluteImageUrl(p.image, base))
    if (p.thumb) set.add(absoluteImageUrl(p.thumb, base))
  }
  return Array.from(set)
}

/** Stores every missing image; fetches 4 at a time. Throws if any failed (after trying all). */
async function downloadImages(urls: string[]) {
  const store = imageStore()
  const queue = urls.slice()
  let failed = 0
  let firstError = ''
  const worker = async () => {
    for (let url = queue.shift(); url; url = queue.shift()) {
      try {
        if (await store.has(url)) continue
        const res = await fetchWithTimeout(url, {}, 30000)
        const type = res.headers.get('content-type') || ''
        if (type.indexOf('image/') !== 0) throw new Error(`bukan gambar (${type || 'tanpa jenis'}): ${url}`)
        await store.put(url, await res.blob())
      } catch (e) {
        failed++
        if (!firstError) firstError = message(e)
      }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()])
  if (failed) throw new Error(`${failed} foto gagal diunduh (${firstError})`)
}

/** Local blob: URLs for every image; throws if one is missing from the store. */
async function prepare(stored: Stored): Promise<Prepared> {
  const store = imageStore()
  const images: Record<string, string> = {}
  try {
    for (const url of imageUrls(stored)) {
      const blob = await store.get(url)
      if (!blob) throw new Error(`foto belum tersimpan: ${url}`)
      images[url] = URL.createObjectURL(blob)
    }
  } catch (e) {
    revoke(images)
    throw e
  }
  return { stored, images }
}

/** Later, so images still on screen during the remount keep working. */
const revoke = (images: Record<string, string>, delay = 0) => {
  const run = () => Object.keys(images).forEach((k) => URL.revokeObjectURL(images[k]))
  if (delay) window.setTimeout(run, delay)
  else run()
}

function activate(prep: Prepared) {
  const old = current
  setActiveMenu(prep.stored.data, prep.images, baseOf(prep.stored))
  current = prep
  status.version = prep.stored.version
  if (old) revoke(old.images, 10000)
}

/**
 * Before the first render: use the stored synced menu if there is one. A version that was
 * downloaded but not yet applied is applied now (nobody is using the app yet).
 * Any problem -> the bundled menu, which is already active.
 */
export async function bootMenu(stillBooting: () => boolean) {
  requestPersistentStorage()
  const [cur, pend] = await Promise.all([kvGet<Stored>('current'), kvGet<Stored>('pending')])
  for (const cand of [pend, cur]) {
    if (!cand || !validateMenu(cand.data).ok) continue
    let prep: Prepared
    try {
      prep = await prepare(cand)
    } catch {
      continue // images missing (e.g. storage evicted): try the next candidate
    }
    if (!stillBooting()) {
      // Storage was too slow and the bundled menu is already on screen: wait for the idle reset.
      prepared = prep
      status.pendingVersion = cand.version
      return
    }
    activate(prep)
    if (cand === pend) await kvSet('current', pend)
    break
  }
  if (pend) await kvDel('pending')
}

async function runCheck(reason: string) {
  status.checks++
  status.lastCheckAt = Date.now()
  status.lastReason = reason
  if (!remote) return
  if (navigator.onLine === false) return setState('offline', 'tidak ada koneksi')
  setState('memeriksa')
  const latest = await remote.latestVersion()
  if (latest === null) return setState('terbaru', 'belum ada menu yang diterbitkan')
  // Same version from the same source = nothing to do. After a move to another Supabase
  // project the source differs, so the tablet re-downloads even if the number is equal.
  const have = prepared ? prepared.stored : current ? current.stored : null
  if (have && latest === have.version && have.source === remote.id)
    return setState(prepared ? 'siap' : 'terbaru', `versi ${have.version}`)
  if (status.rejected && status.rejected.version === latest)
    return setState('ditolak', `versi ${latest} tidak lolos pemeriksaan; tetap memakai versi ${status.version}`)

  const snap = await remote.fetchVersion(latest)
  const res = validateMenu(snap.data)
  if (!res.ok) {
    status.rejected = { version: snap.version, errors: res.errors.slice(0, 5).map((i) => formatIssue(i, 'id')) }
    return setState('ditolak', `versi ${snap.version} tidak lolos pemeriksaan; tetap memakai versi ${status.version}`)
  }
  setState('mengunduh', `versi ${snap.version}`)
  const stored: Stored = {
    version: snap.version,
    data: snap.data as Menu,
    savedAt: Date.now(),
    source: remote.id,
    imageBase: remote.imageBase,
  }
  await downloadImages(imageUrls(stored))
  const prep = await prepare(stored)
  await kvSet('pending', stored)
  if (prepared) revoke(prepared.images)
  prepared = prep
  status.pendingVersion = stored.version
  setState('siap', `versi ${stored.version} dipakai saat layar kembali ke awal`)
}

/** Checks for a new published version now (one check at a time). */
export function checkNow(reason = 'manual'): Promise<void> {
  if (!remote) return Promise.resolve()
  if (!running) {
    running = runCheck(reason)
      .catch((e) => setState(navigator.onLine === false ? 'offline' : 'gagal', message(e)))
      .then(() => {
        running = null
      })
  }
  return running
}

/** Deletes stored images no longer used by the current menu. */
async function cleanImages() {
  if (!current || running) return
  const keep = new Set(imageUrls(current.stored))
  const store = imageStore()
  for (const url of await store.keys()) if (!keep.has(url)) await store.remove(url)
}

/**
 * Called by the idle reset. Runs a deferred scheduled check, and applies a downloaded
 * version if one is ready. Returns true when the menu changed (the app must remount).
 */
export function syncAtIdle(): boolean {
  idle = true
  if (due) {
    due = false
    checkNow('jadwal')
  }
  if (!prepared) return false
  const prep = prepared
  prepared = null
  activate(prep)
  status.pendingVersion = null
  setState('terbaru', `versi ${prep.stored.version} dipakai`)
  kvSet('current', prep.stored)
    .then(() => kvDel('pending'))
    .then(cleanImages)
    .catch(() => undefined)
  return true
}

function intervalMs() {
  if (import.meta.env.DEV) {
    const m = /[?&]sync=(\d+)/.exec(window.location.search) // DEV ONLY: seconds, for tests
    if (m) return Math.max(1, parseInt(m[1], 10)) * 1000
  }
  return 30 * 60 * 1000
}

/** After the first render: check now, on a timer while idle, and when back online. */
export function startSync() {
  if (started) return
  started = true
  remote = createRemote()
  if (import.meta.env.DEV) (window as any).__kbSync = { status: getSyncStatus, check: () => checkNow('manual') }
  if (!remote) return setState('nonaktif', 'sumber menu online belum diatur; memakai menu bawaan')
  const busy = () => {
    idle = false
  }
  const opts = { capture: true, passive: true }
  ;['pointerdown', 'touchstart', 'keydown'].forEach((e) => document.addEventListener(e, busy, opts))
  window.setInterval(() => {
    if (idle) checkNow('jadwal')
    else due = true // a guest is browsing: check at the next idle reset
  }, intervalMs())
  window.addEventListener('online', () => checkNow('online'))
  checkNow('mulai')
}
