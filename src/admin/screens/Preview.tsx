// "Pratinjau": the draft in the REAL tablet menu (the app at /?pratinjau), drawn at a tablet
// size (1280x800) and scaled down to fit the phone or laptop screen. Shown OVER the editor
// screen it was opened from (see Editor.tsx), which stays mounted underneath.
//
// Read-only by design: this component only READS store.draft and hands a copy to the tablet
// page through localStorage. It never calls store.edit / flush / replace or any API, and the
// tablet page in preview mode never syncs or stores anything. So a preview can neither
// publish nor change the draft (checked in scripts/admin-e2e.mjs).
import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { storagePublicBase } from '../../config.ts'
import { PREVIEW_KEY, type PreviewHandoff } from '../../previewHandoff.ts'
import { forPublish } from '../lib/draft.ts'
import { leavePreview } from '../Editor.tsx'
import { Icon } from '../ui.tsx'
import type { DraftStore } from '../useDraft.ts'

const W = 1280
const H = 800

export default function Preview({ store, kembali }: { store: DraftStore; kembali: string }) {
  const [branch, setBranch] = useState<string>('')
  const [ready, setReady] = useState(false)
  const [scale, setScale] = useState(0.3)
  const box = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)

  // The tablet page; `kembali` lets it offer its own way back when opened in a new tab.
  const src = `${import.meta.env.BASE_URL}?pratinjau=1&kembali=${encodeURIComponent(kembali)}`

  // Hand a COPY of the draft to the preview page, then (re)load it. One iframe for the whole
  // preview, reloaded with location.replace: no extra entries in the browser history (Safari
  // otherwise counts iframe reloads as history entries).
  useLayoutEffect(() => {
    const handoff: PreviewHandoff = { data: forPublish(store.draft!, store.branches), imageBase: storagePublicBase(), branch: branch || null }
    try {
      localStorage.setItem(PREVIEW_KEY, JSON.stringify(handoff))
    } catch {
      /* private mode: the preview shows the normal menu */
    }
    const win = frame.current && frame.current.contentWindow
    if (!ready) setReady(true)
    else if (win) win.location.replace(src)
  }, [store.draft, store.branches, branch]) // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    const fit = () => {
      const el = box.current
      if (el) setScale(Math.min(el.clientWidth / W, el.clientHeight / H))
    }
    fit()
    window.addEventListener('resize', fit)
    window.addEventListener('orientationchange', fit)
    document.body.classList.add('has-preview')
    return () => {
      window.removeEventListener('resize', fit)
      window.removeEventListener('orientationchange', fit)
      document.body.classList.remove('has-preview')
    }
  }, [])

  const back = (e: MouseEvent) => {
    e.preventDefault()
    leavePreview(kembali)
  }
  const portrait = scale < 0.4

  return (
    <div className="preview" role="dialog" aria-modal="true" aria-label="Pratinjau draf">
      <div className="preview__bar">
        {/* A real link to the editor screen, so it works even if the click handler doesn't. */}
        <a className="btn btn--ghost btn--small preview__back" href={`#/${kembali}`} onClick={back} data-testid="preview-back">
          <Icon name="back" size={20} />
          Kembali
        </a>
        <span className="preview__title hide-narrow">Pratinjau draf</span>
        {store.branches.length ? (
          <select className="input input--small" value={branch} onChange={(e) => setBranch(e.target.value)} aria-label="Lihat sebagai cabang">
            <option value="">Semua produk</option>
            {store.branches.map((b) => (
              <option key={b.slug} value={b.slug}>
                {b.label}
              </option>
            ))}
          </select>
        ) : null}
        <a className="btn btn--ghost btn--small" href={src} target="_blank" rel="noopener" data-testid="preview-new-tab">
          <Icon name="open" size={18} />
          <span className="hide-narrow">Tab baru</span>
        </a>
      </div>
      <div className="preview__stage" ref={box}>
        <div className="preview__frame" style={{ width: W * scale, height: H * scale }}>
          {ready ? <iframe ref={frame} title="Pratinjau menu tablet" src={src} width={W} height={H} style={{ transform: `scale(${scale})` }} /> : null}
        </div>
      </div>
      <p className="preview__hint">
        {portrait ? 'Putar ponsel ke posisi mendatar untuk tampilan lebih besar. ' : ''}Ini draf yang belum terbit; tablet di kedai belum berubah.
      </p>
    </div>
  )
}
