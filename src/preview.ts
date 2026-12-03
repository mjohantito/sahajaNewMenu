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
      addBackButton()
      return true
    })
    .catch(() => false)
}

/** Inside the admin's preview frame (the admin bar has "Kembali" there). */
function inFrame() {
  try {
    return window.self !== window.top
  } catch {
    return true
  }
}

/**
 * Preview opened in its own tab ("Tab baru", or reloaded there): a button back to the admin
 * screen it came from (`&kembali=produk/es-kopi-susu`). Navigates explicitly, so it also works
 * without browser history. Only ever shown in preview mode, never on the guest menu.
 */
function addBackButton() {
  if (inFrame()) return
  const m = /[?&]kembali=([^&#]*)/.exec(window.location.search)
  let route = 'produk'
  try {
    const v = m ? decodeURIComponent(m[1]) : ''
    if (/^(produk|kategori|terbitkan|riwayat|lainnya)(\/[a-z0-9-]+)?$/.test(v)) route = v
  } catch {
    /* keep the default */
  }
  const target = `${import.meta.env.BASE_URL}admin/#/${route}`
  const a = document.createElement('a')
  a.className = 'preview-back pressable'
  a.href = target
  a.textContent = '‹ Kembali ke pengelola menu'
  a.setAttribute('data-testid', 'preview-back-tab')
  a.addEventListener('click', (e) => {
    e.preventDefault()
    window.location.replace(target)
  })
  document.body.appendChild(a)
}
