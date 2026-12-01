// npm run validate [-- path/to/menu.json]
// Checks src/data/menu.json before it reaches the tablet. Exits with 1 on any ERROR
// (npm run build runs this first); WARNINGs are printed but don't fail the build.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const file = process.argv[2] || 'src/data/menu.json'
const PUBLIC = 'public'
const errors = []
const warnings = []
const err = (where, msg) => errors.push(`${where}: ${msg}`)
const warn = (where, msg) => warnings.push(`${where}: ${msg}`)

let menu
try {
  menu = JSON.parse(readFileSync(file, 'utf8'))
} catch (e) {
  console.error(`ERROR ${file}: not valid JSON (${e.message}).\nTip: look for a missing comma or quote near that position.`)
  process.exit(1)
}

const isStr = (v) => typeof v === 'string' && v.trim().length > 0
const isRupiah = (v) => Number.isInteger(v) && v >= 0
const HEX = /^#[0-9a-fA-F]{6}$/

// ---- categories
const catIds = new Set()
if (!Array.isArray(menu.categories) || !menu.categories.length) err('categories', 'missing or empty')
for (const [i, c] of (menu.categories || []).entries()) {
  const where = `categories[${i}]`
  if (!isStr(c.id)) err(where, 'missing "id"')
  else if (catIds.has(c.id)) err(where, `duplicate category id "${c.id}"`)
  else catIds.add(c.id)
  if (!isStr(c.label)) err(where, 'missing "label"')
}

// ---- products
const products = Array.isArray(menu.products) ? menu.products : []
if (!products.length) err('products', 'missing or empty')
const ids = new Map()
for (const [i, p] of products.entries()) {
  const where = `products[${i}]${p && p.id ? ` "${p.id}"` : ''}`
  if (!isStr(p.id)) err(where, 'missing "id"')
  else if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.id)) err(where, 'id must be lowercase letters/numbers with dashes, e.g. "es-kopi-susu"')
  else if (ids.has(p.id)) err(where, `duplicate product id (also products[${ids.get(p.id)}])`)
  else ids.set(p.id, i)
}
const names = new Map()
for (const [i, p] of products.entries()) {
  const where = `products[${i}]${p && p.id ? ` "${p.id}"` : ''}`
  for (const k of ['name', 'shortDescription', 'longDescription']) if (!isStr(p[k])) err(where, `missing "${k}"`)
  if (isStr(p.name)) {
    const key = p.name.trim().toLowerCase()
    if (names.has(key)) warn(where, `same name as "${names.get(key)}"`)
    names.set(key, p.id)
  }
  if (isStr(p.shortDescription) && p.shortDescription.length > 90)
    warn(where, `shortDescription is ${p.shortDescription.length} characters; the hero shows 2 lines (~90 max)`)
  if (!catIds.has(p.categoryId)) err(where, `categoryId "${p.categoryId}" is not one of: ${[...catIds].join(', ')}`)
  if (!isRupiah(p.price) || p.price === 0) err(where, '"price" must be a whole number of rupiah, e.g. 18000')
  else if (p.price < 1000) warn(where, `price ${p.price} looks too small (rupiah, not thousands: 18000 = 18rb)`)
  if (p.promo !== undefined) {
    if (!p.promo || !isRupiah(p.promo.price)) err(where, '"promo" must look like { "price": 15000 }')
    else if (p.promo.price >= p.price) err(where, `promo price ${p.promo.price} is not lower than the price ${p.price}`)
  }
  // images
  for (const k of ['image', 'thumb']) {
    if (k === 'image' && !isStr(p.image)) {
      err(where, 'missing "image"')
      continue
    }
    if (p[k] === undefined) continue
    const path = join(PUBLIC, String(p[k]).replace(/^\//, ''))
    if (!existsSync(path)) err(where, `${k} file not found: ${path}`)
  }
  if (p.imageType !== undefined && p.imageType !== 'cutout' && p.imageType !== 'photo')
    err(where, `imageType must be "cutout" or "photo" (got "${p.imageType}")`)
  if (p.tint !== undefined && !(p.tint && HEX.test(p.tint.light) && HEX.test(p.tint.dark)))
    err(where, 'tint must look like { "light": "#F3DDB8", "dark": "#3B2F22" }')
  if (p.tint === undefined) warn(where, 'no "tint": the backdrop circle uses the default colour')
  if (p.hot !== undefined && typeof p.hot !== 'boolean') err(where, '"hot" must be true or false')
  // options
  const groupIds = new Set()
  for (const [gi, g] of (Array.isArray(p.optionGroups) ? p.optionGroups : []).entries()) {
    const gw = `${where} optionGroups[${gi}]${g && g.id ? ` "${g.id}"` : ''}`
    if (!isStr(g.id)) err(gw, 'missing "id"')
    else if (groupIds.has(g.id)) err(gw, 'duplicate option group id in this product')
    else groupIds.add(g.id)
    if (!isStr(g.label)) err(gw, 'missing "label"')
    if (g.type !== 'single' && g.type !== 'multi') err(gw, `type must be "single" or "multi" (got "${g.type}")`)
    const choices = Array.isArray(g.choices) ? g.choices : []
    if (!choices.length) err(gw, 'no choices')
    const cids = new Set()
    for (const [ci, c] of choices.entries()) {
      const cw = `${gw} choices[${ci}]${c && c.id ? ` "${c.id}"` : ''}`
      if (!isStr(c.id)) err(cw, 'missing "id"')
      else if (cids.has(c.id)) err(cw, 'duplicate choice id in this group')
      else cids.add(c.id)
      if (!isStr(c.label)) err(cw, 'missing "label"')
      if (!isRupiah(c.priceDelta)) err(cw, '"priceDelta" must be a whole number of rupiah (0 if free)')
    }
    const defaults = choices.filter((c) => c.default).length
    if (g.type === 'single' && defaults > 1) err(gw, `${defaults} choices marked "default"; single-select allows one`)
    if (g.type === 'single' && defaults === 0) warn(gw, 'no default choice: nothing is pre-selected')
  }
  if (p.optionGroups !== undefined && !Array.isArray(p.optionGroups)) err(where, '"optionGroups" must be a list ([] if none)')
  // recommendations
  const recs = Array.isArray(p.recommendationIds) ? p.recommendationIds : []
  if (p.recommendationIds !== undefined && !Array.isArray(p.recommendationIds)) err(where, '"recommendationIds" must be a list')
  const seen = new Set()
  for (const r of recs) {
    if (!ids.has(r)) err(where, `recommendation "${r}" is not a product id`)
    if (r === p.id) err(where, 'recommends itself')
    if (seen.has(r)) err(where, `recommendation "${r}" is listed twice`)
    seen.add(r)
  }
  if (recs.length < 2 || recs.length > 4) warn(where, `${recs.length} recommendations (2–4 look best; more than 4 are not shown)`)
}
for (const c of catIds) if (!products.some((p) => p.categoryId === c)) warn(`category "${c}"`, 'has no products (guests will see an empty state)')
if (!products.some((p) => p.promo)) warn('DEALS', 'no product has a promo (DEALS shows "Belum ada promo saat ini")')

// ---- report
console.log(`Validating ${file}: ${products.length} products, ${catIds.size} categories`)
for (const e of errors) console.log(`  ERROR    ${e}`)
for (const w of warnings) console.log(`  warning  ${w}`)
if (errors.length) {
  console.log(`\n${errors.length} error(s), ${warnings.length} warning(s). Fix the errors before building.`)
  process.exit(1)
}
console.log(`\nOK: no errors, ${warnings.length} warning(s).`)
