// Shared menu validator. One set of rules for:
//   - scripts/validate-menu.mjs (npm run validate / npm run build), messages in English,
//   - the admin page (5c), messages in Indonesian,
//   - the tablet runtime, which rejects a downloaded menu with any error and keeps the last good copy.
// Plain TypeScript with erasable syntax only, so Node runs it directly (type stripping).
// Must never throw, whatever `data` is (it can come from the network).
import type { Menu } from './types.ts'

export type Lang = 'en' | 'id'
export type Text = { en: string; id: string }
export type Issue = {
  level: 'error' | 'warning'
  /** Where in the menu, e.g. products[3] "es-kopi-susu" / Produk "Es Kopi Susu". */
  where: Text
  msg: Text
  /** Set when the issue belongs to one product (lets the admin page link to it). */
  productId?: string
}
export type ValidateOptions = {
  /**
   * Checks that an image path exists (the CLI checks public/). The runtime passes nothing:
   * it verifies images by downloading them before a version counts as ready.
   */
  imageExists?: (path: string) => boolean
}
export type ValidationResult = {
  ok: boolean
  errors: Issue[]
  warnings: Issue[]
  productCount: number
  categoryCount: number
}

const t = (en: string, id: string): Text => ({ en, id })
export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
const HEX = /^#[0-9a-fA-F]{6}$/
const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v)
const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isRupiah = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0
const q = (v: unknown) => `"${String(v)}"`

/**
 * Image paths are always RELATIVE (e.g. "images/es-kopi-susu-hero.webp"): to public/ for the
 * bundled menu, to the photo bucket for a published one. Full URLs are built at runtime from
 * the configured project, so the data moves between Supabase projects unchanged.
 */
const isUrl = (path: string) => /^[a-z][a-z0-9+.-]*:|^\/\//i.test(path)
const isSafeImagePath = (path: string) =>
  /^[A-Za-z0-9_][A-Za-z0-9_\-./]*$/.test(path) && path.indexOf('..') === -1 && path.indexOf('//') === -1

export function validateMenu(data: unknown, opts: ValidateOptions = {}): ValidationResult {
  const errors: Issue[] = []
  const warnings: Issue[] = []
  const add = (list: Issue[], level: Issue['level']) => (where: Text, msg: Text, productId?: string) =>
    list.push(productId ? { level, where, msg, productId } : { level, where, msg })
  const err = add(errors, 'error')
  const warn = add(warnings, 'warning')
  const result = (productCount = 0, categoryCount = 0): ValidationResult => ({
    ok: errors.length === 0,
    errors,
    warnings,
    productCount,
    categoryCount,
  })

  if (!isObj(data)) {
    err(t('menu', 'Menu'), t('not a menu object', 'data menu tidak dikenali'))
    return result()
  }
  const menu = data

  // ---- branches (optional list, used to catch typos in hiddenInBranches)
  const branchSlugs = new Set<string>()
  if (menu.branches !== undefined) {
    if (!Array.isArray(menu.branches)) err(t('branches', 'Cabang'), t('must be a list', 'harus berupa daftar'))
    else
      menu.branches.forEach((b: unknown, i: number) => {
        const where = t(`branches[${i}]`, `Cabang ke-${i + 1}`)
        if (!isObj(b) || !isStr(b.slug) || !SLUG.test(b.slug))
          err(where, t('needs a "slug" like "cabang-dua"', 'perlu kode cabang seperti "cabang-dua"'))
        else branchSlugs.add(b.slug)
      })
  }

  // ---- categories
  const catIds = new Set<string>()
  const catList: unknown[] = Array.isArray(menu.categories) ? menu.categories : []
  if (!catList.length) err(t('categories', 'Kategori'), t('missing or empty', 'belum ada kategori'))
  catList.forEach((c, i) => {
    const where = t(`categories[${i}]`, `Kategori ke-${i + 1}`)
    if (!isObj(c)) return err(where, t('not an object', 'data kategori tidak dikenali'))
    if (!isStr(c.id)) err(where, t('missing "id"', 'belum ada kode (id)'))
    else if (!SLUG.test(c.id)) err(where, t('id must be lowercase letters/numbers with dashes', 'kode hanya boleh huruf kecil, angka, dan tanda hubung'))
    else if (catIds.has(c.id)) err(where, t(`duplicate category id ${q(c.id)}`, `kode kategori ${q(c.id)} dipakai dua kali`))
    else catIds.add(c.id)
    if (!isStr(c.label)) err(where, t('missing "label"', 'belum ada nama kategori'))
  })

  // ---- products
  const rawProducts: unknown[] = Array.isArray(menu.products) ? menu.products : []
  if (!rawProducts.length) err(t('products', 'Produk'), t('missing or empty', 'belum ada produk'))
  const pWhere = (p: any, i: number) =>
    t(
      `products[${i}]${p && isStr(p.id) ? ` ${q(p.id)}` : ''}`,
      p && isStr(p.name) ? `Produk ${q(p.name)}` : `Produk ke-${i + 1}`,
    )
  const ids = new Map<string, number>()
  rawProducts.forEach((p, i) => {
    if (!isObj(p)) return err(pWhere(p, i), t('not an object', 'data produk tidak dikenali'))
    const where = pWhere(p, i)
    if (!isStr(p.id)) err(where, t('missing "id"', 'belum ada kode (id)'))
    else if (!SLUG.test(p.id))
      err(where, t('id must be lowercase letters/numbers with dashes, e.g. "es-kopi-susu"', 'kode hanya boleh huruf kecil, angka, dan tanda hubung, misalnya "es-kopi-susu"'), p.id)
    else if (ids.has(p.id))
      err(where, t(`duplicate product id (also products[${ids.get(p.id)}])`, `kode produk ${q(p.id)} dipakai dua kali`), p.id)
    else ids.set(p.id, i)
  })

  const names = new Map<string, string>()
  rawProducts.forEach((p, i) => {
    if (!isObj(p)) return
    const where = pWhere(p, i)
    const pid = isStr(p.id) ? p.id : undefined
    const e = (msg: Text) => err(where, msg, pid)
    const w = (msg: Text) => warn(where, msg, pid)

    const fieldNames: Record<string, string> = { name: 'nama', shortDescription: 'deskripsi singkat', longDescription: 'deskripsi lengkap' }
    for (const k of ['name', 'shortDescription', 'longDescription'])
      if (!isStr(p[k])) e(t(`missing "${k}"`, `belum ada ${fieldNames[k]}`))
    if (isStr(p.name)) {
      const key = p.name.trim().toLowerCase()
      const other = names.get(key)
      if (other !== undefined) w(t(`same name as ${q(other)}`, `namanya sama dengan produk lain (${q(other)})`))
      names.set(key, pid || key)
    }
    if (isStr(p.shortDescription) && p.shortDescription.length > 90)
      w(t(`shortDescription is ${p.shortDescription.length} characters; the hero shows 2 lines (~90 max)`, `deskripsi singkat ${p.shortDescription.length} huruf; layar hanya menampilkan 2 baris (sekitar 90 huruf)`))
    if (!catIds.has(p.categoryId))
      e(t(`categoryId ${q(p.categoryId)} is not one of: ${Array.from(catIds).join(', ')}`, 'kategorinya belum dipilih atau sudah dihapus'))

    // prices
    if (!isRupiah(p.price) || p.price === 0)
      e(t('"price" must be a whole number of rupiah, e.g. 18000', 'harga harus angka rupiah bulat, misalnya 18000'))
    else if (p.price < 1000)
      w(t(`price ${p.price} looks too small (rupiah, not thousands: 18000 = 18rb)`, `harga ${p.price} terlalu kecil (tulis dalam rupiah: 18000 = 18rb)`))
    if (p.promo !== undefined && p.promo !== null) {
      if (!isObj(p.promo) || !isRupiah(p.promo.price) || p.promo.price === 0)
        e(t('"promo" must look like { "price": 15000 }', 'harga promo harus angka rupiah bulat'))
      else if (isRupiah(p.price) && p.promo.price >= p.price)
        e(t(`promo price ${p.promo.price} is not lower than the price ${p.price}`, `harga promo ${p.promo.price} harus lebih murah dari harga normal ${p.price}`))
    }

    // images
    for (const k of ['image', 'thumb']) {
      const v = p[k]
      if (v === undefined || v === null || v === '') {
        if (k === 'image') e(t('missing "image"', 'belum ada foto'))
        continue
      }
      const label = k === 'image' ? 'foto' : 'foto kecil'
      if (isStr(v) && isUrl(v)) {
        e(t(`${k} must be a relative path like "images/x.webp", not a URL`, `alamat ${label} harus berupa nama file, bukan alamat web`))
        continue
      }
      if (!isStr(v) || !isSafeImagePath(v)) {
        e(t(`${k} is not a valid image path`, `alamat ${label} tidak valid`))
        continue
      }
      if (opts.imageExists && !opts.imageExists(v))
        e(t(`${k} file not found: public/${v.replace(/^\//, '')}`, `file ${label} tidak ditemukan`))
    }
    if (p.imageType !== undefined && p.imageType !== 'cutout' && p.imageType !== 'photo')
      e(t(`imageType must be "cutout" or "photo" (got ${q(p.imageType)})`, 'jenis foto harus "cutout" (latar transparan) atau "photo"'))
    if (p.tint !== undefined && !(isObj(p.tint) && HEX.test(p.tint.light) && HEX.test(p.tint.dark)))
      e(t('tint must look like { "light": "#F3DDB8", "dark": "#3B2F22" }', 'warna latar harus kode warna seperti #F3DDB8 (terang) dan #3B2F22 (gelap)'))
    if (p.tint === undefined) w(t('no "tint": the backdrop circle uses the default colour', 'belum ada warna latar: lingkaran memakai warna bawaan'))
    if (p.hot !== undefined && typeof p.hot !== 'boolean') e(t('"hot" must be true or false', 'tanda "panas" harus ya atau tidak'))

    // options
    if (p.optionGroups !== undefined && !Array.isArray(p.optionGroups))
      e(t('"optionGroups" must be a list ([] if none)', 'pilihan harus berupa daftar'))
    const groupIds = new Set<string>()
    const groups: unknown[] = Array.isArray(p.optionGroups) ? p.optionGroups : []
    groups.forEach((g, gi) => {
      const gw = t(
        `${where.en} optionGroups[${gi}]${isObj(g) && isStr(g.id) ? ` ${q(g.id)}` : ''}`,
        `${where.id} › ${isObj(g) && isStr(g.label) ? `pilihan ${q(g.label)}` : `pilihan ke-${gi + 1}`}`,
      )
      const ge = (msg: Text) => err(gw, msg, pid)
      if (!isObj(g)) return ge(t('not an object', 'data pilihan tidak dikenali'))
      if (!isStr(g.id)) ge(t('missing "id"', 'belum ada kode (id)'))
      else if (groupIds.has(g.id)) ge(t('duplicate option group id in this product', 'kode grup pilihan dipakai dua kali di produk ini'))
      else groupIds.add(g.id)
      if (!isStr(g.label)) ge(t('missing "label"', 'belum ada nama grup pilihan'))
      if (g.type !== 'single' && g.type !== 'multi')
        ge(t(`type must be "single" or "multi" (got ${q(g.type)})`, 'jenis harus "pilih satu" atau "pilih beberapa"'))
      const choices: unknown[] = Array.isArray(g.choices) ? g.choices : []
      if (!choices.length) ge(t('no choices', 'belum ada isi pilihan'))
      const cids = new Set<string>()
      let defaults = 0
      choices.forEach((c, ci) => {
        const cw = t(
          `${gw.en} choices[${ci}]${isObj(c) && isStr(c.id) ? ` ${q(c.id)}` : ''}`,
          `${gw.id} › ${isObj(c) && isStr(c.label) ? q(c.label) : `isi ke-${ci + 1}`}`,
        )
        const ce = (msg: Text) => err(cw, msg, pid)
        if (!isObj(c)) return ce(t('not an object', 'data isi pilihan tidak dikenali'))
        if (!isStr(c.id)) ce(t('missing "id"', 'belum ada kode (id)'))
        else if (cids.has(c.id)) ce(t('duplicate choice id in this group', 'kode isi pilihan dipakai dua kali di grup ini'))
        else cids.add(c.id)
        if (!isStr(c.label)) ce(t('missing "label"', 'belum ada nama'))
        if (!isRupiah(c.priceDelta)) ce(t('"priceDelta" must be a whole number of rupiah (0 if free)', 'tambahan harga harus angka rupiah bulat (0 jika gratis)'))
        if (c.default !== undefined && typeof c.default !== 'boolean') ce(t('"default" must be true or false', 'tanda "bawaan" harus ya atau tidak'))
        if (c.default === true) defaults++
      })
      if (g.type === 'single' && defaults > 1)
        ge(t(`${defaults} choices marked "default"; single-select allows one`, `${defaults} isi ditandai bawaan; "pilih satu" hanya boleh satu`))
      if (g.type === 'single' && defaults === 0 && choices.length)
        warn(gw, t('no default choice: nothing is pre-selected', 'belum ada pilihan bawaan: tidak ada yang terpilih di awal'), pid)
    })

    // recommendations
    if (p.recommendationIds !== undefined && !Array.isArray(p.recommendationIds))
      e(t('"recommendationIds" must be a list', 'rekomendasi harus berupa daftar'))
    const recs: unknown[] = Array.isArray(p.recommendationIds) ? p.recommendationIds : []
    const seen = new Set<unknown>()
    for (const r of recs) {
      if (typeof r !== 'string' || !ids.has(r)) e(t(`recommendation ${q(r)} is not a product id`, `rekomendasi ${q(r)} tidak ada di menu`))
      if (r === p.id) e(t('recommends itself', 'merekomendasikan dirinya sendiri'))
      if (seen.has(r)) e(t(`recommendation ${q(r)} is listed twice`, `rekomendasi ${q(r)} tercantum dua kali`))
      seen.add(r)
    }
    if (recs.length < 2 || recs.length > 4)
      w(t(`${recs.length} recommendations (2–4 look best; more than 4 are not shown)`, `${recs.length} rekomendasi (paling bagus 2–4; lebih dari 4 tidak ditampilkan)`))

    // per-branch hiding
    if (p.hiddenInBranches !== undefined) {
      const hidden: unknown[] = Array.isArray(p.hiddenInBranches) ? p.hiddenInBranches : []
      if (!Array.isArray(p.hiddenInBranches) || hidden.some((b) => typeof b !== 'string' || !SLUG.test(b)))
        e(t('"hiddenInBranches" must be a list of branch slugs, e.g. ["cabang-dua"]', 'daftar cabang yang menyembunyikan produk ini tidak valid'))
      else if (branchSlugs.size) {
        for (const b of hidden)
          if (!branchSlugs.has(b as string)) w(t(`hidden in unknown branch ${q(b)}`, `disembunyikan di cabang yang tidak dikenal (${q(b)})`))
        if (hidden.length && Array.from(branchSlugs).every((b) => hidden.indexOf(b) !== -1))
          w(t('hidden in every branch', 'disembunyikan di semua cabang'))
      }
    }
  })

  catIds.forEach((c) => {
    if (!rawProducts.some((p) => isObj(p) && p.categoryId === c))
      warn(t(`category ${q(c)}`, `Kategori ${q(c)}`), t('has no products (guests will see an empty state)', 'belum ada produknya (tamu akan melihat halaman kosong)'))
  })
  if (rawProducts.length && !rawProducts.some((p) => isObj(p) && isObj(p.promo)))
    warn(t('DEALS', 'DEALS'), t('no product has a promo (DEALS shows "Belum ada promo saat ini")', 'belum ada produk promo (DEALS menampilkan "Belum ada promo saat ini")'))

  return result(rawProducts.length, catIds.size)
}

export const formatIssue = (i: Issue, lang: Lang) => `${i.where[lang]}: ${i.msg[lang]}`

/** Narrows `data` to Menu when valid (convenience for callers that already checked `ok`). */
export const asMenu = (data: unknown) => data as Menu
