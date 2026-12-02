// The editor after login: header (save status, Pratinjau), the current screen, and the
// navigation (bottom tabs on a phone, a sidebar on a laptop). Screens are hash routes so the
// phone's back button works: #/produk, #/produk/<id>, #/kategori, #/terbitkan, #/riwayat,
// #/lainnya, #/pratinjau.
import { useEffect, useMemo, useState } from 'react'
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

export type Route = { name: 'produk' | 'kategori' | 'terbitkan' | 'riwayat' | 'lainnya' | 'pratinjau'; id?: string }

function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent)
  const name = parts[0] as Route['name']
  if (['produk', 'kategori', 'terbitkan', 'riwayat', 'lainnya', 'pratinjau'].indexOf(name) === -1) return { name: 'produk' }
  return parts[1] ? { name, id: parts[1] } : { name }
}
export const go = (path: string) => {
  window.location.hash = `#/${path}`
}

function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(window.location.hash))
  useEffect(() => {
    // Ignore Supabase's own "#access_token=..." links; only "#/..." are routes.
    const on = () => (window.location.hash === '' || window.location.hash.startsWith('#/')) && setRoute(parse(window.location.hash))
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [route.name, route.id])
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

  if (route.name === 'pratinjau') return <Preview store={store} />

  const props: ScreenProps = { store, email, onLogout }
  let screen
  // keyed: every product gets a fresh editor (no photo/upload state carried over)
  if (route.name === 'produk' && route.id) screen = <ProductEdit key={route.id} {...props} id={route.id} checks={checks} />
  else if (route.name === 'kategori') screen = <Categories {...props} />
  else if (route.name === 'terbitkan') screen = <Publish {...props} />
  else if (route.name === 'riwayat') screen = <History {...props} />
  else if (route.name === 'lainnya') screen = <More {...props} />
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
        <Button kind="secondary" small icon="eye" onClick={() => go('pratinjau')}>
          Pratinjau
        </Button>
      </header>

      <nav className="nav" aria-label="Menu pengelola">
        <p className="nav__brand">Kedai Kopi Bersahaja</p>
        {tabs.map((t) => (
          <a key={t.name} href={`#/${t.name}`} className={`nav__item${route.name === t.name ? ' is-on' : ''}`} aria-current={route.name === t.name ? 'page' : undefined}>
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
