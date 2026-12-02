import { useCallback, useEffect, useState } from 'react'
import type { Menu } from '../../data/types.ts'
import ChangeList from '../ChangeList.tsx'
import * as api from '../lib/api.ts'
import { publishChecks } from '../lib/checks.ts'
import { diffMenus, menusEqual } from '../lib/diff.ts'
import { go, type ScreenProps } from '../Editor.tsx'
import { supabase } from '../supabase.ts'
import { Button, Confirm, Icon, Notice, formatDate } from '../ui.tsx'

const PAGE = 20

export default function History({ store }: ScreenProps) {
  const sb = supabase()
  const [rows, setRows] = useState<api.VersionRow[]>([])
  const [more, setMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const [action, setAction] = useState<{ kind: 'republish' | 'copy'; version: number } | null>(null)
  const [message, setMessage] = useState('')

  const load = useCallback(
    async (from = 0) => {
      setLoading(true)
      setError('')
      try {
        const page = await api.listVersions(sb, from, PAGE)
        setRows((r) => (from ? r.concat(page) : page))
        setMore(page.length === PAGE)
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e))
      }
      setLoading(false)
    },
    [sb],
  )
  useEffect(() => {
    load(0)
  }, [load])

  const live = store.published ? store.published.version : null

  return (
    <section className="screen">
      <div className="screen__head">
        <h1>Riwayat</h1>
      </div>
      <p className="muted">Setiap terbit menjadi versi baru. Versi lama bisa diterbitkan lagi kapan saja (tablet ikut kembali ke isi versi itu).</p>
      {message ? (
        <Notice kind="success" onClose={() => setMessage('')}>
          {message}
        </Notice>
      ) : null}
      {error ? <Notice kind="error">{error}</Notice> : null}

      <ul className="versions">
        {rows.map((r) => (
          <VersionCard
            key={r.version}
            row={r}
            live={live === r.version}
            open={open === r.version}
            onToggle={() => setOpen(open === r.version ? null : r.version)}
            onRepublish={() => setAction({ kind: 'republish', version: r.version })}
            onCopy={() => setAction({ kind: 'copy', version: r.version })}
            onNote={(note) => setRows((list) => list.map((x) => (x.version === r.version ? { ...x, note } : x)))}
            branches={store.branches}
          />
        ))}
      </ul>
      {loading ? (
        <p className="muted center">
          <span className="spinner" aria-hidden="true" /> Memuat…
        </p>
      ) : more ? (
        <Button kind="ghost" block onClick={() => load(rows.length)}>
          Muat versi sebelumnya
        </Button>
      ) : !rows.length ? (
        <p className="muted center">Belum ada versi yang terbit.</p>
      ) : null}

      {action ? (
        <ActionDialog
          action={action}
          store={store}
          onClose={() => setAction(null)}
          onDone={(msg) => {
            setAction(null)
            setMessage(msg)
            load(0)
          }}
        />
      ) : null}
    </section>
  )
}

function VersionCard(props: {
  row: api.VersionRow
  live: boolean
  open: boolean
  onToggle: () => void
  onRepublish: () => void
  onCopy: () => void
  onNote: (note: string | null) => void
  branches: api.Branch[]
}) {
  const { row, live, open } = props
  const sb = supabase()
  const [changes, setChanges] = useState<ReturnType<typeof diffMenus> | null>(null)
  const [editing, setEditing] = useState(false)
  const [note, setNote] = useState(row.note || '')
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!open || changes) return
    Promise.all([api.getVersion(sb, row.version), row.version > 1 ? api.getVersion(sb, row.version - 1).catch(() => null) : Promise.resolve(null)]).then(
      ([cur, prev]) => setChanges(diffMenus(prev, cur, props.branches)),
      (e) => setErr(e instanceof Error ? e.message : String(e)),
    )
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const saveNote = async () => {
    setErr('')
    try {
      await api.setNote(sb, row.version, note)
      props.onNote(note.trim() || null)
      setEditing(false)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <li className={`version${live ? ' is-live' : ''}`}>
      <div className="version__head">
        <span className="version__num">Versi {row.version}</span>
        {live ? <span className="chip chip--live">Tayang</span> : null}
        {!row.published ? <span className="chip chip--muted">Tidak aktif</span> : null}
        <span className="version__date">{formatDate(row.createdAt)}</span>
      </div>
      {editing ? (
        <div className="row">
          <input className="input" value={note} maxLength={120} aria-label="Catatan versi" onChange={(e) => setNote(e.target.value)} />
          <Button kind="primary" small icon="check" label="Simpan catatan" onClick={saveNote} />
        </div>
      ) : (
        <p className="version__note">
          {row.note || <span className="muted">Tanpa catatan</span>}
          <button type="button" className="icon-link" aria-label={`Ubah catatan versi ${row.version}`} onClick={() => setEditing(true)}>
            <Icon name="pencil" size={16} />
          </button>
        </p>
      )}
      {row.createdBy ? <p className="version__by muted small">oleh {row.createdBy}</p> : null}
      {err ? <Notice kind="error">{err}</Notice> : null}
      <div className="row row--wrap">
        <Button kind="ghost" small icon={open ? 'up' : 'down'} onClick={props.onToggle}>
          {open ? 'Tutup' : 'Perubahan'}
        </Button>
        {!live ? (
          <Button kind="secondary" small icon="undo" onClick={props.onRepublish}>
            Terbitkan lagi
          </Button>
        ) : null}
        <Button kind="ghost" small icon="copy" onClick={props.onCopy}>
          Salin ke draf
        </Button>
      </div>
      {open ? (
        <div className="version__changes">
          {changes ? <ChangeList changes={changes} empty="Isinya sama dengan versi sebelumnya." /> : !err ? <span className="spinner" aria-label="Memuat" /> : null}
        </div>
      ) : null}
    </li>
  )
}

function ActionDialog({ action, store, onClose, onDone }: { action: { kind: 'republish' | 'copy'; version: number }; store: ScreenProps['store']; onClose: () => void; onDone: (msg: string) => void }) {
  const sb = supabase()
  const [data, setData] = useState<Menu | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    api.getVersion(sb, action.version).then(setData, (e) => setError(e instanceof Error ? e.message : String(e)))
  }, [sb, action.version])

  const live = store.published
  const changes = data ? diffMenus(live ? live.data : null, data, store.branches) : null
  const checks = data ? publishChecks(data) : null

  const confirm = async () => {
    if (!data) return
    setBusy(true)
    setError('')
    try {
      if (action.kind === 'republish') {
        const v = await api.republish(sb, action.version)
        await store.refreshPublished()
        onDone(`Isi versi ${action.version} terbit lagi sebagai versi ${v}. Draf tidak berubah.`)
      } else {
        const { branches: _b, ...menu } = data
        store.replace(menu as Menu)
        onDone(`Draf sekarang berisi versi ${action.version}. Terbitkan jika sudah sesuai.`)
        go('produk')
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  if (action.kind === 'copy')
    return (
      <Confirm title={`Salin versi ${action.version} ke draf?`} confirmLabel="Salin ke draf" busy={busy || !data} onClose={onClose} onConfirm={confirm}>
        <p>Isi draf diganti dengan versi {action.version}. Perubahan draf yang belum terbit akan hilang. Tablet belum berubah sampai diterbitkan.</p>
        {error ? <Notice kind="error">{error}</Notice> : null}
      </Confirm>
    )
  return (
    <Confirm title={`Terbitkan lagi versi ${action.version}?`} confirmLabel="Ya, terbitkan lagi" busy={busy || !data || !!(checks && !checks.ok)} onClose={onClose} onConfirm={confirm}>
      <p>Isinya terbit sebagai versi baru, dan tablet kembali ke menu itu setelah 2 menit tanpa sentuhan. Draf tidak ikut berubah.</p>
      {checks && !checks.ok ? <Notice kind="error">Versi ini tidak lolos pemeriksaan ({checks.errors[0].text}), jadi tidak bisa diterbitkan lagi.</Notice> : null}
      {changes ? (
        <>
          <p className="card__title">Yang berubah di tablet:</p>
          <ChangeList changes={changes} empty={menusEqual(live ? live.data : null, data) ? 'Sama persis dengan menu yang sedang tayang.' : 'Tidak ada perubahan.'} />
        </>
      ) : !error ? (
        <span className="spinner" aria-label="Memuat" />
      ) : null}
      {error ? <Notice kind="error">{error}</Notice> : null}
    </Confirm>
  )
}
