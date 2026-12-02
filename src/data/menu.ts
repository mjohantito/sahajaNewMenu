import raw from './menu.json'
import { currentBranch } from '../sync/branch.ts'
import type { Menu, Product } from './types.ts'
import { formatIssue, validateMenu } from './validate.ts'

/** The menu shipped inside the app (offline default until a synced copy exists). */
export const bundledMenu = raw as Menu

/**
 * The menu on screen. A live binding: `setActiveMenu` swaps it (at startup, or at the idle
 * reset when a newly synced version is ready) and the app remounts, so nothing reads a mix.
 */
export let menu: Menu = bundledMenu
let byId = new Map<string, Product>()
/** Absolute image URL -> blob: URL of the locally stored copy (synced menus). */
let localImages: Record<string, string> = {}
/** Where the active menu's relative image paths live (the app itself for the bundled menu). */
let imageBase = ''

/** Fill optional lists so the UI never meets `undefined` (synced data may omit them). */
function normalizeProduct(p: Product): Product {
  return Array.isArray(p.optionGroups) && Array.isArray(p.recommendationIds)
    ? p
    : { ...p, optionGroups: p.optionGroups || [], recommendationIds: p.recommendationIds || [] }
}

/**
 * Removes products hidden in this branch (and recommendations pointing at them). A category
 * that only had hidden products disappears too; categories empty in the data itself stay
 * (they show the usual empty state).
 */
export function forBranch(data: Menu, branch: string | null): Menu {
  const products = data.products.map(normalizeProduct)
  const hidden = new Set<string>()
  if (branch)
    for (const p of products) if (p.hiddenInBranches && p.hiddenInBranches.indexOf(branch) !== -1) hidden.add(p.id)
  if (!hidden.size) return { ...data, products }
  const visible = products
    .filter((p) => !hidden.has(p.id))
    .map((p) =>
      p.recommendationIds.some((r) => hidden.has(r))
        ? { ...p, recommendationIds: p.recommendationIds.filter((r) => !hidden.has(r)) }
        : p,
    )
  const had = new Set(products.map((p) => p.categoryId))
  const has = new Set(visible.map((p) => p.categoryId))
  let categories = data.categories.filter((c) => !had.has(c.id) || has.has(c.id))
  if (!categories.length) categories = data.categories // the UI needs at least one pill
  return { ...data, categories, products: visible }
}

// DEV ONLY (removed from production builds): `?promo=id1,id2` keeps a promo on exactly these
// products (others lose theirs; a listed product without a promo gets 15% off), and
// `?promo=` (empty) removes all promos. Lets tests and reviewers see DEALS with 0, 1 or 2
// products without editing menu.json.
function devPromoOverride(m: Menu): Menu {
  const match = /[?&]promo=([^&]*)/.exec(window.location.search)
  if (!match) return m
  const keep = new Set(decodeURIComponent(match[1]).split(',').filter(Boolean))
  return {
    ...m,
    products: m.products.map((p) => {
      if (keep.has(p.id)) return p.promo ? p : { ...p, promo: { price: Math.round((p.price * 0.85) / 500) * 500 } }
      const { promo: _drop, ...rest } = p
      return rest
    }),
  }
}

/**
 * Puts a (validated) menu on screen for this tablet's branch. `base` is the URL prefix of
 * its images (the photo bucket for a published menu); default = the app's own public/.
 */
export function setActiveMenu(data: Menu, images: Record<string, string> = {}, base = '') {
  let m = forBranch(data, currentBranch())
  if (import.meta.env.DEV) m = devPromoOverride(m)
  menu = m
  byId = new Map(m.products.map((p) => [p.id, p]))
  localImages = images
  imageBase = base
}

setActiveMenu(bundledMenu)

export const getProduct = (id: string | null | undefined) => (id ? byId.get(id) : undefined)

export const productsInCategory = (categoryId: string) =>
  menu.products.filter((p) => p.categoryId === categoryId)

export const promoProducts = () => menu.products.filter((p) => !!p.promo)

/** Rupiah saved by the promo (0 if none). */
export const promoSaving = (p: Product) => (p.promo ? p.price - p.promo.price : 0)

/** Price before options: promo price if the product is on promo. */
export const basePrice = (p: Product) => (p.promo ? p.promo.price : p.price)

/** 10000 -> "10rb", 12500 -> "12,5rb", 1250 -> "1,25rb". */
export function formatPrice(rupiah: number) {
  const rb = Math.round(rupiah) / 1000
  const text = rb % 1 === 0 ? String(rb) : rb.toFixed(2).replace(/0+$/, '').replace('.', ',')
  return `${text}rb`
}

/** "+3rb" for option chips; "" for free choices. */
export const formatDelta = (rupiah: number) => (rupiah > 0 ? `+${formatPrice(rupiah)}` : '')

/** The app's own public/ folder as an absolute URL prefix. */
export const appImageBase = () => new URL(import.meta.env.BASE_URL, window.location.href).href
/** Absolute URL of a relative image path, under `base` (default: the app's public/). */
export const absoluteImageUrl = (path: string, base = '') => (base || appImageBase()) + path.replace(/^\//, '')
/** The stored local copy when the menu came from a sync, else the normal URL. */
const asset = (path: string) => {
  const abs = absoluteImageUrl(path, imageBase)
  return localImages[abs] || abs
}
/** Hero image (large). */
export const imageUrl = (p: Product) => asset(p.image)
/** Card image: `thumb` if provided, else the main image. */
export const thumbUrl = (p: Product) => asset(p.thumb || p.image)

/** Lowercase and strip accents so "kopi", "Kopi" and "kopí" all match. */
export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()

export function searchProducts(query: string) {
  const q = normalize(query)
  if (!q) return []
  const words = q.split(/\s+/)
  return menu.products.filter((p) => {
    const name = normalize(p.name)
    return words.every((w) => name.indexOf(w) !== -1)
  })
}

// Catch data mistakes early during development (shown in the browser console).
if (import.meta.env.DEV) {
  const res = validateMenu(bundledMenu)
  for (const i of res.errors.concat(res.warnings)) console.warn(`[menu] ${i.level}: ${formatIssue(i, 'en')}`)
}
