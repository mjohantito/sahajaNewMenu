import { useEffect, useRef } from 'react'
import { menu, productsInCategory } from '../data/menu.ts'
import { CloseIcon } from './icons.tsx'
import ProductCard from './ProductCard.tsx'
import './AllProductsOverlay.css'

type Props = {
  open: boolean
  selectedId: string | null
  onSelect: (id: string) => void
  onClose: () => void
}

/** "Lihat semua": every product, grouped by category, in the Phase 2 card grid. */
export default function AllProductsOverlay({ open, selectedId, onSelect, onClose }: Props) {
  const bodyRef = useRef<HTMLDivElement>(null)

  // Opening: show the selected card.
  useEffect(() => {
    if (!open || !bodyRef.current || !selectedId) return
    const body = bodyRef.current
    const card = body.querySelector(`[data-id="${selectedId}"]`) as HTMLElement | null
    body.scrollTop = card ? Math.max(0, card.offsetTop - 120) : 0
  }, [open, selectedId])

  return (
    <div className={`overlay${open ? ' is-open' : ''}`} aria-hidden={!open}>
      <div className="overlay__scrim" onClick={onClose} />
      <div className="overlay__panel" role="dialog" aria-modal="true" aria-labelledby="all-title">
        <div className="overlay__head">
          <h2 className="overlay__title" id="all-title">
            Semua menu
          </h2>
          <button type="button" className="icon-btn pressable" aria-label="Tutup" onClick={onClose} tabIndex={open ? 0 : -1}>
            <CloseIcon />
          </button>
        </div>
        <div className="overlay__body scroll-y" ref={bodyRef}>
          {open &&
            menu.categories.map((c) => (
              <section key={c.id} className="overlay__section">
                <h3 className="overlay__cat">{c.label}</h3>
                <div className="grid">
                  {productsInCategory(c.id).map((p) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      selected={p.id === selectedId}
                      onSelect={(id) => {
                        onSelect(id)
                        onClose()
                      }}
                    />
                  ))}
                </div>
              </section>
            ))}
        </div>
      </div>
    </div>
  )
}
