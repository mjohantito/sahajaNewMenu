// Everything the admin page reads from and writes to Supabase. Takes the client as a
// parameter, so the Node tests (scripts/supabase-test.mjs) run this exact code against the
// local stack. Row-level security (supabase/migrations) is what really protects the data;
// nothing here is trusted by the server.
// Plain TypeScript with erasable syntax only.
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Menu } from '../../data/types.ts'

export const BUCKET = 'menu-images' // keep in sync with src/config.ts and the migrations

export type Draft = { data: Menu; updatedAt: string; updatedBy: string | null }
export type VersionRow = { version: number; published: boolean; note: string | null; createdAt: string; createdBy: string | null }
export type Branch = { slug: string; label: string }
export type BucketFile = { path: string; size: number; createdAt: string | null }
export type SaveResult = { ok: true; updatedAt: string } | { ok: false; conflict: { updatedAt: string; updatedBy: string | null } }

/** Turns a Supabase error into a thrown Error with a readable message. */
function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`)
  if (res.data === null) throw new Error(`${what}: jawaban kosong dari server`)
  return res.data
}

export async function isOwner(sb: SupabaseClient): Promise<boolean> {
  const { data, error } = await sb.rpc('is_owner')
  if (error) throw new Error(`is_owner: ${error.message}`)
  return data === true
}

// ------------------------------------------------------------------ draft

export async function loadDraft(sb: SupabaseClient): Promise<Draft | null> {
  const rows = must(await sb.from('menu_draft').select('data,updated_at,updated_by').eq('id', 1), 'draf')
  if (!rows || !rows.length) return null
  return { data: rows[0].data as Menu, updatedAt: rows[0].updated_at, updatedBy: rows[0].updated_by }
}

export async function createDraft(sb: SupabaseClient, data: Menu): Promise<Draft> {
  const rows = must(await sb.from('menu_draft').insert({ id: 1, data }).select('data,updated_at,updated_by'), 'membuat draf')
  return { data: rows[0].data as Menu, updatedAt: rows[0].updated_at, updatedBy: rows[0].updated_by }
}

/**
 * Saves the draft only if nobody else saved it since `baseUpdatedAt` (another phone or
 * laptop). Otherwise returns the conflict so the page can ask what to do.
 * `force` overwrites whatever is there.
 */
export async function saveDraft(sb: SupabaseClient, data: Menu, baseUpdatedAt: string, force = false): Promise<SaveResult> {
  let query = sb.from('menu_draft').update({ data }).eq('id', 1)
  if (!force) query = query.eq('updated_at', baseUpdatedAt)
  const rows = must(await query.select('updated_at'), 'menyimpan draf')
  if (rows && rows.length) return { ok: true, updatedAt: rows[0].updated_at }
  const now = must(await sb.from('menu_draft').select('updated_at,updated_by').eq('id', 1), 'memeriksa draf')
  if (!now.length) throw new Error('menyimpan draf: draf tidak ditemukan')
  return { ok: false, conflict: { updatedAt: now[0].updated_at, updatedBy: now[0].updated_by } }
}

// ------------------------------------------------------------------ versions

export async function latestPublished(sb: SupabaseClient): Promise<{ version: number; data: Menu } | null> {
  const rows = must(
    await sb.from('menu_versions').select('version,data').eq('published', true).order('version', { ascending: false }).limit(1),
    'versi terbit',
  )
  return rows && rows.length ? { version: rows[0].version, data: rows[0].data as Menu } : null
}

export async function listVersions(sb: SupabaseClient, from = 0, count = 20): Promise<VersionRow[]> {
  const rows = must(
    await sb
      .from('menu_versions')
      .select('version,published,note,created_at,created_by')
      .order('version', { ascending: false })
      .range(from, from + count - 1),
    'riwayat',
  )
  return rows.map((r: any) => ({ version: r.version, published: r.published, note: r.note, createdAt: r.created_at, createdBy: r.created_by }))
}

export async function getVersion(sb: SupabaseClient, version: number): Promise<Menu> {
  const rows = must(await sb.from('menu_versions').select('data').eq('version', version), `versi ${version}`)
  if (!rows.length) throw new Error(`versi ${version} tidak ditemukan`)
  return rows[0].data as Menu
}

/** Publishes `menu` as the next version number (server side: publish_menu, owner only). */
export async function publish(sb: SupabaseClient, menu: Menu, note: string | null): Promise<number> {
  const { data, error } = await sb.rpc('publish_menu', { menu, note: note && note.trim() ? note.trim() : null })
  if (error) throw new Error(`menerbitkan: ${error.message}`)
  return data as number
}

/** Rollback = the data of an older version, published again as a NEW version number. */
export async function republish(sb: SupabaseClient, version: number, note?: string | null): Promise<number> {
  const data = await getVersion(sb, version)
  return publish(sb, data, note && note.trim() ? note : `Kembali ke versi ${version}`)
}

export async function setNote(sb: SupabaseClient, version: number, note: string): Promise<void> {
  must(await sb.from('menu_versions').update({ note: note.trim() || null }).eq('version', version).select('version'), 'catatan')
}

// ------------------------------------------------------------------ branches

export async function listBranches(sb: SupabaseClient): Promise<Branch[]> {
  const rows = must(await sb.from('branches').select('slug,label').order('sort').order('slug'), 'cabang')
  return rows as Branch[]
}

// ------------------------------------------------------------------ photos

export async function uploadPhoto(sb: SupabaseClient, path: string, body: Blob | Uint8Array, contentType = 'image/webp') {
  // Names contain a content hash, so a file never changes: cache it for a year everywhere.
  const { error } = await sb.storage.from(BUCKET).upload(path, body, { contentType, upsert: true, cacheControl: '31536000' })
  if (error) throw new Error(`mengunggah foto: ${error.message}`)
}

/** Every file in the photo bucket (recursive), with size and upload time. */
export async function listPhotos(sb: SupabaseClient, prefix = ''): Promise<BucketFile[]> {
  const out: BucketFile[] = []
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await sb.storage.from(BUCKET).list(prefix, { limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } })
    if (error) throw new Error(`daftar foto: ${error.message}`)
    for (const e of data) {
      const path = prefix ? `${prefix}/${e.name}` : e.name
      if (e.id === null) out.push(...(await listPhotos(sb, path)))
      else if (e.name !== '.emptyFolderPlaceholder')
        out.push({ path, size: (e.metadata && (e.metadata as any).size) || 0, createdAt: e.created_at || null })
    }
    if (data.length < 1000) return out
  }
}

/** Photo paths used by the saved draft or ANY version in the history (server side). */
export async function usedPhotoPaths(sb: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await sb.rpc('menu_image_paths')
  if (error) throw new Error(`foto terpakai: ${error.message}`)
  return new Set((data as unknown[]).map((r) => (typeof r === 'string' ? r : String((r as any).menu_image_paths))))
}

/** Image paths in a menu (image + thumb of every product). */
export const menuPhotoPaths = (menu: Menu) => {
  const set = new Set<string>()
  for (const p of menu.products || []) {
    if (p.image) set.add(p.image)
    if (p.thumb) set.add(p.thumb)
  }
  return set
}

/** Files uploaded less than this long ago are never cleaned up (an upload may still be in use). */
export const CLEANUP_GRACE_MS = 60 * 60 * 1000

/**
 * Bucket files that no version and no draft uses anymore. `extraUsed` = paths in the
 * draft on screen that may not be saved yet. Recent uploads are kept (grace period).
 */
export async function findUnusedPhotos(sb: SupabaseClient, extraUsed: Set<string> = new Set(), now = Date.now()): Promise<BucketFile[]> {
  const [files, used] = await Promise.all([listPhotos(sb), usedPhotoPaths(sb)])
  return files.filter((f) => {
    if (used.has(f.path) || extraUsed.has(f.path)) return false
    const at = f.createdAt ? Date.parse(f.createdAt) : NaN
    return !(at > now - CLEANUP_GRACE_MS)
  })
}

export async function deletePhotos(sb: SupabaseClient, paths: string[]): Promise<number> {
  let n = 0
  for (let i = 0; i < paths.length; i += 100) {
    const chunk = paths.slice(i, i + 100)
    const { data, error } = await sb.storage.from(BUCKET).remove(chunk)
    if (error) throw new Error(`menghapus foto: ${error.message}`)
    n += data ? data.length : 0
  }
  return n
}
