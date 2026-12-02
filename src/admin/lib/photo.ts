// Photo upload pipeline, in the browser (the same result as `npm run images`):
//   decode (camera orientation applied) -> cut-out or photo? -> cut-outs: trim the empty
//   transparent border and centre on a square with a 4% margin; photos: centre square ->
//   hero (max 1000px) + thumb (max 600px) as WebP, transparency kept -> tint suggestion.
// Chrome encodes WebP natively. Safari's canvas cannot (it silently returns PNG), so a
// WebAssembly encoder (@jsquash/webp) is loaded only when that happens.
import { averageColour, centreSquare, looksLikeCutout, opaqueBounds, squareAround, suggestTint } from './imageMath.ts'

export const HERO = 1000
export const THUMB = 600
const QUALITY = 0.8

export type PhotoKind = 'cutout' | 'photo'
export type ProcessedPhoto = {
  kind: PhotoKind
  /** Whether the source had real transparency (a cut-out is only possible then). */
  hasAlpha: boolean
  hero: Uint8Array
  thumb: Uint8Array
  heroPx: number
  thumbPx: number
  /** Square size of the source after trimming/cropping; < HERO means it was small. */
  sourcePx: number
  tint: { light: string; dark: string }
  encoder: 'browser' | 'wasm'
}

/** Biggest side we work with: enough for a 1000px hero, small enough for phone memory. */
const WORK_MAX = 2000

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
const ctx2d = (c: HTMLCanvasElement) => {
  const x = c.getContext('2d', { willReadFrequently: true })
  if (!x) throw new Error('Peramban tidak bisa mengolah foto')
  return x
}

async function decode(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() }
    } catch {
      /* fall through to <img> (e.g. older Safari) */
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => {} }
  } catch {
    throw new Error('Format foto tidak dikenali. Pakai JPG, PNG, atau WebP (foto HEIC dari iPhone: simpan sebagai JPG dulu).')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Scales a square canvas down to `size`, halving in steps first for a sharp result. */
function resizeSquare(src: HTMLCanvasElement, size: number): HTMLCanvasElement {
  let cur = src
  while (cur.width / 2 >= size) {
    const half = canvas(Math.round(cur.width / 2), Math.round(cur.height / 2))
    const x = ctx2d(half)
    x.imageSmoothingQuality = 'high'
    x.drawImage(cur, 0, 0, half.width, half.height)
    cur = half
  }
  if (cur.width === size) return cur
  const out = canvas(size, size)
  const x = ctx2d(out)
  x.imageSmoothingQuality = 'high'
  x.drawImage(cur, 0, 0, size, size)
  return out
}

let wasmEncode: null | ((data: ImageData, opts: Record<string, unknown>) => Promise<ArrayBuffer>) = null

async function encodeWebp(c: HTMLCanvasElement, alpha: boolean): Promise<{ bytes: Uint8Array; encoder: 'browser' | 'wasm' }> {
  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/webp', QUALITY))
  if (blob && blob.type === 'image/webp') return { bytes: new Uint8Array(await blob.arrayBuffer()), encoder: 'browser' }
  if (!wasmEncode) {
    const mod = await import('@jsquash/webp/encode')
    wasmEncode = mod.default as any
  }
  const data = ctx2d(c).getImageData(0, 0, c.width, c.height)
  const buf = await (wasmEncode as NonNullable<typeof wasmEncode>)(data, { quality: QUALITY * 100, alpha_quality: alpha ? 90 : 100, method: 4 })
  return { bytes: new Uint8Array(buf), encoder: 'wasm' }
}

/**
 * Turns a picked file into the hero + thumb WebP files. `want` forces the kind; by default a
 * file with real transparency becomes a cut-out, anything else a photo.
 */
export async function processPhoto(file: Blob, want?: PhotoKind): Promise<ProcessedPhoto> {
  const img = await decode(file)
  try {
    // 1. work copy, at most WORK_MAX on the long side
    const scale = Math.min(1, WORK_MAX / Math.max(img.width, img.height))
    const ww = Math.max(1, Math.round(img.width * scale))
    const wh = Math.max(1, Math.round(img.height * scale))
    const work = canvas(ww, wh)
    const wx = ctx2d(work)
    wx.imageSmoothingQuality = 'high'
    wx.drawImage(img.source, 0, 0, ww, wh)
    const pixels = wx.getImageData(0, 0, ww, wh).data
    const hasAlpha = looksLikeCutout(pixels)
    const kind: PhotoKind = want === 'photo' || !hasAlpha ? 'photo' : 'cutout'

    // 2. square master
    let master: HTMLCanvasElement
    if (kind === 'cutout') {
      const box = opaqueBounds(pixels, ww, wh)
      if (!box) throw new Error('Foto ini kosong (seluruhnya transparan).')
      const sq = squareAround(box)
      master = canvas(sq.size, sq.size)
      ctx2d(master).drawImage(work, box.x, box.y, box.w, box.h, sq.dx, sq.dy, box.w, box.h)
    } else {
      const box = centreSquare(ww, wh)
      master = canvas(box.w, box.h)
      const mx = ctx2d(master)
      if (hasAlpha) {
        // A transparent file shown as a normal photo: put it on white instead of black.
        mx.fillStyle = '#ffffff'
        mx.fillRect(0, 0, box.w, box.h)
      }
      mx.drawImage(work, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h)
    }

    // 3. sizes (never upscaled) + WebP
    const heroPx = Math.min(HERO, master.width)
    const thumbPx = Math.min(THUMB, master.width)
    const heroC = resizeSquare(master, heroPx)
    const thumbC = resizeSquare(heroC, thumbPx)
    const alpha = kind === 'cutout'
    const hero = await encodeWebp(heroC, alpha)
    const thumb = await encodeWebp(thumbC, alpha)
    const tint = suggestTint(averageColour(ctx2d(thumbC).getImageData(0, 0, thumbPx, thumbPx).data))
    return { kind, hasAlpha, hero: hero.bytes, thumb: thumb.bytes, heroPx, thumbPx, sourcePx: master.width, tint, encoder: hero.encoder }
  } finally {
    img.close()
  }
}

/** Tint suggestion for an already uploaded photo (the bucket allows cross-origin reads). */
export async function tintFromUrl(url: string): Promise<{ light: string; dark: string }> {
  const res = await fetch(url, { mode: 'cors' })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const img = await decode(await res.blob())
  try {
    const c = canvas(64, 64)
    const x = ctx2d(c)
    x.drawImage(img.source, 0, 0, 64, 64)
    return suggestTint(averageColour(x.getImageData(0, 0, 64, 64).data))
  } finally {
    img.close()
  }
}
