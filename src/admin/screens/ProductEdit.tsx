import { useRef, useState } from 'react'
import { formatPrice } from '../../data/format.ts'
import type { Choice, Menu, OptionGroup, Product } from '../../data/types.ts'
import { uploadPhoto } from '../lib/api.ts'
import { issuesFor, type CheckResult } from '../lib/checks.ts'
import { moveItem, newChoice, newGroup, removeProduct, setDefaultChoice, setGroupType, uniqueId, updateProduct } from '../lib/draft.ts'
import { processPhoto, tintFromUrl, type PhotoKind, type ProcessedPhoto } from '../lib/photo.ts'
import { photoPaths } from '../lib/photoNames.ts'
import { go, type ScreenProps } from '../Editor.tsx'
import { photoUrl, supabase } from '../supabase.ts'
import { Button, Confirm, Dialog, Field, Icon, Notice, PriceInput, Segmented, Thumb, Toggle } from '../ui.tsx'

const kb = (n: number) => `${Math.max(1, Math.round(n / 1024))} KB`

export default function ProductEdit({ store, id, checks }: ScreenProps & { id: string; checks: CheckResult }) {
  const menu = store.draft!
  const p = menu.products.find((x) => x.id === id)
  const [confirmDelete, setConfirmDelete] = useState(false)
  if (!p)
    return (
      <section className="screen">
        <Notice kind="warning">Produk ini tidak ada (mungkin sudah dihapus).</Notice>
        <Button kind="primary" onClick={() => go('produk')}>
          Kembali ke daftar produk
        </Button>
      </section>
    )
  const set = (patch: Partial<Product>) => store.edit((m) => updateProduct(m, p.id, patch))
  const issues = issuesFor(checks, p.id)

  return (
    <section className="screen screen--edit">
      <div className="screen__head screen__head--sub">
        <Button kind="ghost" icon="back" label="Kembali ke daftar produk" onClick={() => go('produk')} />
        <h1 className="ellipsis">{p.name || 'Produk baru'}</h1>
      </div>

      {issues.length ? (
        <div className="issues">
          {issues.map((i, n) => (
            <p key={n} className={`issues__item issues__item--${i.level}`}>
              <Icon name="alert" size={18} />
              <span>{i.text.replace(/^Produk “[^”]*”(: | › )/, '').replace(/^Produk "[^"]*"(: | › )/, '')}</span>
            </p>
          ))}
        </div>
      ) : null}

      <Card title="Foto">
        <PhotoField product={p} onChange={set} />
      </Card>

      <Card title="Nama dan deskripsi">
        <Field label="Nama">{(fid) => <input id={fid} className="input" value={p.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} />}</Field>
        <Field label="Kategori">
          {(fid) => (
            <select id={fid} className="input" value={p.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
              {menu.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Deskripsi singkat" hint="Tampil di bawah nama, maksimal 2 baris." count={[p.shortDescription.length, 90]}>
          {(fid) => <textarea id={fid} className="input" rows={2} value={p.shortDescription} onChange={(e) => set({ shortDescription: e.target.value })} />}
        </Field>
        <Field label="Deskripsi lengkap" hint="Tampil di panel bawah.">
          {(fid) => <textarea id={fid} className="input" rows={5} value={p.longDescription} onChange={(e) => set({ longDescription: e.target.value })} />}
        </Field>
      </Card>

      <Card title="Harga">
        <Field label="Harga normal" hint="Dalam rupiah, misalnya 18000 (tampil sebagai 18rb).">
          {(fid) => <PriceInput id={fid} value={p.price} onChange={(v) => set({ price: v })} />}
        </Field>
        <Toggle
          label="Promo"
          hint="Tampil di DEALS dengan harga coret."
          checked={!!p.promo}
          onChange={(on) => set({ promo: on ? { price: p.promo ? p.promo.price : Math.round((p.price * 0.85) / 500) * 500 || 0 } : undefined })}
        />
        {p.promo ? (
          <Field
            label="Harga promo"
            error={p.promo.price && p.price && p.promo.price >= p.price ? 'Harga promo harus lebih murah dari harga normal.' : undefined}
            hint={p.promo.price && p.price > p.promo.price ? `Hemat ${formatPrice(p.price - p.promo.price)}.` : undefined}
          >
            {(fid) => <PriceInput id={fid} value={p.promo ? p.promo.price : 0} onChange={(v) => set({ promo: { price: v } })} />}
          </Field>
        ) : null}
      </Card>

      <Card title="Tampilan">
        <Toggle label="Sajian panas" hint="Menampilkan uap tipis di atas foto." checked={!!p.hot} onChange={(on) => set({ hot: on })} />
        <TintField product={p} onChange={set} />
      </Card>

      <Card title="Pilihan" hint="Untuk pratinjau harga saja (misalnya ukuran, gula, tambahan). Tidak ada pemesanan.">
        <OptionsEditor product={p} menu={menu} onChange={(groups) => set({ optionGroups: groups })} />
      </Card>

      <Card title="Rekomendasi" hint="Tampil di panel bawah, 2–4 produk paling pas.">
        <RecommendationsEditor product={p} menu={menu} onChange={(ids) => set({ recommendationIds: ids })} />
      </Card>

      <Card title="Cabang">
        {store.branches.length ? (
          store.branches.map((b) => {
            const hidden = (p.hiddenInBranches || []).indexOf(b.slug) !== -1
            return (
              <Toggle
                key={b.slug}
                label={`Tampil di ${b.label}`}
                checked={!hidden}
                onChange={(show) => {
                  const cur = (p.hiddenInBranches || []).filter((s) => s !== b.slug)
                  set({ hiddenInBranches: show ? cur : cur.concat(b.slug) })
                }}
              />
            )
          })
        ) : (
          <p className="muted">Belum ada cabang yang terdaftar, jadi produk ini tampil di semua tablet.</p>
        )}
      </Card>

      <div className="danger-zone">
        <Button kind="danger" icon="trash" onClick={() => setConfirmDelete(true)}>
          Hapus produk
        </Button>
        <span className="muted small">Kode: {p.id}</span>
      </div>

      {confirmDelete ? (
        <Confirm
          title={`Hapus “${p.name}”?`}
          confirmLabel="Hapus"
          danger
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => {
            store.edit((m) => removeProduct(m, p.id))
            go('produk')
          }}
        >
          <p>Produk ini juga dihapus dari rekomendasi produk lain. Tablet baru berubah setelah diterbitkan.</p>
        </Confirm>
      ) : null}
    </section>
  )
}

function Card({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card">
      <h2 className="card__title">{title}</h2>
      {hint ? <p className="card__hint">{hint}</p> : null}
      <div className="stack">{children}</div>
    </section>
  )
}

// ---------------------------------------------------------------------------- photo

function PhotoField({ product, onChange }: { product: Product; onChange: (patch: Partial<Product>) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const lastFile = useRef<File | null>(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState<ProcessedPhoto | null>(null)
  const [preview, setPreview] = useState('')

  const run = async (file: File, kind?: PhotoKind) => {
    setError('')
    setBusy('Mengolah foto…')
    try {
      const out = await processPhoto(file, kind)
      setBusy('Mengunggah…')
      const names = photoPaths(product.id, out.hero, out.thumb)
      const sb = supabase()
      await Promise.all([uploadPhoto(sb, names.hero, new Blob([out.hero as BlobPart], { type: 'image/webp' })), uploadPhoto(sb, names.thumb, new Blob([out.thumb as BlobPart], { type: 'image/webp' }))])
      const patch: Partial<Product> = { image: names.hero, thumb: names.thumb, imageType: out.kind }
      if (!product.tint) patch.tint = out.tint
      onChange(patch)
      setResult(out)
      if (preview) URL.revokeObjectURL(preview)
      setPreview(URL.createObjectURL(new Blob([out.hero as BlobPart], { type: 'image/webp' })))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy('')
    }
  }

  const src = preview || photoUrl(product.image)
  const isCutout = product.imageType === 'cutout'
  return (
    <div className="photo">
      <div className={`photo__preview photo__preview--${isCutout ? 'cutout' : 'photo'}`} style={{ ['--tint-l' as string]: product.tint ? product.tint.light : undefined, ['--tint-d' as string]: product.tint ? product.tint.dark : undefined }}>
        <span className="photo__circle" aria-hidden="true" />
        {src ? <img src={src} alt={`Foto ${product.name}`} /> : <span className="photo__empty">Belum ada foto</span>}
        {busy ? (
          <span className="photo__busy">
            <span className="spinner" aria-hidden="true" /> {busy}
          </span>
        ) : null}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/*"
        hidden
        data-testid="photo-input"
        onChange={(e) => {
          const f = e.target.files && e.target.files[0]
          e.target.value = ''
          if (f) {
            lastFile.current = f
            run(f)
          }
        }}
      />
      <div className="row row--wrap">
        <Button kind="primary" icon="image" busy={!!busy} onClick={() => input.current && input.current.click()}>
          {product.image ? 'Ganti foto' : 'Pilih foto'}
        </Button>
        {result && result.hasAlpha && lastFile.current ? (
          <Button kind="ghost" disabled={!!busy} onClick={() => lastFile.current && run(lastFile.current, result.kind === 'cutout' ? 'photo' : 'cutout')}>
            {result.kind === 'cutout' ? 'Jadikan foto biasa' : 'Jadikan latar transparan'}
          </Button>
        ) : null}
      </div>
      {error ? <Notice kind="error">{error}</Notice> : null}
      {result ? (
        <p className="photo__info">
          <Icon name="check" size={16} /> {result.kind === 'cutout' ? 'Latar transparan, tepi kosong dipotong' : 'Foto biasa, dipotong persegi'} · besar {result.heroPx}px ({kb(result.hero.length)}) · kecil{' '}
          {result.thumbPx}px ({kb(result.thumb.length)})
          {result.sourcePx < 1000 ? <span className="warn"> · foto asli kecil ({result.sourcePx}px), bisa kurang tajam</span> : null}
        </p>
      ) : (
        <p className="field__hint">PNG dengan latar transparan tampil “mengambang” di atas lingkaran warna. Foto biasa (JPG) tampil sebagai kotak membulat.</p>
      )}
    </div>
  )
}

function TintField({ product, onChange }: { product: Product; onChange: (patch: Partial<Product>) => void }) {
  const tint = product.tint || { light: '#F3DDB8', dark: '#3B2F22' }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const setOne = (k: 'light' | 'dark', v: string) => onChange({ tint: { ...tint, [k]: v.toUpperCase() } })
  const fromPhoto = async () => {
    setBusy(true)
    setError('')
    try {
      onChange({ tint: await tintFromUrl(photoUrl(product.thumb || product.image)) })
    } catch {
      setError('Warna belum bisa diambil dari foto ini.')
    }
    setBusy(false)
  }
  return (
    <div className="tint">
      <p className="field__label">Warna lingkaran latar</p>
      <div className="tint__row">
        {(['light', 'dark'] as const).map((k) => (
          <label key={k} className={`tint__swatch tint__swatch--${k}`}>
            <span className="tint__disc" style={{ background: tint[k] }}>
              <Thumb product={{ ...product, tint: undefined }} size={44} />
            </span>
            <span className="tint__label">{k === 'light' ? 'Tema terang' : 'Tema gelap'}</span>
            <span className="tint__hex">{tint[k]}</span>
            <input type="color" value={tint[k]} onChange={(e) => setOne(k, e.target.value)} aria-label={k === 'light' ? 'Warna untuk tema terang' : 'Warna untuk tema gelap'} />
          </label>
        ))}
      </div>
      {product.image ? (
        <Button kind="ghost" small icon="image" busy={busy} onClick={fromPhoto}>
          Ambil warna dari foto
        </Button>
      ) : null}
      {error ? <p className="field__error">{error}</p> : null}
      {!product.tint ? <p className="field__hint">Belum diatur: tablet memakai warna bawaan.</p> : null}
    </div>
  )
}

// ---------------------------------------------------------------------------- options

function OptionsEditor({ product, menu, onChange }: { product: Product; menu: Menu; onChange: (g: OptionGroup[]) => void }) {
  const groups = product.optionGroups
  const [copying, setCopying] = useState(false)
  const setGroup = (i: number, g: OptionGroup) => onChange(groups.map((x, n) => (n === i ? g : x)))
  const sources = menu.products.filter((x) => x.id !== product.id && x.optionGroups.length)

  return (
    <>
      {groups.map((g, gi) => (
        <div key={g.id} className="optgroup">
          <div className="optgroup__head">
            <input className="input input--strong" value={g.label} aria-label="Nama grup pilihan" placeholder="Misalnya: Ukuran" onChange={(e) => setGroup(gi, { ...g, label: e.target.value })} />
            <Button kind="ghost" small icon="up" label="Naikkan grup" disabled={gi === 0} onClick={() => onChange(moveItem(groups, gi, gi - 1))} />
            <Button kind="ghost" small icon="down" label="Turunkan grup" disabled={gi === groups.length - 1} onClick={() => onChange(moveItem(groups, gi, gi + 1))} />
            <Button kind="ghost" small icon="trash" label={`Hapus grup ${g.label}`} onClick={() => onChange(groups.filter((_, n) => n !== gi))} />
          </div>
          <Segmented
            label="Jenis pilihan"
            value={g.type}
            onChange={(t) => setGroup(gi, setGroupType(g, t))}
            options={[
              { value: 'single', label: 'Pilih satu' },
              { value: 'multi', label: 'Pilih beberapa' },
            ]}
          />
          <ul className="choices">
            {g.choices.map((c, ci) => (
              <li key={c.id} className="choice">
                <input className="input" value={c.label} aria-label="Nama isi pilihan" placeholder="Misalnya: Besar" onChange={(e) => setGroup(gi, { ...g, choices: g.choices.map((x, n) => (n === ci ? { ...x, label: e.target.value } : x)) })} />
                <span className="choice__delta">
                  <span aria-hidden="true">+</span>
                  <PriceInput value={c.priceDelta} placeholder="0" label={`Tambahan harga ${c.label}`} onChange={(v) => setGroup(gi, { ...g, choices: g.choices.map((x, n) => (n === ci ? ({ ...x, priceDelta: v } as Choice) : x)) })} />
                </span>
                <span className="choice__tools">
                  <button type="button" className={`default-btn${c.default ? ' is-on' : ''}`} aria-pressed={!!c.default} onClick={() => setGroup(gi, setDefaultChoice(g, c.id, !c.default))}>
                    {c.default ? <Icon name="check" size={16} /> : null}
                    Bawaan
                  </button>
                  <Button kind="ghost" small icon="up" label="Naikkan" disabled={ci === 0} onClick={() => setGroup(gi, { ...g, choices: moveItem(g.choices, ci, ci - 1) })} />
                  <Button kind="ghost" small icon="trash" label={`Hapus ${c.label}`} onClick={() => setGroup(gi, { ...g, choices: g.choices.filter((_, n) => n !== ci) })} />
                </span>
              </li>
            ))}
          </ul>
          <Button kind="ghost" small icon="plus" onClick={() => setGroup(gi, { ...g, choices: g.choices.concat(newChoice(g)) })}>
            Tambah isi pilihan
          </Button>
        </div>
      ))}
      <div className="row row--wrap">
        <Button kind="secondary" icon="plus" onClick={() => onChange(groups.concat(newGroup(product)))}>
          Grup pilihan baru
        </Button>
        {sources.length ? (
          <Button kind="ghost" icon="copy" onClick={() => setCopying(true)}>
            Salin dari produk lain
          </Button>
        ) : null}
      </div>
      {copying ? (
        <Dialog title="Salin pilihan dari…" onClose={() => setCopying(false)}>
          <ul className="list">
            {sources.map((s) => (
              <li key={s.id} className="item">
                <button
                  type="button"
                  className="item__row pressable"
                  onClick={() => {
                    const taken = groups.map((g) => g.id)
                    const copies = s.optionGroups.map((g) => {
                      const id = uniqueId(g.id, taken)
                      taken.push(id)
                      return { ...g, id, choices: g.choices.map((c) => ({ ...c })) }
                    })
                    onChange(groups.concat(copies))
                    setCopying(false)
                  }}
                >
                  <Thumb product={s} size={44} />
                  <span className="item__main">
                    <span className="item__name">{s.name}</span>
                    <span className="item__meta muted">{s.optionGroups.map((g) => g.label).join(', ')}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Dialog>
      ) : null}
    </>
  )
}

// ---------------------------------------------------------------------------- recommendations

const MAX_RECS = 4

function RecommendationsEditor({ product, menu, onChange }: { product: Product; menu: Menu; onChange: (ids: string[]) => void }) {
  const ids = product.recommendationIds
  const [picking, setPicking] = useState(false)
  const [query, setQuery] = useState('')
  const byId = new Map(menu.products.map((x) => [x.id, x]))
  const candidates = menu.products.filter((x) => x.id !== product.id && ids.indexOf(x.id) === -1 && x.name.toLowerCase().indexOf(query.trim().toLowerCase()) !== -1)
  return (
    <>
      {ids.length ? (
        <ul className="list list--compact">
          {ids.map((rid, i) => {
            const r = byId.get(rid)
            return (
              <li key={rid} className="item">
                <div className="item__row">
                  {r ? <Thumb product={r} size={40} /> : null}
                  <span className="item__main">
                    <span className="item__name">{r ? r.name : `(${rid} sudah dihapus)`}</span>
                  </span>
                  <span className="item__sort">
                    <Button kind="ghost" small icon="up" label="Naikkan" disabled={i === 0} onClick={() => onChange(moveItem(ids, i, i - 1))} />
                    <Button kind="ghost" small icon="x" label={`Hapus ${r ? r.name : rid} dari rekomendasi`} onClick={() => onChange(ids.filter((x) => x !== rid))} />
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="muted">Belum ada rekomendasi.</p>
      )}
      <Button kind="secondary" icon="plus" disabled={ids.length >= MAX_RECS} onClick={() => setPicking(true)}>
        {ids.length >= MAX_RECS ? 'Sudah 4 rekomendasi' : 'Tambah rekomendasi'}
      </Button>
      {picking ? (
        <Dialog title="Pilih rekomendasi" onClose={() => setPicking(false)}>
          <div className="search">
            <Icon name="search" size={20} />
            <input className="input" type="search" placeholder="Cari produk" aria-label="Cari produk" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <ul className="list list--compact">
            {candidates.map((c) => (
              <li key={c.id} className="item">
                <button
                  type="button"
                  className="item__row pressable"
                  onClick={() => {
                    const next = ids.concat(c.id)
                    onChange(next)
                    if (next.length >= MAX_RECS) setPicking(false)
                  }}
                >
                  <Thumb product={c} size={40} />
                  <span className="item__main">
                    <span className="item__name">{c.name}</span>
                  </span>
                  <Icon name="plus" size={18} />
                </button>
              </li>
            ))}
            {!candidates.length ? <p className="muted center">Tidak ada produk lain yang cocok.</p> : null}
          </ul>
        </Dialog>
      ) : null}
    </>
  )
}
