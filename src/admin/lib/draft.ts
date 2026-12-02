// Pure helpers that edit a menu draft immutably. Every function returns a NEW Menu (React
// state), never mutates its input, and keeps the data in the exact shape the tablet expects
// (optional fields are removed rather than left empty).
// Plain TypeScript with erasable syntax only (imported by the Node tests).
import type { Category, Choice, Menu, OptionGroup, Product } from '../../data/types.ts'

/** "Es Kopi Susu!" -> "es-kopi-susu" (same rule as the validator's SLUG). */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '')
}

/** `base`, or `base-2`, `base-3`... whichever is not taken yet. */
export function uniqueId(base: string, taken: Iterable<string>, fallback = 'item'): string {
  const set = new Set(taken)
  const root = slugify(base) || fallback
  if (!set.has(root)) return root
  for (let i = 2; ; i++) if (!set.has(`${root}-${i}`)) return `${root}-${i}`
}

const move = <T>(list: T[], from: number, to: number): T[] => {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list
  const out = list.slice()
  const [item] = out.splice(from, 1)
  out.splice(to, 0, item)
  return out
}

// ------------------------------------------------------------------ categories

export function addCategory(menu: Menu, label: string): { menu: Menu; id: string } {
  const id = uniqueId(label, menu.categories.map((c) => c.id), 'kategori')
  return { menu: { ...menu, categories: menu.categories.concat({ id, label: label.trim() }) }, id }
}

export const updateCategory = (menu: Menu, id: string, patch: Partial<Omit<Category, 'id'>>): Menu => ({
  ...menu,
  categories: menu.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)),
})

/** Moves a category one place up (-1) or down (+1). */
export function moveCategory(menu: Menu, id: string, dir: -1 | 1): Menu {
  const i = menu.categories.findIndex((c) => c.id === id)
  return { ...menu, categories: move(menu.categories, i, i + dir) }
}

/** Only empty categories can be removed (the UI says so for the others). */
export function removeCategory(menu: Menu, id: string): Menu {
  if (menu.products.some((p) => p.categoryId === id)) return menu
  return { ...menu, categories: menu.categories.filter((c) => c.id !== id) }
}

// ------------------------------------------------------------------ products

export function newProduct(menu: Menu, name: string, categoryId: string): Product {
  return {
    id: uniqueId(name, menu.products.map((p) => p.id), 'produk'),
    name: name.trim(),
    categoryId,
    shortDescription: '',
    longDescription: '',
    image: '',
    price: 0,
    optionGroups: [],
    recommendationIds: [],
  }
}

/** Adds a product at the end of its category (the menu shows products in array order). */
export function addProduct(menu: Menu, product: Product): Menu {
  let at = -1
  menu.products.forEach((p, i) => {
    if (p.categoryId === product.categoryId) at = i
  })
  const products = menu.products.slice()
  products.splice(at === -1 ? products.length : at + 1, 0, product)
  return { ...menu, products }
}

/** Removes empty optional fields so the stored data stays tidy. */
function tidy(p: Product): Product {
  const out: Product = { ...p }
  if (!out.promo) delete out.promo
  if (!out.thumb) delete out.thumb
  if (!out.hot) delete out.hot
  if (!out.hiddenInBranches || !out.hiddenInBranches.length) delete out.hiddenInBranches
  return out
}

export function updateProduct(menu: Menu, id: string, patch: Partial<Product>): Menu {
  let product: Product | undefined
  const products = menu.products.map((p) => (p.id === id ? (product = tidy({ ...p, ...patch })) : p))
  if (!product) return menu
  // Moved to another category: place it at the end of that category.
  const old = menu.products.find((p) => p.id === id)
  if (old && patch.categoryId && patch.categoryId !== old.categoryId)
    return addProduct({ ...menu, products: products.filter((p) => p.id !== id) }, product)
  return { ...menu, products }
}

/** Removes a product and every recommendation pointing at it. */
export function removeProduct(menu: Menu, id: string): Menu {
  return {
    ...menu,
    products: menu.products
      .filter((p) => p.id !== id)
      .map((p) => (p.recommendationIds.indexOf(id) === -1 ? p : { ...p, recommendationIds: p.recommendationIds.filter((r) => r !== id) })),
  }
}

/** Moves a product one place up/down WITHIN its category (other categories keep their order). */
export function moveProduct(menu: Menu, id: string, dir: -1 | 1): Menu {
  const p = menu.products.find((x) => x.id === id)
  if (!p) return menu
  const sameCat = menu.products.map((x, i) => (x.categoryId === p.categoryId ? i : -1)).filter((i) => i !== -1)
  const pos = sameCat.indexOf(menu.products.indexOf(p))
  const other = sameCat[pos + dir]
  if (other === undefined) return menu
  const products = menu.products.slice()
  products[sameCat[pos]] = products[other]
  products[other] = p
  return { ...menu, products }
}

// ------------------------------------------------------------------ options

export function newGroup(p: Product, label = 'Pilihan baru'): OptionGroup {
  return {
    id: uniqueId('grup', p.optionGroups.map((g) => g.id)),
    label,
    type: 'single',
    choices: [],
  }
}

export function newChoice(g: OptionGroup, label = ''): Choice {
  return { id: uniqueId('isi', g.choices.map((c) => c.id)), label, priceDelta: 0 }
}

/** Single-select groups keep at most one default; turning one on turns the others off. */
export function setDefaultChoice(g: OptionGroup, choiceId: string, on: boolean): OptionGroup {
  return {
    ...g,
    choices: g.choices.map((c) => {
      const isIt = c.id === choiceId
      const next = isIt ? on : g.type === 'single' && on ? false : !!c.default
      const out: Choice = { ...c }
      if (next) out.default = true
      else delete out.default
      return out
    }),
  }
}

/** Switching a group to "single" keeps only its first default. */
export function setGroupType(g: OptionGroup, type: OptionGroup['type']): OptionGroup {
  if (type === 'multi') return { ...g, type }
  let seen = false
  return {
    ...g,
    type,
    choices: g.choices.map((c) => {
      if (!c.default) return c
      if (!seen) {
        seen = true
        return c
      }
      const { default: _d, ...rest } = c
      return rest
    }),
  }
}

export const moveItem = move

// ------------------------------------------------------------------ publish

/** The menu as published: the draft plus the current branch list (lets the validator catch typos). */
export function forPublish(draft: Menu, branches: { slug: string; label: string }[]): Menu {
  const out: Menu = { categories: draft.categories, products: draft.products.map(tidy) }
  if (branches.length) out.branches = branches.map((b) => ({ slug: b.slug, label: b.label }))
  return out
}

/** Stable JSON for "is it the same menu?" checks (key order does not matter). */
export function sameMenu(a: unknown, b: unknown): boolean {
  return canonical(a) === canonical(b)
}
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
  if (v && typeof v === 'object')
    return `{${Object.keys(v as object)
      .filter((k) => (v as any)[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((v as any)[k])}`)
      .join(',')}}`
  return JSON.stringify(v)
}
