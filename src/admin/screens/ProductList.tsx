import { useState } from 'react'
import { addProduct, moveProduct, newProduct } from '../lib/draft.ts'
import type { CheckResult } from '../lib/checks.ts'
import { go, type ScreenProps } from '../Editor.tsx'
import { Button, Dialog, Field, Icon, PriceTag, Thumb } from '../ui.tsx'

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')

export default function ProductList({ store, checks }: ScreenProps & { checks: CheckResult }) {
  const menu = store.draft!
  const [query, setQuery] = useState('')
  const [sorting, setSorting] = useState(false)
  const [adding, setAdding] = useState(false)
  const branchLabel = (slug: string) => (store.branches.find((b) => b.slug === slug) || { label: slug }).label

  const errorsOf = (id: string) => checks.errors.filter((e) => e.productId === id).length
  const q = norm(query.trim())
  const shown = (name: string) => !q || norm(name).indexOf(q) !== -1

  return (
    <section className="screen">
      <div className="screen__head">
        <h1>Produk</h1>
        <div className="row">
          <Button kind={sorting ? 'primary' : 'ghost'} small icon={sorting ? 'check' : 'sort'} onClick={() => setSorting(!sorting)}>
            {sorting ? 'Selesai' : 'Atur urutan'}
          </Button>
          {!sorting ? (
            <Button kind="primary" small icon="plus" onClick={() => setAdding(true)}>
              Tambah
            </Button>
          ) : null}
        </div>
      </div>

      {!sorting ? (
        <div className="search">
          <Icon name="search" size={20} />
          <input className="input" type="search" placeholder="Cari produk" aria-label="Cari produk" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      ) : (
        <p className="muted">Ketuk panah untuk memindahkan produk di dalam kategorinya. Urutan ini sama dengan urutan di tablet.</p>
      )}

      {checks.errors.length ? (
        <p className="issue-line">
          <Icon name="alert" size={18} /> {checks.errors.length} hal perlu diperbaiki sebelum terbit. Produk yang bermasalah ditandai.
        </p>
      ) : null}

      {menu.categories.map((c) => {
        const items = menu.products.filter((p) => p.categoryId === c.id)
        const visible = items.filter((p) => shown(p.name))
        if (q && !visible.length) return null
        return (
          <div key={c.id} className="group">
            <h2 className="group__title">
              {c.label} <span className="group__count">{items.length}</span>
            </h2>
            {!items.length ? <p className="muted group__empty">Belum ada produk di kategori ini.</p> : null}
            <ul className="list">
              {visible.map((p, i) => {
                const errs = errorsOf(p.id)
                const hidden = p.hiddenInBranches || []
                const body = (
                  <>
                    <Thumb product={p} />
                    <span className="item__main">
                      <span className="item__name">{p.name || 'Tanpa nama'}</span>
                      <span className="item__meta">
                        <PriceTag product={p} />
                        {p.promo ? <span className="chip chip--promo">Promo</span> : null}
                        {p.hot ? <span className="chip">Panas</span> : null}
                        {hidden.length ? <span className="chip chip--muted">Tidak tampil di {hidden.map(branchLabel).join(', ')}</span> : null}
                      </span>
                    </span>
                  </>
                )
                return (
                  <li key={p.id} className="item">
                    {sorting ? (
                      <div className="item__row">
                        {body}
                        <span className="item__sort">
                          <Button kind="ghost" small icon="up" label={`Naikkan ${p.name}`} disabled={i === 0} onClick={() => store.edit((m) => moveProduct(m, p.id, -1))} />
                          <Button kind="ghost" small icon="down" label={`Turunkan ${p.name}`} disabled={i === items.length - 1} onClick={() => store.edit((m) => moveProduct(m, p.id, 1))} />
                        </span>
                      </div>
                    ) : (
                      <a className="item__row pressable" href={`#/produk/${encodeURIComponent(p.id)}`}>
                        {body}
                        {errs ? (
                          <span className="item__err" aria-label={`${errs} masalah`}>
                            {errs}
                          </span>
                        ) : (
                          <Icon name="right" size={18} />
                        )}
                      </a>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
      {q && !menu.products.some((p) => shown(p.name)) ? <p className="muted center">Produk “{query.trim()}” belum ada, ya.</p> : null}

      {adding ? <AddProduct store={store} onClose={() => setAdding(false)} /> : null}
    </section>
  )
}

function AddProduct({ store, onClose }: { store: ScreenProps['store']; onClose: () => void }) {
  const menu = store.draft!
  const [name, setName] = useState('')
  const [cat, setCat] = useState(menu.categories[0] ? menu.categories[0].id : '')
  const ok = name.trim().length > 1 && !!cat
  const add = () => {
    if (!ok) return
    const p = newProduct(menu, name, cat)
    store.edit((m) => addProduct(m, p))
    onClose()
    go(`produk/${encodeURIComponent(p.id)}`)
  }
  return (
    <Dialog
      title="Produk baru"
      onClose={onClose}
      actions={
        <>
          <Button kind="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button kind="primary" disabled={!ok} onClick={add}>
            Lanjut
          </Button>
        </>
      }
    >
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
      >
        <Field label="Nama produk" hint="Foto, harga, dan lainnya diisi di langkah berikutnya.">
          {(id) => <input id={id} className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Misalnya: Es Kopi Pandan" />}
        </Field>
        <Field label="Kategori">
          {(id) => (
            <select id={id} className="input" value={cat} onChange={(e) => setCat(e.target.value)}>
              {menu.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          )}
        </Field>
      </form>
    </Dialog>
  )
}
