import { basePrice, formatPrice } from '../data/menu.ts'
import type { Product } from '../data/types.ts'
import './Price.css'

type Props = {
  product: Product
  /** Override the shown amount (e.g. base + options). Defaults to the base/promo price. */
  amount?: number
  className?: string
}

/** Price with promo styling: promo price in accent red, original struck through. */
export default function Price({ product, amount, className = '' }: Props) {
  const shown = amount ?? basePrice(product)
  const promo = !!product.promo
  // Original (struck) price follows the same options delta as the shown price.
  const original = promo ? shown - basePrice(product) + product.price : 0
  return (
    <span className={`price${promo ? ' price--promo' : ''} ${className}`}>
      <span className="price__now">{formatPrice(shown)}</span>
      {promo && (
        <s className="price__was" aria-label={`Harga sebelum promo ${formatPrice(original)}`}>
          {formatPrice(original)}
        </s>
      )}
    </span>
  )
}
