import { SLUG } from '../data/validate.ts'

const KEY = 'kb-branch'
let cached: string | null | undefined

/**
 * The branch this tablet belongs to. Set once by opening the app with `?branch=cabang-dua`
 * (before installing it as a PWA); it is stored and used on every later launch, also when
 * the installed app starts without the parameter. `?branch=` (empty) clears it.
 * No branch = every product is shown.
 */
export function currentBranch(): string | null {
  if (cached !== undefined) return cached
  let stored: string | null = null
  try {
    stored = localStorage.getItem(KEY)
  } catch {
    /* storage unavailable: the URL parameter still works for this session */
  }
  const m = /[?&]branch=([^&#]*)/.exec(window.location.search)
  if (m) {
    let v = ''
    try {
      v = decodeURIComponent(m[1]).trim().toLowerCase()
    } catch {
      v = ''
    }
    if (!v || SLUG.test(v)) {
      stored = v || null
      try {
        if (stored) localStorage.setItem(KEY, stored)
        else localStorage.removeItem(KEY)
      } catch {
        /* ignore */
      }
    }
  }
  cached = stored && SLUG.test(stored) ? stored : null
  return cached
}

/** Preview only: show the menu as `slug` sees it, for this page load, without storing it. */
export function setBranchOverride(slug: string | null) {
  cached = slug && SLUG.test(slug) ? slug : null
}

/**
 * Stores this tablet's branch (null = every product) and restarts the menu with it. Used by
 * the debug box's branch panel, the on-device fallback to ?branch=. Reloads without any URL
 * parameters, so the stored value is what counts (as in the installed app).
 */
export function setStoredBranch(slug: string | null) {
  const v = slug ? slug.trim().toLowerCase() : ''
  if (v && !SLUG.test(v)) return false
  try {
    if (v) localStorage.setItem(KEY, v)
    else localStorage.removeItem(KEY)
  } catch {
    return false
  }
  window.location.replace(window.location.pathname)
  return true
}
