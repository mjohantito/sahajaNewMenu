// Pixel maths for the photo upload, separate from the canvas code so Node tests can run it.
// Plain TypeScript with erasable syntax only.

export type Box = { x: number; y: number; w: number; h: number }

/** Share of pixels that are clearly see-through (alpha < 250). */
export function transparentShare(rgba: Uint8ClampedArray | Uint8Array): number {
  let n = 0
  const total = rgba.length / 4
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 250) n++
  return total ? n / total : 0
}

/** A real cut-out: at least 2% of the image is transparent (not just a stray edge pixel). */
export const looksLikeCutout = (rgba: Uint8ClampedArray | Uint8Array) => transparentShare(rgba) >= 0.02

/**
 * Bounding box of the visible subject (alpha > threshold), or null if everything is
 * transparent. Used to trim the empty borders of a cut-out.
 */
export function opaqueBounds(rgba: Uint8ClampedArray | Uint8Array, width: number, height: number, threshold = 8): Box | null {
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y++) {
    const row = y * width * 4
    for (let x = 0; x < width; x++) {
      if (rgba[row + x * 4 + 3] > threshold) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  return maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 }
}

/** Cut-outs: 4% transparent margin around the trimmed subject (same as npm run images). */
export const CUTOUT_MARGIN = 0.04

/** Square canvas for a trimmed subject and where to draw it (centred). */
export function squareAround(box: Box, margin = CUTOUT_MARGIN) {
  const size = Math.round(Math.max(box.w, box.h) * (1 + 2 * margin))
  return { size, dx: Math.round((size - box.w) / 2), dy: Math.round((size - box.h) / 2) }
}

/** Centre square of a photo (normal photos are shown as a square). */
export function centreSquare(width: number, height: number): Box {
  const s = Math.min(width, height)
  return { x: Math.round((width - s) / 2), y: Math.round((height - s) / 2), w: s, h: s }
}

// ---------------------------------------------------------------------- tint suggestion

/** Average colour of the visible pixels (alpha > 200), or null. */
export function averageColour(rgba: Uint8ClampedArray | Uint8Array): [number, number, number] | null {
  let r = 0
  let g = 0
  let b = 0
  let n = 0
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] <= 200) continue
    r += rgba[i]
    g += rgba[i + 1]
    b += rgba[i + 2]
    n++
  }
  return n ? [r / n, g / n, b / n] : null
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  h *= 60
  return [h, s, l]
}

function hslToHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`.toUpperCase()
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/**
 * Backdrop colours in the menu's style from a photo's average colour: a soft pastel for the
 * light theme (like #F3DDB8) and a deep shade for the dark theme (like #3B2F22). Grey
 * photos get the warm default hue of the menu.
 */
export function suggestTint(rgb: [number, number, number] | null): { light: string; dark: string } {
  if (!rgb) return { light: '#F3DDB8', dark: '#3B2F22' }
  let [h, s] = rgbToHsl(rgb[0], rgb[1], rgb[2])
  if (s < 0.08) {
    h = 37
    s = 0.3
  }
  return { light: hslToHex(h, clamp(s * 1.1, 0.35, 0.72), 0.84), dark: hslToHex(h, clamp(s * 0.55, 0.14, 0.32), 0.18) }
}
