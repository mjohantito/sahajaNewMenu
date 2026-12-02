// Device storage for the synced menu.
//   - IndexedDB "kb-menu", store "kv": the current and pending menu versions + sync info.
//   - Images: Cache API cache "kb-images-v1" (keyed by absolute URL; the 5d service worker
//     serves from the same cache). The Cache API only exists on secure origins (https,
//     localhost), so on plain http (the LAN dev server) images go to IndexedDB store "images".

const DB_NAME = 'kb-menu'
const KV = 'kv'
const IMAGES = 'images'
export const IMAGE_CACHE = 'kb-images-v1'

let dbPromise: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB tidak tersedia'))
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(KV)) db.createObjectStore(KV)
      if (!db.objectStoreNames.contains(IMAGES)) db.createObjectStore(IMAGES)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
    req.onblocked = () => reject(new Error('IndexedDB diblokir'))
  })
  dbPromise.catch(() => {
    dbPromise = null // allow a retry later
  })
  return dbPromise
}

function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode)
        const req = fn(tx.objectStore(store))
        // Resolve on transaction completion so writes are durable before we move on.
        tx.oncomplete = () => resolve(req.result as T)
        tx.onerror = () => reject(tx.error)
        tx.onabort = () => reject(tx.error || new Error('transaksi dibatalkan'))
      }),
  )
}

export const kvGet = <T>(key: string) => run<T | undefined>(KV, 'readonly', (s) => s.get(key))
export const kvSet = (key: string, value: unknown) => run<unknown>(KV, 'readwrite', (s) => s.put(value, key)).then(() => undefined)
export const kvDel = (key: string) => run<unknown>(KV, 'readwrite', (s) => s.delete(key)).then(() => undefined)

// ---------- images

export type ImageStore = {
  kind: 'cache' | 'indexeddb'
  has(url: string): Promise<boolean>
  get(url: string): Promise<Blob | undefined>
  put(url: string, blob: Blob): Promise<void>
  keys(): Promise<string[]>
  remove(url: string): Promise<void>
}

const cacheStore = (): ImageStore => {
  const open = () => caches.open(IMAGE_CACHE)
  return {
    kind: 'cache',
    has: (url) => open().then((c) => c.match(url)).then((r) => !!r),
    get: (url) =>
      open()
        .then((c) => c.match(url))
        .then((r) => (r ? r.blob() : undefined)),
    put: (url, blob) =>
      open().then((c) => c.put(url, new Response(blob, { headers: { 'content-type': blob.type || 'application/octet-stream' } }))),
    keys: () =>
      open()
        .then((c) => c.keys())
        .then((reqs) => reqs.map((r) => r.url)),
    remove: (url) =>
      open()
        .then((c) => c.delete(url))
        .then(() => undefined),
  }
}

const idbStore = (): ImageStore => ({
  kind: 'indexeddb',
  has: (url) => run<number>(IMAGES, 'readonly', (s) => s.count(url)).then((n) => n > 0),
  get: (url) => run<Blob | undefined>(IMAGES, 'readonly', (s) => s.get(url)),
  put: (url, blob) => run<unknown>(IMAGES, 'readwrite', (s) => s.put(blob, url)).then(() => undefined),
  keys: () => run<IDBValidKey[]>(IMAGES, 'readonly', (s) => s.getAllKeys()).then((k) => k.map(String)),
  remove: (url) => run<unknown>(IMAGES, 'readwrite', (s) => s.delete(url)).then(() => undefined),
})

let images: ImageStore | null = null
export function imageStore(): ImageStore {
  if (!images) images = typeof caches !== 'undefined' && window.isSecureContext ? cacheStore() : idbStore()
  return images
}

// ---------- persistent storage

export type PersistState = 'ya' | 'tidak' | 'tidak didukung' | 'belum'
let persist: PersistState = 'belum'
export const persistState = () => persist

/**
 * Asks the browser not to evict our data under storage pressure. Chrome grants it silently
 * for installed PWAs / engaged sites; it only exists on secure origins.
 */
export function requestPersistentStorage(): Promise<PersistState> {
  const sm = navigator.storage
  if (!sm || typeof sm.persist !== 'function') {
    persist = 'tidak didukung'
    return Promise.resolve(persist)
  }
  return sm
    .persisted()
    .then((already) => already || sm.persist())
    .then((ok) => (persist = ok ? 'ya' : 'tidak'))
    .catch(() => (persist = 'tidak'))
}
