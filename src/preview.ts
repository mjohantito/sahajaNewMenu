// "Pratinjau" (preview) from the admin page: `/?pratinjau` shows the owner's DRAFT in the real
// tablet layout. The admin page puts the draft in localStorage (same site) right before it
// opens this page. In preview mode the menu sync never starts and nothing is stored, so a
// preview can't leak onto a tablet; without a handed-over draft the normal menu is shown.
import { setActiveMenu } from './data/menu.ts'
import { PREVIEW_KEY, type PreviewHandoff } from './previewHandoff.ts'
import { setBranchOverride } from './sync/branch.ts'

export const isPreviewUrl = () => /[?&]pratinjau(=|&|$)/.test(window.location.search)

/**
 * Puts the handed-over draft on screen. False (normal menu) if there is none or it is unusable.
 * Parsed with Response.json() rather than JSON.parse: the tablet code has no other JSON.parse,
 * and naming it makes plugin-legacy add core-js's JSON.parse polyfill (~4 KB) to the polyfill
 * chunk every tablet loads.
 */
export function startPreview(): Promise<boolean> {
  let text: string | null = null
  try {
    text = localStorage.getItem(PREVIEW_KEY)
  } catch {
    text = null
  }
  if (!text || typeof Response === 'undefined') return Promise.resolve(false)
  return new Response(text)
    .json()
    .then((h: PreviewHandoff | null) => {
      const ok =
        !!h && !!h.data && Array.isArray(h.data.categories) && h.data.categories.length > 0 && Array.isArray(h.data.products) && typeof h.imageBase === 'string'
      if (!ok || !h) return false
      setBranchOverride(h.branch)
      setActiveMenu(h.data, {}, h.imageBase)
      document.documentElement.classList.add('is-preview')
      return true
    })
    .catch(() => false)
}
