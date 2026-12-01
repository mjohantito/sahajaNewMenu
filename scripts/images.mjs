// npm run images -- [--in photos] [--out public/images] [--update-menu]
//
// Turns original product photos into the WebP files the menu uses:
//   <id>.webp      hero image, about 1000x1000
//   <id>-600.webp  thumbnail, about 600x600 (rail, cards, recommendations)
// Name each original after the product id in src/data/menu.json, e.g. photos/es-kopi-susu.jpg.
//
// Cut-outs (PNG/WebP with real transparency) keep their transparency: transparent borders are
// trimmed, then the subject is centred on a square transparent canvas with a small margin
// (a tight crop makes the hero look as big as possible). Normal photos are centre-cropped to
// a square. Smaller sources are never upscaled (a warning is printed instead).
// --update-menu writes "image", "thumb" and "imageType" into menu.json for matching ids.
// Prints a size report; warns when a hero > 150 KB or a thumb > 60 KB.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import sharp from 'sharp'

const args = process.argv.slice(2)
const opt = (name, def) => {
  const i = args.indexOf(name)
  return i !== -1 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : def
}
const IN = opt('--in', 'photos')
const OUT = opt('--out', 'public/images')
const MENU = opt('--menu', 'src/data/menu.json')
const UPDATE = args.includes('--update-menu')

const HERO = 1000
const THUMB = 600
const MARGIN = 0.04 // cut-outs: 4% transparent margin around the trimmed subject
const LIMIT_HERO = 150 * 1024
const LIMIT_THUMB = 60 * 1024
const SUPPORTED = new Set(['.jpg', '.jpeg', '.png', '.webp', '.tif', '.tiff', '.avif'])

if (!existsSync(IN)) {
  console.error(`Folder "${IN}" not found. Put the original photos there (named by product id), or pass --in <folder>.`)
  process.exit(1)
}
mkdirSync(OUT, { recursive: true })

const kb = (n) => `${(n / 1024).toFixed(0)} KB`
const slug = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

const menu = JSON.parse(readFileSync(MENU, 'utf8'))
const ids = new Set(menu.products.map((p) => p.id))
const rows = []
const skipped = []

for (const file of readdirSync(IN).sort()) {
  const src = join(IN, file)
  if (!statSync(src).isFile() || file.startsWith('.')) continue
  const ext = extname(file).toLowerCase()
  if (ext === '.heic' || ext === '.heif') {
    skipped.push(`${file}: HEIC is not supported here. Export it as JPEG (or PNG for cut-outs) first.`)
    continue
  }
  if (!SUPPORTED.has(ext)) {
    skipped.push(`${file}: not an image this script reads (${[...SUPPORTED].join(', ')})`)
    continue
  }
  const id = slug(basename(file, extname(file)))
  const warn = []
  try {
    const input = sharp(src, { failOn: 'none' }).rotate() // respect camera orientation
    const meta = await input.metadata()
    let cutout = false
    if (meta.hasAlpha) {
      const { isOpaque } = await sharp(src).stats()
      cutout = !isOpaque
    }

    let base // square master, then resized per output
    let size
    if (cutout) {
      // trim transparent borders, then centre on a square transparent canvas with a margin
      const trimmed = await sharp(src).rotate().trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 }).png().toBuffer({ resolveWithObject: true })
      const w = trimmed.info.width
      const h = trimmed.info.height
      size = Math.round(Math.max(w, h) * (1 + 2 * MARGIN))
      base = sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
        .composite([{ input: trimmed.data, left: Math.round((size - w) / 2), top: Math.round((size - h) / 2) }])
        .png()
      base = await base.toBuffer()
    } else {
      size = Math.min(meta.width || 0, meta.height || 0)
      base = await input.resize(size, size, { fit: 'cover', position: 'attention' }).toBuffer()
    }
    if (size < HERO) warn.push(`source is only ${size}px square (hero wants ${HERO}px)`)

    const write = async (px, name, quality) => {
      const target = Math.min(px, size)
      const buf = await sharp(base)
        .resize(target, target, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .webp(cutout ? { quality, alphaQuality: 90, effort: 5 } : { quality, effort: 5 })
        .toBuffer()
      writeFileSync(join(OUT, name), buf)
      return buf.length
    }
    const heroBytes = await write(HERO, `${id}.webp`, 80)
    const thumbBytes = await write(THUMB, `${id}-600.webp`, 78)
    if (heroBytes > LIMIT_HERO) warn.push(`hero is ${kb(heroBytes)} (aim < ${kb(LIMIT_HERO)})`)
    if (thumbBytes > LIMIT_THUMB) warn.push(`thumb is ${kb(thumbBytes)} (aim < ${kb(LIMIT_THUMB)})`)
    if (!ids.has(id)) warn.push(`no product with id "${id}" in menu.json (rename the file to the product id)`)
    rows.push({ file, id, type: cutout ? 'cutout' : 'photo', original: statSync(src).size, heroBytes, thumbBytes, warn })
  } catch (e) {
    skipped.push(`${file}: ${e.message}`)
  }
}

// ---- report
const pad = (s, n) => String(s).padEnd(n)
console.log(`\nImages: ${IN} -> ${OUT}\n`)
console.log(pad('file', 28) + pad('type', 8) + pad('original', 11) + pad('hero 1000', 11) + 'thumb 600')
for (const r of rows) {
  console.log(pad(r.file, 28) + pad(r.type, 8) + pad(kb(r.original), 11) + pad(kb(r.heroBytes), 11) + kb(r.thumbBytes))
  for (const w of r.warn) console.log(`    ! ${w}`)
}
const total = rows.reduce((a, r) => a + r.heroBytes + r.thumbBytes, 0)
console.log(`\n${rows.length} converted, total ${kb(total)} of WebP` + (skipped.length ? `, ${skipped.length} skipped:` : ''))
for (const s of skipped) console.log(`    - ${s}`)

// ---- menu.json
if (UPDATE) {
  let changed = 0
  for (const r of rows) {
    const p = menu.products.find((x) => x.id === r.id)
    if (!p) continue
    p.image = `images/${r.id}.webp`
    p.thumb = `images/${r.id}-600.webp`
    p.imageType = r.type
    changed++
  }
  writeFileSync(MENU, JSON.stringify(menu, null, 2) + '\n')
  console.log(`\nmenu.json: updated image/thumb/imageType for ${changed} product(s). Run "npm run validate" next.`)
} else if (rows.some((r) => ids.has(r.id))) {
  console.log('\nTip: add --update-menu to point those products at the new files in menu.json.')
}
process.exitCode = skipped.length ? 1 : 0
