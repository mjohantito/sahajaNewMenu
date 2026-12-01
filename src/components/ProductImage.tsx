import type { CSSProperties } from 'react'
import { imageUrl, thumbUrl } from '../data/menu.ts'
import type { Product } from '../data/types.ts'
import './ProductImage.css'

type Props = {
  product: Product
  /** "thumb" = small (rail, cards), "hero" = large stage image. */
  size: 'thumb' | 'hero'
  eager?: boolean
  alt?: string
  className?: string
}

/** Tint variables for the backdrop; CSS picks light/dark by [data-theme]. */
export const tintStyle = (p: Product) =>
  (p.tint ? { '--tint-l': p.tint.light, '--tint-d': p.tint.dark } : {}) as CSSProperties

/**
 * Product image that supports both transparent cut-outs and square photos.
 * Thumb: tinted square/circle box (shape comes from the parent's CSS).
 * Hero: tinted backdrop circle with the image breaking out over its top edge.
 */
export default function ProductImage({ product, size, eager = false, alt = '', className = '' }: Props) {
  const kind = product.imageType === 'cutout' ? 'cutout' : 'photo'
  const src = size === 'hero' ? imageUrl(product) : thumbUrl(product)
  const img = (
    <img
      className="pimg__img"
      src={src}
      alt={alt}
      width={size === 'hero' ? 1000 : 600}
      height={size === 'hero' ? 1000 : 600}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      draggable={false}
    />
  )
  if (size === 'thumb') {
    return (
      <div className={`pimg pimg--thumb pimg--${kind} tinted ${className}`} style={tintStyle(product)}>
        {img}
      </div>
    )
  }
  return (
    <div className={`pimg pimg--hero pimg--${kind} ${className}`} style={tintStyle(product)}>
      <div className="pimg__circle tinted" />
      <div className="pimg__frame">{img}</div>
    </div>
  )
}
