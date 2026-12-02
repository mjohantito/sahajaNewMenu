// "Pratinjau": the draft in the REAL tablet menu (the app at /?pratinjau), drawn at a tablet
// size (1280x800) and scaled down to fit the phone or laptop screen. The draft is handed over
// through localStorage (same site); the preview page never syncs or stores anything.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { storagePublicBase } from '../../config.ts'
import { PREVIEW_KEY, type PreviewHandoff } from '../../previewHandoff.ts'
import { forPublish } from '../lib/draft.ts'
import { go } from '../Editor.tsx'
import { Button, Icon } from '../ui.tsx'
import type { DraftStore } from '../useDraft.ts'

const W = 1280
const H = 800

export default function Preview({ store }: { store: DraftStore }) {
  const [branch, setBranch] = useState<string>('')
  const [key, setKey] = useState(0)
  const [scale, setScale] = useState(0.3)
  const box = useRef<HTMLDivElement>(null)

  // Hand the current draft to the preview page whenever it (or the branch) changes.
  useEffect(() => {
    const handoff: PreviewHandoff = { data: forPublish(store.draft!, store.branches), imageBase: storagePublicBase(), branch: branch || null }
    try {
      localStorage.setItem(PREVIEW_KEY, JSON.stringify(handoff))
    } catch {
      /* private mode: the preview shows the normal menu */
    }
    setKey((k) => k + 1)
  }, [store.draft, store.branches, branch])

  useLayoutEffect(() => {
    const fit = () => {
      const el = box.current
      if (!el) return
      setScale(Math.min(el.clientWidth / W, el.clientHeight / H))
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  const src = `${import.meta.env.BASE_URL}?pratinjau=1`
  const portrait = scale < 0.4

  return (
    <div className="preview">
      <div className="preview__bar">
        <Button kind="ghost" icon="back" onClick={() => window.history.length > 1 ? window.history.back() : go('produk')}>
          Kembali
        </Button>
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
        <a className="btn btn--ghost btn--small" href={src} target="_blank" rel="noopener">
          <Icon name="open" size={18} />
          <span className="hide-narrow">Tab baru</span>
        </a>
      </div>
      <div className="preview__stage" ref={box}>
        <div className="preview__frame" style={{ width: W * scale, height: H * scale }}>
          <iframe key={key} title="Pratinjau menu tablet" src={src} width={W} height={H} style={{ transform: `scale(${scale})` }} />
        </div>
      </div>
      <p className="preview__hint">
        {portrait ? 'Putar ponsel ke posisi mendatar untuk tampilan lebih besar. ' : ''}Ini draf yang belum terbit; tablet di kedai belum berubah.
      </p>
    </div>
  )
}
