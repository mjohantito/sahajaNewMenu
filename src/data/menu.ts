import raw from './menu.json'
import type { Menu, Product } from './types.ts'

export const menu = raw as Menu

// DEV ONLY (removed from production builds): `?promo=id1,id2` keeps a promo on exactly these
// products (others lose theirs; a listed product without a promo gets 15% off), and
// `?promo=` (empty) removes all promos. Lets tests and reviewers see DEALS with 0, 1 or 2
// products without editing menu.json.
if (import.meta.env.DEV) {
  const m = /[?&]promo=([^&]*)/.exec(window.location.search)
  if (m) {
    const keep = new Set(decodeURIComponent(m[1]).split(',').filter(Boolean))
    menu.products = menu.products.map((p) => {
      if (keep.has(p.id)) return p.promo ? p : { ...p, promo: { price: Math.round((p.price * 0.85) / 500) * 500 } }
      const { promo: _drop, ...rest } = p
      return rest
    })
  }
}

const byId = new Map<string, Product>(menu.products.map((p) => [p.id, p]))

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

const asset = (path: string) => import.meta.env.BASE_URL + path.replace(/^\//, '')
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
  const cats = new Set(menu.categories.map((c) => c.id))
  for (const p of menu.products) {
    if (!cats.has(p.categoryId)) console.warn(`[menu] ${p.id}: unknown categoryId "${p.categoryId}"`)
    for (const r of p.recommendationIds)
      if (!byId.has(r)) console.warn(`[menu] ${p.id}: unknown recommendation "${r}"`)
    for (const g of p.optionGroups)
      if (g.type === 'single' && g.choices.filter((c) => c.default).length > 1)
        console.warn(`[menu] ${p.id}/${g.id}: more than one default`)
  }
}
