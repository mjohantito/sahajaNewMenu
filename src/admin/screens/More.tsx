import { useState } from 'react'
import { NewPassword } from '../AdminApp.tsx'
import * as api from '../lib/api.ts'
import { menusEqual } from '../lib/diff.ts'
import type { ScreenProps } from '../Editor.tsx'
import { supabase } from '../supabase.ts'
import { Button, Confirm, Dialog, Notice } from '../ui.tsx'

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

export default function More({ store, email, onLogout }: ScreenProps) {
  const sb = supabase()
  const [pw, setPw] = useState(false)
  const [pwDone, setPwDone] = useState(false)
  const [scan, setScan] = useState<{ busy: boolean; unused: api.BucketFile[] | null; error: string; deleted: number | null }>({ busy: false, unused: null, error: '', deleted: null })
  const [resetDraft, setResetDraft] = useState(false)
  const [logout, setLogout] = useState(false)

  const findUnused = async () => {
    setScan({ busy: true, unused: null, error: '', deleted: null })
    try {
      await store.flush()
      const unused = await api.findUnusedPhotos(sb, api.menuPhotoPaths(store.draft!))
      setScan({ busy: false, unused, error: '', deleted: null })
    } catch (e) {
      setScan({ busy: false, unused: null, error: e instanceof Error ? e.message : String(e), deleted: null })
    }
  }
  const deleteUnused = async () => {
    if (!scan.unused) return
    setScan({ ...scan, busy: true })
    try {
      const n = await api.deletePhotos(sb, scan.unused.map((f) => f.path))
      setScan({ busy: false, unused: null, error: '', deleted: n })
    } catch (e) {
      setScan({ ...scan, busy: false, error: e instanceof Error ? e.message : String(e) })
    }
  }
  const same = store.published ? menusEqual(store.published.data, store.draft) : true

  return (
    <section className="screen">
      <div className="screen__head">
        <h1>Lainnya</h1>
      </div>

      <section className="card">
        <h2 className="card__title">Akun</h2>
        <p>
          Masuk sebagai <strong>{email}</strong>
        </p>
        {pwDone ? <Notice kind="success">Kata sandi baru sudah disimpan.</Notice> : null}
        <div className="row row--wrap">
          <Button kind="secondary" icon="key" onClick={() => setPw(true)}>
            Ganti kata sandi
          </Button>
          <Button kind="ghost" icon="logout" onClick={() => setLogout(true)}>
            Keluar
          </Button>
        </div>
      </section>

      <section className="card">
        <h2 className="card__title">Foto yang tidak terpakai</h2>
        <p className="card__hint">Foto lama yang tidak dipakai draf maupun versi mana pun di riwayat. Dibersihkan otomatis setiap terbit; foto yang baru diunggah (1 jam terakhir) selalu disimpan.</p>
        {scan.error ? <Notice kind="error">{scan.error}</Notice> : null}
        {scan.deleted !== null ? <Notice kind="success">{scan.deleted ? `${scan.deleted} foto dihapus.` : 'Tidak ada yang perlu dihapus.'}</Notice> : null}
        {scan.unused ? (
          scan.unused.length ? (
            <>
              <p>
                {scan.unused.length} foto ({kb(scan.unused.reduce((a, f) => a + f.size, 0))}) tidak terpakai.
              </p>
              <Button kind="danger" icon="trash" busy={scan.busy} onClick={deleteUnused}>
                Hapus {scan.unused.length} foto
              </Button>
            </>
          ) : (
            <p className="ok-line">Semua foto di penyimpanan masih terpakai.</p>
          )
        ) : (
          <Button kind="secondary" icon="broom" busy={scan.busy} onClick={findUnused}>
            Periksa foto
          </Button>
        )}
      </section>

      <section className="card">
        <h2 className="card__title">Draf</h2>
        <p className="card__hint">Membuang semua perubahan yang belum terbit, kembali ke menu yang sedang tayang{store.published ? ` (versi ${store.published.version})` : ''}.</p>
        <Button kind="secondary" icon="undo" disabled={!store.published || same} onClick={() => setResetDraft(true)}>
          {same ? 'Draf sama dengan yang tayang' : 'Buang perubahan draf'}
        </Button>
      </section>

      <section className="card">
        <h2 className="card__title">Cara tablet memperbarui menu</h2>
        <ul className="bullets">
          <li>Tablet memeriksa menu baru saat dinyalakan, setiap 30 menit, dan saat internet tersambung lagi.</li>
          <li>Menu baru dipakai setelah 2 menit tanpa sentuhan, jadi tamu yang sedang melihat menu tidak terganggu.</li>
          <li>Tanpa internet, tablet tetap memakai menu terakhir yang tersimpan.</li>
          <li>Status di tablet: tahan nama kedai selama 3 detik.</li>
        </ul>
      </section>

      {pw ? (
        <Dialog title="Ganti kata sandi" onClose={() => setPw(false)}>
          <NewPassword
            embedded
            onDone={() => {
              setPw(false)
              setPwDone(true)
            }}
          />
        </Dialog>
      ) : null}
      {resetDraft && store.published ? (
        <Confirm
          title="Buang perubahan draf?"
          confirmLabel="Buang perubahan"
          danger
          onClose={() => setResetDraft(false)}
          onConfirm={() => {
            const { branches: _b, ...menu } = store.published!.data
            store.replace(menu)
            setResetDraft(false)
          }}
        >
          <p>Draf kembali sama dengan versi {store.published.version}. Ini tidak bisa dibatalkan.</p>
        </Confirm>
      ) : null}
      {logout ? (
        <Confirm title="Keluar dari pengelola menu?" confirmLabel="Keluar" onClose={() => setLogout(false)} onConfirm={async () => (await store.flush(), onLogout())}>
          <p>Draf sudah tersimpan otomatis. Untuk masuk lagi perlu e-mail dan kata sandi.</p>
        </Confirm>
      ) : null}
    </section>
  )
}
