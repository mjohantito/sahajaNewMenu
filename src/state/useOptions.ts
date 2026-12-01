import { useCallback, useEffect, useState } from 'react'
import { basePrice } from '../data/menu.ts'
import type { OptionGroup, Product } from '../data/types.ts'

/** groupId -> chosen choice ids. Price preview only: never saved or sent anywhere. */
export type Picks = Record<string, string[]>

export function defaultPicks(p: Product | null): Picks {
  const picks: Picks = {}
  if (!p) return picks
  for (const g of p.optionGroups) {
    const defs = g.choices.filter((c) => c.default).map((c) => c.id)
    picks[g.id] = g.type === 'single' ? defs.slice(0, 1) : defs
  }
  return picks
}

export function optionsDelta(p: Product, picks: Picks) {
  let sum = 0
  for (const g of p.optionGroups) {
    const chosen = picks[g.id] || []
    for (const c of g.choices) if (chosen.indexOf(c.id) !== -1) sum += c.priceDelta
  }
  return sum
}

function nextPicks(picks: Picks, g: OptionGroup, choiceId: string): Picks {
  const cur = picks[g.id] || []
  const has = cur.indexOf(choiceId) !== -1
  let next: string[]
  if (g.type === 'multi') {
    next = has ? cur.filter((id) => id !== choiceId) : cur.concat(choiceId)
  } else {
    // Single-select: tapping the active choice keeps it, unless the group has no default
    // (then it can be cleared, back to "nothing chosen").
    const hasDefault = g.choices.some((c) => c.default)
    next = has ? (hasDefault ? cur : []) : [choiceId]
  }
  return { ...picks, [g.id]: next }
}

/**
 * Option selections for the selected product. They reset to the defaults whenever the
 * product changes (and on `reset()`, used by the idle timer in phase 4).
 */
export function useOptions(product: Product | null) {
  const id = product ? product.id : null
  const [state, setState] = useState<{ id: string | null; picks: Picks }>(() => ({
    id,
    picks: defaultPicks(product),
  }))

  // Product changed -> back to defaults. (The render below already ignores stale picks,
  // this just stores the fresh ones.)
  useEffect(() => {
    setState({ id, picks: defaultPicks(product) })
  }, [id])

  const picks = state.id === id ? state.picks : defaultPicks(product)

  const toggle = useCallback(
    (g: OptionGroup, choiceId: string) => {
      setState((s) => {
        const base = s.id === id ? s.picks : defaultPicks(product)
        return { id, picks: nextPicks(base, g, choiceId) }
      })
    },
    [id, product],
  )

  const reset = useCallback(() => setState({ id, picks: defaultPicks(product) }), [id, product])

  const total = product ? basePrice(product) + optionsDelta(product, picks) : 0
  return { picks, toggle, reset, total }
}

export type OptionsState = ReturnType<typeof useOptions>
