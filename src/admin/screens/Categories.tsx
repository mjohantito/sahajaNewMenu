import { useState } from 'react'
import { addCategory, moveCategory, removeCategory, updateCategory } from '../lib/draft.ts'
import type { ScreenProps } from '../Editor.tsx'
import { Button, Confirm, Dialog, Field, Notice } from '../ui.tsx'

export default function Categories({ store }: ScreenProps) {
  const menu = store.draft!
  const [adding, setAdding] = useState(false)
  const [label, setLabel] = useState('')
  const [removing, setRemoving] = useState<string | null>(null)
  const count = (id: string) => menu.products.filter((p) => p.categoryId === id).length
  const removingCat = menu.categories.find((c) => c.id === removing)

  return (
    <section className="screen">
      <div className="screen__head">
        <h1>Kategori</h1>
        <Button kind="primary" small icon="plus" onClick={() => setAdding(true)}>
          Tambah
        </Button>
      </div>
      <p className="muted">Urutan di sini sama dengan urutan tombol kategori di tablet. Nama kategori bisa langsung diubah.</p>

      <ul className="list">
        {menu.categories.map((c, i) => (
          <li key={c.id} className="item">
            <div className="item__row">
              <span className="item__main">
                <input
                  className="input input--strong"
                  value={c.label}
                  maxLength={24}
                  aria-label={`Nama kategori ${c.label}`}
                  onChange={(e) => store.edit((m) => updateCategory(m, c.id, { label: e.target.value }))}
                />
                <span className="item__meta muted">{count(c.id) ? `${count(c.id)} produk` : 'belum ada produk'}</span>
              </span>
              <span className="item__sort">
                <Button kind="ghost" small icon="up" label={`Naikkan ${c.label}`} disabled={i === 0} onClick={() => store.edit((m) => moveCategory(m, c.id, -1))} />
                <Button kind="ghost" small icon="down" label={`Turunkan ${c.label}`} disabled={i === menu.categories.length - 1} onClick={() => store.edit((m) => moveCategory(m, c.id, 1))} />
                <Button kind="ghost" small icon="trash" label={`Hapus ${c.label}`} onClick={() => setRemoving(c.id)} />
              </span>
            </div>
          </li>
        ))}
      </ul>

      {adding ? (
        <Dialog
          title="Kategori baru"
          onClose={() => setAdding(false)}
          actions={
            <>
              <Button kind="ghost" onClick={() => setAdding(false)}>
                Batal
              </Button>
              <Button
                kind="primary"
                disabled={!label.trim()}
                onClick={() => {
                  store.edit((m) => addCategory(m, label).menu)
                  setLabel('')
                  setAdding(false)
                }}
              >
                Tambah
              </Button>
            </>
          }
        >
          <Field label="Nama kategori" hint="Singkat saja, misalnya “Teh” atau “Makanan”.">
            {(id) => <input id={id} className="input" value={label} maxLength={24} onChange={(e) => setLabel(e.target.value)} />}
          </Field>
        </Dialog>
      ) : null}

      {removingCat ? (
        count(removingCat.id) ? (
          <Dialog title={`“${removingCat.label}” belum bisa dihapus`} onClose={() => setRemoving(null)}>
            <Notice kind="info">Masih ada {count(removingCat.id)} produk di kategori ini. Pindahkan produknya ke kategori lain (atau hapus produknya) dulu, ya.</Notice>
          </Dialog>
        ) : (
          <Confirm
            title={`Hapus kategori “${removingCat.label}”?`}
            confirmLabel="Hapus"
            danger
            onClose={() => setRemoving(null)}
            onConfirm={() => {
              store.edit((m) => removeCategory(m, removingCat.id))
              setRemoving(null)
            }}
          >
            <p>Kategori ini kosong. Tablet baru berubah setelah diterbitkan.</p>
          </Confirm>
        )
      ) : null}
    </section>
  )
}
