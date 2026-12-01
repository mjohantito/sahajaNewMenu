import { formatDelta } from '../data/menu.ts'
import type { Product } from '../data/types.ts'
import type { OptionsState } from '../state/useOptions.ts'

/** Tappable option chips. Price preview only: nothing is saved or ordered. */
export default function OptionGroups({ product, options }: { product: Product; options: OptionsState }) {
  return (
    <>
      {product.optionGroups.map((g) => {
        const chosen = options.picks[g.id] || []
        const single = g.type === 'single'
        const labelId = `opt-${product.id}-${g.id}`
        return (
          <div className="opt" key={g.id}>
            <div className="opt__label" id={labelId}>
              {g.label}
              {!single && <span className="opt__hint"> · boleh pilih lebih dari satu</span>}
            </div>
            <div className="chips" role={single ? 'radiogroup' : 'group'} aria-labelledby={labelId}>
              {g.choices.map((c) => {
                const on = chosen.indexOf(c.id) !== -1
                return (
                  <button
                    type="button"
                    key={c.id}
                    role={single ? 'radio' : 'checkbox'}
                    aria-checked={on}
                    className={`chip pressable${on ? ' is-active' : ''}${single ? '' : ' chip--multi'}`}
                    onClick={() => options.toggle(g, c.id)}
                  >
                    {!single && <span className="chip__check" aria-hidden="true" />}
                    {c.label}
                    {c.priceDelta > 0 && <span className="chip__delta">{formatDelta(c.priceDelta)}</span>}
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
    </>
  )
}
