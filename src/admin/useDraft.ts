// The draft being edited, saved automatically.
//   - every edit updates the screen at once and schedules a save 0.8 s later (edits made
//     while saving are saved right after);
//   - saving only succeeds if nobody else saved since (another phone/laptop): otherwise the
//     page asks whether to load their version or keep this one;
//   - failed saves (no internet) retry every 5 s; switching apps saves immediately;
//     closing the page with unsaved changes asks first.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Menu } from '../data/types.ts'
import * as api from './lib/api.ts'
import { supabase } from './supabase.ts'

export type SaveState = 'saved' | 'pending' | 'saving' | 'error' | 'conflict'

export type DraftStore = {
  loading: boolean
  loadError: string
  draft: Menu | null
  saveState: SaveState
  saveError: string
  conflictBy: string | null
  published: { version: number; data: Menu } | null
  branches: api.Branch[]
  edit: (fn: (m: Menu) => Menu) => void
  /** Saves now; resolves true when everything is saved. */
  flush: () => Promise<boolean>
  resolveConflict: (keep: 'theirs' | 'mine') => Promise<void>
  /** Replaces the whole draft (e.g. "Salin ke draf" from the history). */
  replace: (m: Menu) => void
  refreshPublished: () => Promise<void>
  reload: () => void
}

const EMPTY: Menu = { categories: [{ id: 'kopi', label: 'Kopi' }], products: [] }
const SAVE_DELAY = 800
const RETRY_DELAY = 5000

export function useDraft(): DraftStore {
  const sb = supabase()
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [draft, setDraft] = useState<Menu | null>(null)
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [saveError, setSaveError] = useState('')
  const [conflictBy, setConflictBy] = useState<string | null>(null)
  const [published, setPublished] = useState<DraftStore['published']>(null)
  const [branches, setBranches] = useState<api.Branch[]>([])
  const [loadKey, setLoadKey] = useState(0)

  const latest = useRef<Menu | null>(null)
  const base = useRef('')
  const dirty = useRef(false)
  const saving = useRef<Promise<boolean> | null>(null)
  const timer = useRef(0)
  const conflict = useRef(false)

  // ---- load
  useEffect(() => {
    let alive = true
    setLoading(true)
    setLoadError('')
    Promise.all([api.loadDraft(sb), api.latestPublished(sb), api.listBranches(sb)])
      .then(async ([d, pub, br]) => {
        const draftRow = d || (await api.createDraft(sb, pub ? pub.data : EMPTY))
        if (!alive) return
        latest.current = draftRow.data
        base.current = draftRow.updatedAt
        dirty.current = false
        conflict.current = false
        setDraft(draftRow.data)
        setPublished(pub)
        setBranches(br)
        setSaveState('saved')
        setLoading(false)
      })
      .catch((e) => {
        if (!alive) return
        setLoadError(e instanceof Error ? e.message : String(e))
        setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [sb, loadKey])

  const save = useCallback((): Promise<boolean> => {
    window.clearTimeout(timer.current)
    if (conflict.current) return Promise.resolve(false)
    if (saving.current) return saving.current.then(() => (dirty.current ? save() : !conflict.current))
    if (!dirty.current || !latest.current) return Promise.resolve(true)
    const data = latest.current
    dirty.current = false
    setSaveState('saving')
    const run = api
      .saveDraft(sb, data, base.current)
      .then((res) => {
        if (res.ok) {
          base.current = res.updatedAt
          setSaveError('')
          if (dirty.current) {
            setSaveState('pending')
            timer.current = window.setTimeout(save, SAVE_DELAY)
          } else setSaveState('saved')
          return true
        }
        dirty.current = true
        conflict.current = true
        setConflictBy(res.conflict.updatedBy)
        setSaveState('conflict')
        return false
      })
      .catch((e) => {
        dirty.current = true
        setSaveError(e instanceof Error ? e.message : String(e))
        setSaveState('error')
        timer.current = window.setTimeout(save, RETRY_DELAY)
        return false
      })
      .then((ok) => {
        saving.current = null
        return ok
      })
    saving.current = run
    return run
  }, [sb])

  const schedule = useCallback(() => {
    dirty.current = true
    if (conflict.current) return
    setSaveState((s) => (s === 'saving' ? s : 'pending'))
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(save, SAVE_DELAY)
  }, [save])

  const edit = useCallback(
    (fn: (m: Menu) => Menu) => {
      if (!latest.current) return
      const next = fn(latest.current)
      if (next === latest.current) return
      latest.current = next
      setDraft(next)
      schedule()
    },
    [schedule],
  )

  const replace = useCallback(
    (m: Menu) => {
      latest.current = m
      setDraft(m)
      schedule()
    },
    [schedule],
  )

  const resolveConflict = useCallback(
    async (keep: 'theirs' | 'mine') => {
      if (keep === 'theirs') {
        conflict.current = false
        dirty.current = false
        setConflictBy(null)
        setLoadKey((k) => k + 1)
        return
      }
      if (!latest.current) return
      setSaveState('saving')
      try {
        const res = await api.saveDraft(sb, latest.current, base.current, true)
        if (res.ok) base.current = res.updatedAt
        conflict.current = false
        dirty.current = false
        setConflictBy(null)
        setSaveState('saved')
      } catch (e) {
        setSaveError(e instanceof Error ? e.message : String(e))
        setSaveState('conflict')
      }
    },
    [sb],
  )

  const refreshPublished = useCallback(async () => {
    setPublished(await api.latestPublished(sb))
  }, [sb])

  // Save right away when the page is hidden (switching apps on a phone); warn on close.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden' && dirty.current) save()
    }
    const onUnload = (e: BeforeUnloadEvent) => {
      if (dirty.current || saving.current) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('beforeunload', onUnload)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('beforeunload', onUnload)
      window.clearTimeout(timer.current)
    }
  }, [save])

  return {
    loading,
    loadError,
    draft,
    saveState,
    saveError,
    conflictBy,
    published,
    branches,
    edit,
    flush: save,
    resolveConflict,
    replace,
    refreshPublished,
    reload: () => setLoadKey((k) => k + 1),
  }
}
