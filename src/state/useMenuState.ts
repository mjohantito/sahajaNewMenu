import { useCallback, useMemo, useReducer } from 'react'
import { getProduct, menu, productsInCategory, promoProducts, searchProducts } from '../data/menu.ts'
import type { Product } from '../data/types.ts'

/** What the left grid shows when the search field is empty. */
export type View = { kind: 'category'; categoryId: string } | { kind: 'deals' }

type State = { view: View; query: string; selectedId: string | null }

type Action =
  | { type: 'category'; categoryId: string }
  | { type: 'toggleDeals' }
  | { type: 'query'; query: string }
  | { type: 'select'; id: string }
  | { type: 'reset' }

const firstCategory = () => menu.categories[0].id

export function listFor(view: View, query: string): Product[] {
  if (query.trim()) return searchProducts(query)
  return view.kind === 'deals' ? promoProducts() : productsInCategory(view.categoryId)
}

function initialState(): State {
  const view: View = { kind: 'category', categoryId: firstCategory() }
  const list = listFor(view, '')
  return { view, query: '', selectedId: list[0] ? list[0].id : null }
}

/** Keep the selection inside the visible list; fall back to its first item. */
function keepOrFirst(list: Product[], selectedId: string | null) {
  if (selectedId && list.some((p) => p.id === selectedId)) return selectedId
  return list[0] ? list[0].id : selectedId
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'category': {
      const view: View = { kind: 'category', categoryId: action.categoryId }
      const list = listFor(view, '')
      return { view, query: '', selectedId: list[0] ? list[0].id : null }
    }
    case 'toggleDeals': {
      // DEALS is "on" only when visible: while searching, a tap shows the deals.
      const dealsShown = state.view.kind === 'deals' && !state.query.trim()
      const view: View = dealsShown
          ? { kind: 'category', categoryId: categoryOf(state.selectedId) }
          : { kind: 'deals' }
      return { view, query: '', selectedId: keepOrFirst(listFor(view, ''), state.selectedId) }
    }
    case 'query': {
      const { query } = action
      if (query.trim()) {
        return { ...state, query, selectedId: keepOrFirst(listFor(state.view, query), state.selectedId) }
      }
      // Search cleared: show the selected product's own category (or keep deals if it's on promo),
      // so the selection the guest made while searching doesn't jump away.
      const sel = getProduct(state.selectedId)
      let view = state.view
      if (sel && !listFor(view, '').some((p) => p.id === sel.id)) {
        view = { kind: 'category', categoryId: sel.categoryId }
      }
      return { view, query, selectedId: keepOrFirst(listFor(view, ''), state.selectedId) }
    }
    case 'select': {
      // Selecting something outside the current list (e.g. a recommendation) moves the
      // grid to that product's category so grid, hero and sheet stay in sync.
      const list = listFor(state.view, state.query)
      if (list.some((p) => p.id === action.id)) return { ...state, selectedId: action.id }
      const p = getProduct(action.id)
      if (!p) return state
      return { view: { kind: 'category', categoryId: p.categoryId }, query: '', selectedId: p.id }
    }
    case 'reset':
      return initialState()
  }
}

function categoryOf(id: string | null) {
  const p = getProduct(id)
  return p ? p.categoryId : firstCategory()
}

export function useMenuState() {
  const [state, dispatch] = useReducer(reducer, undefined, initialState)
  const list = useMemo(() => listFor(state.view, state.query), [state.view, state.query])
  const selected = getProduct(state.selectedId) || null

  return {
    ...state,
    list,
    selected,
    isSearching: state.query.trim().length > 0,
    selectCategory: useCallback((categoryId: string) => dispatch({ type: 'category', categoryId }), []),
    toggleDeals: useCallback(() => dispatch({ type: 'toggleDeals' }), []),
    setQuery: useCallback((query: string) => dispatch({ type: 'query', query }), []),
    select: useCallback((id: string) => dispatch({ type: 'select', id }), []),
    reset: useCallback(() => dispatch({ type: 'reset' }), []),
  }
}

export type MenuState = ReturnType<typeof useMenuState>
