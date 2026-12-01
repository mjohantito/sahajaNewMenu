import { memo } from 'react'
import type { Product } from '../data/types.ts'
import Price from './Price.tsx'
import ProductImage from './ProductImage.tsx'
import './ProductCard.css'

type Props = {
  product: Product
  selected?: boolean
  eager?: boolean
  onSelect: (id: string) => void
}

function ProductCard({ product, selected = false, eager = false, onSelect }: Props) {
  return (
    <button
      type="button"
      data-id={product.id}
      className={`card pressable${selected ? ' is-selected' : ''}`}
      aria-pressed={selected}
      onClick={() => onSelect(product.id)}
    >
      <div className="card__img">
        <ProductImage product={product} size="thumb" eager={eager} />
        {product.promo && <span className="badge">Promo</span>}
      </div>
      <div className="card__name">{product.name}</div>
      <Price product={product} className="card__price" />
    </button>
  )
}

export default memo(ProductCard)
