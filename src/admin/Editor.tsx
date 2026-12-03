// The editor after login: header (save status, Pratinjau), the current screen, and the
// navigation (bottom tabs on a phone, a sidebar on a laptop). Screens are hash routes so the
// phone's back button works: #/produk, #/produk/<id>, #/kategori, #/terbitkan, #/riwayat,
// #/lainnya, and #/pratinjau?kembali=<route> (the preview, drawn OVER the still-mounted screen
// it came from, so scroll position and unsaved edits stay; "Kembali" goes to <route>).
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { menusEqual } from './lib/diff.ts'
import { forPublish } from './lib/draft.ts'
import { publishChecks } from './lib/checks.ts'
import Categories from './screens/Categories.tsx'
import History from './screens/History.tsx'
import More from './screens/More.tsx'
import Preview from './screens/Preview.tsx'
import ProductEdit from './screens/ProductEdit.tsx'
import ProductList from './screens/ProductList.tsx'
import Publish from './screens/Publish.tsx'
import { Button, Dialog, Icon, Notice } from './ui.tsx'
import { useDraft, type DraftStore, type SaveState } from './useDraft.ts'

export type Route = { name: 'produk' | 'kategori' | 'terbitkan' | 'riwayat' | 'lainnya' | 'pratinjau'; id?: string; kembali?: string }

const SCREENS = ['produk', 'kategori', 'terbitkan', 'riwayat', 'lainnya', 'pratinjau']
/** A screen route that the preview may return to, e.g. "produk/es-kopi-susu" (never the preview itself). */
export const RETURN_ROUTE = /^(produk|kategori|terbitkan|riwayat|lainnya)(\/[a-z0-9-]+)?$/

function parse(hash: string): Route {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?')
  const parts = path.split('/').map((x) => {
    try {
      return decodeURIComponent(x)
    } catch {
      return ''
    }
  })
  const name = parts[0] as Route['name']
  if (SCREENS.indexOf(name) === -1) return { name: 'produk' }
  if (name === 'pratinjau') {
    const m = /(?:^|&)kembali=([^&]*)/.exec(query)
    let back = ''
    try {
      back = m ? decodeURIComponent(m[1]) : ''
    } catch {
      back = ''
    }
    return { name, kembali: RETURN_ROUTE.test(back) ? back : 'produk' }
  }
  return parts[1] ? { name, id: parts[1] } : { name }
}
const routePath = (r: Route) => (r.id ? `${r.name}/${encodeURIComponent(r.id)}` : r.name)

export const go = (path: string) => {
  window.location.hash = `#/${path}`
}

/** Scroll position of the screen under the preview (restored on "Kembali"; same page only). */
let scrollUnderPreview: number | null = null

/** Opens the preview over the current screen, remembering where "Kembali" returns to. */
export function openPreview() {
  const cur = parse(window.location.hash)
  if (cur.name === 'pratinjau') return
  scrollUnderPreview = window.scrollY
  go(`pratinjau?kembali=${encodeURIComponent(routePath(cur))}`)
}

/**
 * Leaves the preview for `kembali` WITHOUT relying on browser history: history.back() leaves the
 * admin when the preview was opened directly (new tab, reload, link), and Safari can spend it on
 * the preview iframe instead. location.replace with only a new #hash is an in-page navigation:
 * no reload, so the draft and any unsaved edits stay; the preview entry is replaced, so the
 * phone's back button doesn't return to it.
 */
export function leavePreview(kembali: string) {
  const target = RETURN_ROUTE.test(kembali) ? kembali : 'produk'
  window.location.replace(`${window.location.pathname}${window.location.search}#/${target}`)
}

function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(window.location.hash))
  useEffect(() => {
    // Ignore Supabase's own "#access_token=..." links; only "#/..." are routes.
    const on = () => (window.location.hash === '' || window.location.hash.startsWith('#/')) && setRoute(parse(window.location.hash))
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  // Scroll to the top for a new screen, but not when the preview opens or closes over it.
  const screen = route.name === 'pratinjau' ? parse(`#/${route.kembali}`) : route
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [screen.name, screen.id])
  return route
}

const saveText: Record<SaveState, string> = {
  saved: 'Tersimpan',
  pending: 'Menyimpan…',
  saving: 'Menyimpan…',
  error: 'Belum tersimpan',
  conflict: 'Perlu dicek',
}

const tabs: { name: Route['name']; label: string; icon: string }[] = [
  { name: 'produk', label: 'Produk', icon: 'box' },
  { name: 'kategori', label: 'Kategori', icon: 'tag' },
  { name: 'terbitkan', label: 'Terbitkan', icon: 'send' },
  { name: 'riwayat', label: 'Riwayat', icon: 'clock' },
  { name: 'lainnya', label: 'Lainnya', icon: 'more' },
]

export type ScreenProps = { store: DraftStore; email: string; onLogout: () => void }

export default function Editor({ email, onLogout }: { email: string; onLogout: () => void }) {
  const store = useDraft()
  const route = useRoute()
  const { draft, published, branches } = store

  const checks = useMemo(() => (draft ? publishChecks(draft) : null), [draft])

  // Back from the preview: put the screen underneath where it was. Browsers differ here
  // (Chrome may scroll the focused field into view while the overlay locks the page).
  const previewOpen = route.name === 'pratinjau'
  useLayoutEffect(() => {
    if (previewOpen || scrollUnderPreview === null) return
    const y = scrollUnderPreview
    scrollUnderPreview = null
    window.scrollTo(0, y)
    requestAnimationFrame(() => window.scrollTo(0, y))
  }, [previewOpen])
  const unpublished = useMemo(() => !!draft && !menusEqual(published ? published.data : null, forPublish(draft, branches)), [draft, published, branches])

  if (store.loading)
    return (
      <main className="gate">
        <span className="spinner spinner--big" aria-label="Memuat" />
      </main>
    )
  if (store.loadError || !draft || !checks)
    return (
      <main className="gate">
        <div className="gate__card stack">
          <h1 className="gate__title">Menu belum bisa dimuat</h1>
          <Notice kind="error">{store.loadError || 'Draf tidak ditemukan.'}</Notice>
          <Button kind="primary" block onClick={store.reload}>
            Coba lagi
          </Button>
        </div>
      </main>
    )

  // The preview is drawn over the screen it was opened from; that screen stays mounted, so its
  // scroll position and local state survive opening and closing the preview.
  const preview = route.name === 'pratinjau' ? route : null
  const at = preview ? parse(`#/${preview.kembali}`) : route

  const props: ScreenProps = { store, email, onLogout }
  let screen
  // keyed: every product gets a fresh editor (no photo/upload state carried over)
  if (at.name === 'produk' && at.id) screen = <ProductEdit key={at.id} {...props} id={at.id} checks={checks} />
  else if (at.name === 'kategori') screen = <Categories {...props} />
  else if (at.name === 'terbitkan') screen = <Publish {...props} />
  else if (at.name === 'riwayat') screen = <History {...props} />
  else if (at.name === 'lainnya') screen = <More {...props} />
  else screen = <ProductList {...props} checks={checks} />

  const s = store.saveState
  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar__title">
          <span className="topbar__brand">Kelola menu</span>
          <span className={`save save--${s}`} role="status" title={store.saveError || undefined}>
            <span className="save__dot" aria-hidden="true" />
            {saveText[s]}
          </span>
        </div>
        <Button kind="secondary" small icon="eye" onClick={openPreview}>
          Pratinjau
        </Button>
      </header>

      <nav className="nav" aria-label="Menu pengelola">
        <p className="nav__brand">Kedai Kopi Bersahaja</p>
        {tabs.map((t) => (
          <a key={t.name} href={`#/${t.name}`} className={`nav__item${at.name === t.name ? ' is-on' : ''}`} aria-current={at.name === t.name ? 'page' : undefined}>
            <span className="nav__icon">
              <Icon name={t.icon} />
              {t.name === 'terbitkan' && unpublished ? <span className="nav__badge" aria-label="ada perubahan yang belum terbit" /> : null}
            </span>
            <span className="nav__label">{t.label}</span>
          </a>
        ))}
      </nav>

      <main className="main">
        {s === 'error' ? (
          <Notice kind="warning">Perubahan terakhir belum tersimpan (koneksi terputus?). Akan dicoba lagi otomatis; jangan tutup halaman ini dulu.</Notice>
        ) : null}
        {screen}
      </main>

      {s === 'conflict' ? <ConflictDialog store={store} /> : null}
      {preview ? <Preview store={store} kembali={preview.kembali || 'produk'} /> : null}
    </div>
  )
}

function ConflictDialog({ store }: { store: DraftStore }) {
  const [busy, setBusy] = useState(false)
  return (
    <Dialog title="Draf diubah di perangkat lain" onClose={() => {}}>
      <p>
        Draf baru saja disimpan dari perangkat lain{store.conflictBy ? ` (${store.conflictBy})` : ''}, jadi perubahan di halaman ini belum tersimpan. Pilih yang dipakai:
      </p>
      <div className="stack">
        <Button kind="primary" block busy={busy} onClick={() => (setBusy(true), store.resolveConflict('theirs'))}>
          Muat draf terbaru (perubahan di sini dibuang)
        </Button>
        <Button kind="secondary" block busy={busy} onClick={() => (setBusy(true), store.resolveConflict('mine').then(() => setBusy(false)))}>
          Simpan versi di halaman ini (timpa)
        </Button>
      </div>
    </Dialog>
  )
}
