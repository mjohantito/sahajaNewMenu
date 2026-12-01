import { basePrice } from '../data/menu.ts'
import type { Product } from '../data/types.ts'
import AnimatedPrice from './AnimatedPrice.tsx'
import ProductImage from './ProductImage.tsx'
import './Stage.css'

type Props = {
  items: Product[]
  selectedId: string | null
  /** Price of the selected product including option deltas. */
  selectedTotal: number
}

const WINDOW = 2 // render the active slide +/- 2 (the outer ones are invisible, ready to slide in)

/**
 * Hero stage, index-based: every slide is absolutely centred and placed with
 * translateX(offset * 100%), where offset = its index - the selected index.
 * Active: full size; neighbours: image scaled 0.6, faded to 0.5, text hidden.
 * Step 3a renders the layout only; 3b adds swipe, drag-follow and transitions.
 */
export default function Stage({ items, selectedId, selectedTotal }: Props) {
  const index = Math.max(0, items.findIndex((p) => p.id === selectedId))

  return (
    <section className="stage" aria-label="Produk terpilih" aria-roledescription="carousel">
      {items.map((p, i) => {
        const offset = i - index
        if (Math.abs(offset) > WINDOW) return null
        const active = offset === 0
        const near = Math.abs(offset) === 1
        return (
          <div
            key={p.id}
            className={`slide${active ? ' is-active' : near ? ' is-near' : ' is-far'}`}
            style={{ transform: `translate3d(${offset * 100}%, 0, 0)` }}
            aria-hidden={!active}
            aria-roledescription="slide"
            aria-label={`${i + 1} dari ${items.length}`}
          >
            <div className="slide__visual">
              <ProductImage product={p} size="hero" eager={Math.abs(offset) <= 1} alt={active ? p.name : ''} />
              {p.promo && <span className="badge slide__badge">Promo</span>}
            </div>
            <div className="slide__text">
              <h2 className="slide__name">{p.name}</h2>
              <p className="slide__desc">{p.shortDescription}</p>
              <AnimatedPrice product={p} amount={active ? selectedTotal : basePrice(p)} className="slide__price" />
            </div>
          </div>
        )
      })}
    </section>
  )
}
