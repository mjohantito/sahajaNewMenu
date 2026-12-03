// PWA icons -> public/icons/ (192, 512, maskable 512, apple-touch 180).
// Uses docs/reference/logo.png when it exists (centred on the brand cream with padding);
// otherwise draws a simple brand icon: a cream coffee cup on the primary green.
// Re-run after adding or changing the logo:  node scripts/gen-icons.mjs
import { existsSync, mkdirSync } from 'node:fs'
import sharp from 'sharp'

const OUT = 'public/icons'
const LOGO = 'docs/reference/logo.png'
const GREEN = '#2E7155' // --primary (tokens.css)
const CREAM = '#FFFADD' // --bg
mkdirSync(OUT, { recursive: true })

// Cup drawn in a 512 box; `s` scales it around the centre (maskable icons keep a safe zone).
const cup = (s) => `
  <g transform="translate(256 256) scale(${s}) translate(-256 -256)" fill="none" stroke="${CREAM}" stroke-linecap="round" stroke-linejoin="round">
    <path d="M196 96c-14 22 14 34 0 56M256 84c-14 24 14 38 0 64M316 96c-14 22 14 34 0 56" stroke-width="18" opacity="0.85"/>
    <path d="M128 196h232v62c0 72-52 124-116 124s-116-52-116-124z" fill="${CREAM}" stroke-width="0"/>
    <path d="M360 222h18c34 0 54 22 54 50s-22 52-58 52h-24" stroke-width="26"/>
    <path d="M100 414h312" stroke-width="26"/>
  </g>`
const svg = (size, { rounded, scale }) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="${GREEN}"/>${cup(scale)}</svg>`

async function fromLogo(size, padding, round) {
  const inner = Math.round(size * (1 - 2 * padding))
  const logo = await sharp(LOGO).resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer()
  const bg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${round ? size * 0.22 : 0}" fill="${CREAM}"/></svg>`)
  return sharp(bg).composite([{ input: logo, gravity: 'centre' }]).png().toBuffer()
}

const icons = [
  { file: 'icon-192.png', size: 192, rounded: true, scale: 0.86, pad: 0.1 },
  { file: 'icon-512.png', size: 512, rounded: true, scale: 0.86, pad: 0.1 },
  // maskable: full-bleed background, artwork inside the 80% safe circle
  { file: 'maskable-512.png', size: 512, rounded: false, scale: 0.62, pad: 0.22 },
  { file: 'apple-touch-icon-180.png', size: 180, rounded: false, scale: 0.8, pad: 0.12 },
]
const useLogo = existsSync(LOGO)
for (const i of icons) {
  const buf = useLogo
    ? await fromLogo(i.size, i.pad, i.rounded)
    : await sharp(Buffer.from(svg(i.size, i))).resize(i.size, i.size).png().toBuffer()
  await sharp(buf).png({ compressionLevel: 9 }).toFile(`${OUT}/${i.file}`)
  console.log(`${OUT}/${i.file}`)
}
console.log(useLogo ? `from ${LOGO}` : `generated (no ${LOGO}; add one and re-run to use it)`)
