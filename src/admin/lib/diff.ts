// "What changes for guests?" Compares a menu with the published one and lists the changes
// in plain Indonesian, one line per category/product, for the Terbitkan confirmation and
// the version history. Plain TypeScript with erasable syntax only (imported by Node tests).
import { formatPrice } from '../../data/format.ts'
import type { Menu, OptionGroup, Product } from '../../data/types.ts'
import { sameMenu } from './draft.ts'

export type Change = {
  kind: 'added' | 'removed' | 'changed' | 'order'
  /** Main text, e.g. `Es Kopi Susu` or `Urutan kategori`. */
  title: string
  /** Details, e.g. ["harga 18rb → 20rb", "foto diganti"]. */
  details: string[]
  productId?: string
}

const q = (s: string) => `“${s}”`
const rb = (n: number | undefined) => (typeof n === 'number' ? formatPrice(n) : '–')
const ids = <T extends { id: string }>(list: T[]) => list.map((x) => x.id).join('|')

/** True when guests would see no difference (branch list and key order are ignored). */
export function menusEqual(a: Menu | null | undefined, b: Menu | null | undefined): boolean {
  if (!a || !b) return a === b
  return sameMenu({ c: a.categories, p: a.products }, { c: b.categories, p: b.products })
}

function optionChanges(a: OptionGroup[], b: OptionGroup[]): string[] {
  const out: string[] = []
  const before = new Map(a.map((g) => [g.id, g]))
  const after = new Map(b.map((g) => [g.id, g]))
  for (const g of b) {
    const old = before.get(g.id)
    if (!old) {
      out.push(`pilihan baru ${q(g.label)}`)
      continue
    }
    if (sameMenu(old, g)) continue
    const parts: string[] = []
    if (old.label !== g.label) parts.push(`nama jadi ${q(g.label)}`)
    if (old.type !== g.type) parts.push(g.type === 'single' ? 'jadi pilih satu' : 'jadi pilih beberapa')
    const oc = new Map(old.choices.map((c) => [c.id, c]))
    const nc = new Map(g.choices.map((c) => [c.id, c]))
    for (const c of g.choices) {
      const o = oc.get(c.id)
      if (!o) parts.push(`tambah ${q(c.label)}${c.priceDelta ? ` +${rb(c.priceDelta)}` : ''}`)
      else {
        if (o.label !== c.label) parts.push(`${q(o.label)} jadi ${q(c.label)}`)
        if (o.priceDelta !== c.priceDelta) parts.push(`${q(c.label)} +${rb(o.priceDelta)} → +${rb(c.priceDelta)}`)
        if (!!o.default !== !!c.default) parts.push(c.default ? `${q(c.label)} jadi bawaan` : `${q(c.label)} bukan bawaan lagi`)
      }
    }
    for (const c of old.choices) if (!nc.has(c.id)) parts.push(`hapus ${q(c.label)}`)
    if (!parts.length) parts.push('urutan diubah')
    out.push(`pilihan ${q(old.label)}: ${parts.join(', ')}`)
  }
  for (const g of a) if (!after.has(g.id)) out.push(`pilihan ${q(g.label)} dihapus`)
  if (!out.length && ids(a) !== ids(b)) out.push('urutan pilihan diubah')
  return out
}

function productChanges(a: Product, b: Product, catLabel: (id: string) => string, prodName: (id: string) => string, branchLabel: (s: string) => string): string[] {
  const d: string[] = []
  if (a.name !== b.name) d.push(`nama ${q(a.name)} → ${q(b.name)}`)
  if (a.categoryId !== b.categoryId) d.push(`pindah ke ${catLabel(b.categoryId)}`)
  if (a.price !== b.price) d.push(`harga ${rb(a.price)} → ${rb(b.price)}`)
  const ap = a.promo ? a.promo.price : undefined
  const bp = b.promo ? b.promo.price : undefined
  if (ap === undefined && bp !== undefined) d.push(`promo ${rb(bp)}`)
  else if (ap !== undefined && bp === undefined) d.push('promo dihentikan')
  else if (ap !== bp) d.push(`harga promo ${rb(ap)} → ${rb(bp)}`)
  if (a.image !== b.image || (a.thumb || '') !== (b.thumb || '')) d.push('foto diganti')
  if ((a.imageType || 'photo') !== (b.imageType || 'photo')) d.push(b.imageType === 'cutout' ? 'jenis foto: latar transparan' : 'jenis foto: foto biasa')
  if (a.shortDescription !== b.shortDescription) d.push('deskripsi singkat diubah')
  if (a.longDescription !== b.longDescription) d.push('deskripsi lengkap diubah')
  if (!!a.hot !== !!b.hot) d.push(b.hot ? 'ditandai sajian panas' : 'tanda sajian panas dihapus')
  if (!sameMenu(a.tint || null, b.tint || null)) d.push('warna latar diubah')
  d.push(...optionChanges(a.optionGroups || [], b.optionGroups || []))
  const ar = a.recommendationIds || []
  const br = b.recommendationIds || []
  if (ar.join('|') !== br.join('|')) {
    const added = br.filter((r) => ar.indexOf(r) === -1).map(prodName)
    const removed = ar.filter((r) => br.indexOf(r) === -1).map(prodName)
    const parts: string[] = []
    if (added.length) parts.push(`tambah ${added.join(', ')}`)
    if (removed.length) parts.push(`hapus ${removed.join(', ')}`)
    d.push(`rekomendasi: ${parts.length ? parts.join('; ') : 'urutan diubah'}`)
  }
  const ah = a.hiddenInBranches || []
  const bh = b.hiddenInBranches || []
  const nowHidden = bh.filter((s) => ah.indexOf(s) === -1)
  const nowShown = ah.filter((s) => bh.indexOf(s) === -1)
  if (nowHidden.length) d.push(`disembunyikan di ${nowHidden.map(branchLabel).join(', ')}`)
  if (nowShown.length) d.push(`tampil lagi di ${nowShown.map(branchLabel).join(', ')}`)
  return d
}

/**
 * Changes from `before` (the published menu; null = nothing published yet) to `after`.
 * `branches` gives readable branch names; unknown slugs are shown as they are.
 */
export function diffMenus(before: Menu | null, after: Menu, branches: { slug: string; label: string }[] = []): Change[] {
  const out: Change[] = []
  const prev: Menu = before || { categories: [], products: [] }
  const branchLabel = (s: string) => {
    const b = branches.find((x) => x.slug === s)
    return b ? b.label : s
  }
  const catLabel = (id: string) => {
    const c = after.categories.find((x) => x.id === id) || prev.categories.find((x) => x.id === id)
    return c ? c.label : id
  }
  const prodName = (id: string) => {
    const p = after.products.find((x) => x.id === id) || prev.products.find((x) => x.id === id)
    return p ? p.name : id
  }

  // ---- categories
  const oldCats = new Map(prev.categories.map((c) => [c.id, c]))
  const newCats = new Map(after.categories.map((c) => [c.id, c]))
  for (const c of after.categories) {
    const o = oldCats.get(c.id)
    if (!o) out.push({ kind: 'added', title: `Kategori ${q(c.label)}`, details: ['kategori baru'] })
    else if (o.label !== c.label) out.push({ kind: 'changed', title: `Kategori ${q(o.label)}`, details: [`nama jadi ${q(c.label)}`] })
  }
  for (const c of prev.categories) if (!newCats.has(c.id)) out.push({ kind: 'removed', title: `Kategori ${q(c.label)}`, details: ['dihapus'] })
  const keptOld = prev.categories.filter((c) => newCats.has(c.id)).map((c) => c.id).join('|')
  const keptNew = after.categories.filter((c) => oldCats.has(c.id)).map((c) => c.id).join('|')
  if (keptOld !== keptNew) out.push({ kind: 'order', title: 'Urutan kategori', details: ['diubah'] })

  // ---- products
  const oldProds = new Map(prev.products.map((p) => [p.id, p]))
  const newProds = new Map(after.products.map((p) => [p.id, p]))
  for (const p of after.products) {
    const o = oldProds.get(p.id)
    if (!o) {
      out.push({ kind: 'added', title: p.name || p.id, details: [`produk baru di ${catLabel(p.categoryId)}, ${rb(p.promo ? p.promo.price : p.price)}`], productId: p.id })
      continue
    }
    const details = productChanges(o, p, catLabel, prodName, branchLabel)
    if (details.length) out.push({ kind: 'changed', title: p.name || p.id, details, productId: p.id })
  }
  for (const p of prev.products) if (!newProds.has(p.id)) out.push({ kind: 'removed', title: p.name || p.id, details: ['produk dihapus'] })

  // ---- product order inside each category (only products that stayed in that category)
  for (const c of after.categories) {
    const keep = (list: Product[]) =>
      list.filter((p) => p.categoryId === c.id && oldProds.has(p.id) && newProds.has(p.id) && (oldProds.get(p.id) as Product).categoryId === c.id).map((p) => p.id).join('|')
    if (keep(prev.products) !== keep(after.products)) out.push({ kind: 'order', title: `Urutan produk di ${catLabel(c.id)}`, details: ['diubah'] })
  }
  return out
}
