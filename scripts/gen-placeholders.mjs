// Generates placeholder product images (SVG, 600x600) into public/images.
// Most are CUT-OUTS (transparent background, like a WebP/PNG product cut-out); `photo: true`
// items are square "photos" with a background, to show both supported styles.
// Replace them with real images (see README). Run: node scripts/gen-placeholders.mjs
import { mkdirSync, writeFileSync } from 'node:fs'

const OUT = 'public/images'
mkdirSync(OUT, { recursive: true })

// kind: iced | hot | plate.  layers: liquid colors bottom -> top.  bg: gradient.
const items = [
  { id: 'es-kopi-susu', kind: 'iced', layers: ['#6b4226', '#c89b6d', '#efe0c4'], bg: ['#f6e3b8', '#d9a86c'] },
  { id: 'americano', kind: 'hot', layers: ['#3b2416'], bg: ['#f3dcb0', '#c9935a'] },
  { id: 'kopi-tubruk', kind: 'hot', layers: ['#2a1a10'], bg: ['#efd7a8', '#b97f45'] },
  { id: 'cappuccino', kind: 'hot', layers: ['#d8b48a'], foam: true, bg: ['#f5e2bd', '#cf9c63'] },
  { id: 'es-kopi-gula-aren', kind: 'iced', layers: ['#7a4a22', '#b07a45', '#f0e1c6'], bg: ['#f4dfb2', '#c98b4e'] },
  { id: 'kopi-v60', kind: 'iced', layers: ['#5a3018'], clear: true, photo: true, bg: ['#f2dcb2', '#bf8550'] },
  { id: 'matcha-latte', kind: 'iced', layers: ['#7d9a4f', '#a9bf77', '#eef0d8'], bg: ['#eee6b8', '#a9b06a'] },
  { id: 'teh-tarik', kind: 'hot', layers: ['#c08a55'], foam: true, bg: ['#f6e0b4', '#d29a5c'] },
  { id: 'coklat-dingin', kind: 'iced', layers: ['#4a2618', '#7a4630', '#c7a184'], bg: ['#f1d9b0', '#b6784a'] },
  { id: 'es-teh-lemon', kind: 'iced', layers: ['#b8641e', '#d98e3a'], lemon: true, bg: ['#f8e6b4', '#e0a650'] },
  { id: 'wedang-jahe', kind: 'hot', layers: ['#c98a2e'], bg: ['#f6e2b0', '#d69a48'] },
  { id: 'pisang-goreng', kind: 'plate', food: 'banana', bg: ['#f7e4b5', '#dba25a'] },
  { id: 'roti-bakar', kind: 'plate', food: 'toast', bg: ['#f5deb0', '#cf9350'] },
  { id: 'singkong-goreng', kind: 'plate', food: 'cassava', bg: ['#f4e2b6', '#cc9a55'] },
  { id: 'kentang-goreng', kind: 'plate', food: 'fries', bg: ['#f8e8ba', '#e0aa55'] },
]

const shadow = `<ellipse cx="300" cy="500" rx="170" ry="26" fill="#5a3a1a" opacity=".18"/>`

function iced({ layers, clear, lemon }) {
  // Tall glass from y=150 to y=490, slightly tapered.
  const top = 150, bottom = 490, h = bottom - top - 40
  const seg = h / layers.length
  const fills = layers
    .map((c, i) => `<rect x="190" y="${bottom - (i + 1) * seg}" width="220" height="${seg + 1}" fill="${c}"/>`)
    .join('')
  const ice = clear
    ? ''
    : `<g fill="#fff" opacity=".55"><rect x="215" y="${top + 50}" width="56" height="50" rx="10" transform="rotate(-12 243 ${top + 75})"/><rect x="300" y="${top + 40}" width="60" height="54" rx="10" transform="rotate(10 330 ${top + 67})"/><rect x="255" y="${top + 105}" width="52" height="48" rx="10" transform="rotate(4 281 ${top + 129})"/></g>`
  const lemonSlice = lemon
    ? `<circle cx="390" cy="${top + 30}" r="44" fill="#f5d34a" stroke="#e9b829" stroke-width="8"/><path d="M390 ${top - 6}v72M354 ${top + 30}h72M364 ${top + 4}l52 52M416 ${top + 4}l-52 52" stroke="#e9b829" stroke-width="4"/>`
    : ''
  return `
  <defs><clipPath id="g"><path d="M185 ${top} L415 ${top} L400 ${bottom - 12} Q398 ${bottom} 386 ${bottom} L214 ${bottom} Q202 ${bottom} 200 ${bottom - 12} Z"/></clipPath></defs>
  ${shadow}
  <rect x="318" y="70" width="18" height="200" rx="9" fill="#2e7155" transform="rotate(12 327 170)"/>
  <g clip-path="url(#g)">${fills}${ice}</g>
  <path d="M185 ${top} L415 ${top} L400 ${bottom - 12} Q398 ${bottom} 386 ${bottom} L214 ${bottom} Q202 ${bottom} 200 ${bottom - 12} Z" fill="#fff" fill-opacity=".18" stroke="#fff" stroke-opacity=".8" stroke-width="6"/>
  <path d="M205 ${top + 30} L218 ${bottom - 40}" stroke="#fff" stroke-opacity=".5" stroke-width="10" stroke-linecap="round"/>
  ${lemonSlice}`
}

function hot({ layers, foam }) {
  const c = layers[0]
  const foamArt = foam
    ? `<ellipse cx="290" cy="262" rx="104" ry="28" fill="#f4e6cf"/><path d="M290 244c-22 6-22 30 0 36 22-6 22-30 0-36z" fill="${c}" opacity=".7"/>`
    : ''
  return `
  ${shadow}
  <ellipse cx="300" cy="470" rx="190" ry="40" fill="#fffaf0"/>
  <ellipse cx="300" cy="462" rx="150" ry="26" fill="#f1e6cf"/>
  <path d="M170 260 h240 v110 q0 90 -120 90 q-120 0 -120 -90z" fill="#fffaf0"/>
  <path d="M410 290 q70 0 70 50 q0 50 -76 50" fill="none" stroke="#fffaf0" stroke-width="22"/>
  <ellipse cx="290" cy="262" rx="120" ry="34" fill="#efe3c9"/>
  <ellipse cx="290" cy="264" rx="108" ry="28" fill="${c}"/>
  ${foamArt}
`
}

function plate({ food }) {
  let f = ''
  if (food === 'banana')
    f = [[-70, 0, -18], [10, -18, 8], [80, 8, 24], [-20, 40, -4]]
      .map(([dx, dy, r]) => `<ellipse cx="${300 + dx}" cy="${370 + dy}" rx="78" ry="34" fill="#d99a3b" transform="rotate(${r} ${300 + dx} ${370 + dy})"/><ellipse cx="${300 + dx}" cy="${364 + dy}" rx="60" ry="20" fill="#eab65a" transform="rotate(${r} ${300 + dx} ${364 + dy})"/>`)
      .join('')
  if (food === 'toast')
    f = [[-60, -10, -8], [40, 10, 10]]
      .map(([dx, dy, r]) => `<g transform="rotate(${r} ${300 + dx} ${370 + dy})"><rect x="${220 + dx}" y="${320 + dy}" width="160" height="100" rx="18" fill="#c98a45"/><rect x="${232 + dx}" y="${332 + dy}" width="136" height="76" rx="12" fill="#e9b872"/><path d="M${245 + dx} ${360 + dy}h110" stroke="#5a3018" stroke-width="12" stroke-linecap="round"/></g>`)
      .join('')
  if (food === 'cassava')
    f = [[-80, 0, -30], [-20, -20, 15], [50, 0, -10], [90, 30, 30], [0, 40, 0]]
      .map(([dx, dy, r]) => `<rect x="${260 + dx}" y="${350 + dy}" width="110" height="36" rx="16" fill="#e7c470" transform="rotate(${r} ${315 + dx} ${368 + dy})"/>`)
      .join('')
  if (food === 'fries')
    f = Array.from({ length: 11 }, (_, i) => {
      const x = 225 + i * 14, h = 120 + ((i * 37) % 50)
      return `<rect x="${x}" y="${400 - h}" width="16" height="${h}" rx="5" fill="#f2c650" transform="rotate(${(i - 5) * 3} ${x} 400)"/>`
    }).join('') + `<path d="M210 300 h180 l-18 140 h-144z" fill="#b5824a"/><path d="M210 300 h180" stroke="#fffaf0" stroke-width="6"/>`
  return `
  ${shadow}
  <ellipse cx="300" cy="390" rx="200" ry="80" fill="#fffaf0"/>
  <ellipse cx="300" cy="384" rx="160" ry="58" fill="#f1e6cf"/>
  ${f}`
}

for (const it of items) {
  const body = it.kind === 'iced' ? iced(it) : it.kind === 'hot' ? hot(it) : plate(it)
  const bg = it.photo
    ? `<defs><radialGradient id="bg" cx="40%" cy="30%" r="85%"><stop offset="0" stop-color="${it.bg[0]}"/><stop offset="1" stop-color="${it.bg[1]}"/></radialGradient></defs>
  <rect width="600" height="600" fill="url(#bg)"/>`
    : ''
  const label = it.photo
    ? `<text x="300" y="568" text-anchor="middle" font-family="sans-serif" font-size="18" letter-spacing="3" fill="#5a3a1a" opacity=".45">FOTO CONTOH</text>`
    : ''
  // Cut-outs are cropped tight around the subject (as a real cut-out should be);
  // the photo keeps its full square frame.
  const crop = it.photo ? '0 0 600 600' : { iced: '70 60 470 470', hot: '80 157 440 440', plate: '80 170 440 440' }[it.kind]
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${crop}" width="600" height="600">
  ${bg}
  ${body}
  ${label}
</svg>`
  writeFileSync(`${OUT}/${it.id}.svg`, svg.replace(/\n\s+/g, '\n'))
}
console.log(`wrote ${items.length} placeholders to ${OUT} (cut-outs, except photo: ${items.filter((i) => i.photo).map((i) => i.id).join(', ')})`)
