import { useEffect, useMemo, useState } from 'react'
import ChangeList from '../ChangeList.tsx'
import * as api from '../lib/api.ts'
import { publishChecks } from '../lib/checks.ts'
import { diffMenus, menusEqual } from '../lib/diff.ts'
import { forPublish } from '../lib/draft.ts'
import { go, openPreview, type ScreenProps } from '../Editor.tsx'
import { supabase } from '../supabase.ts'
import { Button, Confirm, Field, Icon, Notice } from '../ui.tsx'

type Done = { version: number; cleaned: number | null }

export default function Publish({ store }: ScreenProps) {
  const sb = supabase()
  const [files, setFiles] = useState<Set<string> | null>(null)
  const [filesError, setFilesError] = useState('')
  const [note, setNote] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState<Done | null>(null)
  const [showWarnings, setShowWarnings] = useState(false)

  // Save pending edits and load the bucket's file list (to check every photo exists).
  useEffect(() => {
    store.flush()
    api.listPhotos(sb).then(
      (list) => setFiles(new Set(list.map((f) => f.path))),
      (e) => setFilesError(e instanceof Error ? e.message : String(e)),
    )
  }, [sb]) // eslint-disable-line react-hooks/exhaustive-deps

  const menu = useMemo(() => forPublish(store.draft!, store.branches), [store.draft, store.branches])
  const checks = useMemo(() => publishChecks(menu, files || undefined), [menu, files])
  const before = store.published ? store.published.data : null
  const changes = useMemo(() => diffMenus(before, menu, store.branches), [before, menu, store.branches])
  const same = menusEqual(before, menu)
  const saved = store.saveState === 'saved'
  const canPublish = !!files && checks.ok && !same && saved && !busy

  const doPublish = async () => {
    setBusy(true)
    setError('')
    try {
      if (!(await store.flush())) throw new Error('Draf belum tersimpan. Periksa koneksi, lalu coba lagi.')
      const version = await api.publish(sb, menu, note)
      await store.refreshPublished()
      setConfirm(false)
      setNote('')
      setDone({ version, cleaned: null })
      // Best effort: remove photos that no version and no draft uses anymore.
      api
        .findUnusedPhotos(sb, api.menuPhotoPaths(store.draft!))
        .then((unused) => (unused.length ? api.deletePhotos(sb, unused.map((f) => f.path)) : 0))
        .then(
          (n) => setDone({ version, cleaned: n }),
          () => {},
        )
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
    setBusy(false)
  }

  if (done)
    return (
      <section className="screen">
        <div className="success">
          <span className="success__icon">
            <Icon name="check" size={32} />
          </span>
          <h1>Versi {done.version} sudah terbit</h1>
          <p>Tablet mengunduh menu baru dalam 30 menit (atau saat dinyalakan ulang), lalu memakainya setelah 2 menit tanpa sentuhan. Tamu yang sedang melihat menu tidak terganggu.</p>
          {done.cleaned ? <p className="muted">{done.cleaned} foto lama yang tidak terpakai sudah dibersihkan.</p> : null}
          <div className="row row--wrap row--center">
            <Button kind="primary" onClick={() => go('produk')}>
              Kembali ke produk
            </Button>
            <Button kind="ghost" onClick={() => go('riwayat')}>
              Lihat riwayat
            </Button>
          </div>
        </div>
      </section>
    )

  return (
    <section className="screen">
      <div className="screen__head">
        <h1>Terbitkan</h1>
      </div>
      <p className="muted">
        {store.published ? `Yang sedang tayang di tablet: versi ${store.published.version}.` : 'Belum ada versi yang terbit.'} Draf diperiksa dulu, lalu perubahannya ditampilkan sebelum terbit.
      </p>

      <section className="card">
        <h2 className="card__title">Pemeriksaan</h2>
        {!files && !filesError ? (
          <p className="muted">
            <span className="spinner" aria-hidden="true" /> Memeriksa draf dan foto…
          </p>
        ) : null}
        {filesError ? <Notice kind="error">Daftar foto belum bisa dimuat ({filesError}). Periksa koneksi, lalu buka halaman ini lagi.</Notice> : null}
        {files && checks.ok ? (
          <p className="ok-line">
            <Icon name="check" size={18} /> Tidak ada masalah. Semua foto ada di penyimpanan.
          </p>
        ) : null}
        {checks.errors.length ? (
          <>
            <p className="issue-line">
              <Icon name="alert" size={18} /> {checks.errors.length} hal perlu diperbaiki dulu:
            </p>
            <ul className="issues">
              {checks.errors.map((e, i) => (
                <li key={i} className="issues__item issues__item--error">
                  {e.productId ? <a href={`#/produk/${encodeURIComponent(e.productId)}`}>{e.text}</a> : <span>{e.text}</span>}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {checks.warnings.length ? (
          <>
            <button type="button" className="link-btn" onClick={() => setShowWarnings(!showWarnings)} aria-expanded={showWarnings}>
              {checks.warnings.length} catatan kecil (boleh terbit) {showWarnings ? '▴' : '▾'}
            </button>
            {showWarnings ? (
              <ul className="issues">
                {checks.warnings.map((w, i) => (
                  <li key={i} className="issues__item issues__item--warning">
                    {w.productId ? <a href={`#/produk/${encodeURIComponent(w.productId)}`}>{w.text}</a> : <span>{w.text}</span>}
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : null}
      </section>

      <section className="card">
        <h2 className="card__title">Perubahan dibanding versi yang tayang</h2>
        <ChangeList changes={changes} empty="Tidak ada perubahan: draf sama dengan menu yang sedang tayang." />
      </section>

      <section className="card">
        <Field label="Catatan versi (opsional)" hint="Membantu saat melihat riwayat nanti.">
          {(id) => <input id={id} className="input" value={note} maxLength={120} placeholder="Misalnya: harga baru Januari" onChange={(e) => setNote(e.target.value)} />}
        </Field>
        {!saved ? <Notice kind="info">Menunggu draf tersimpan…</Notice> : null}
        {error ? <Notice kind="error">{error}</Notice> : null}
        <Button kind="primary" block icon="send" disabled={!canPublish} onClick={() => setConfirm(true)}>
          Terbitkan ke tablet
        </Button>
        <Button kind="ghost" block icon="eye" onClick={openPreview}>
          Lihat pratinjau dulu
        </Button>
      </section>

      {confirm ? (
        <Confirm title="Terbitkan menu ini?" confirmLabel="Ya, terbitkan" busy={busy} onClose={() => setConfirm(false)} onConfirm={doPublish}>
          <p>
            {changes.length} perubahan akan tampil di semua tablet setelah 2 menit tanpa sentuhan.{note.trim() ? ` Catatan: “${note.trim()}”.` : ''}
          </p>
          {error ? <Notice kind="error">{error}</Notice> : null}
        </Confirm>
      ) : null}
    </section>
  )
}
