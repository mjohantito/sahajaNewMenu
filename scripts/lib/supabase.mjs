// Shared helpers for the Supabase scripts (seed, backup, restore, supabase-test).
// The target project is read from ONE env file (default .env.local, or --env <file>), never
// from a mix, so a backup from one project can't be restored into the wrong one by accident.
// These scripts use the SECRET key: they run only on your computer, never in the browser.
import { createClient } from '@supabase/supabase-js'
import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

export const BUCKET = 'menu-images' // keep in sync with src/config.ts and the migrations

export function arg(name, fallback = undefined) {
  const i = process.argv.indexOf(name)
  return i !== -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback
}
export const flag = (name) => process.argv.includes(name)
export const positional = () => {
  const out = []
  for (let i = 2; i < process.argv.length; i++) {
    const a = process.argv[i]
    if (a.startsWith('--')) {
      if (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') && !BOOLEAN_FLAGS.has(a)) i++
      continue
    }
    out.push(a)
  }
  return out
}
const BOOLEAN_FLAGS = new Set(['--force', '--yes', '--skip-images', '--allow-remote'])

export function fail(msg) {
  console.error(`\nERROR: ${msg}`)
  process.exit(1)
}

/** Reads the target project from an env file; --url / --secret-key / --publishable-key override it. */
export function loadTarget(defaultFile = '.env.local') {
  const file = arg('--env', defaultFile)
  let env = {}
  if (existsSync(file)) env = parseEnv(readFileSync(file, 'utf8'))
  else if (!arg('--url')) fail(`${file} not found. Copy .env.example to ${file} and fill it in (see README, "Supabase backend").`)
  const url = String(arg('--url', env.VITE_SUPABASE_URL || '')).replace(/\/+$/, '')
  const secretKey = arg('--secret-key', env.SUPABASE_SECRET_KEY || '')
  const publishableKey = arg('--publishable-key', env.VITE_SUPABASE_PUBLISHABLE_KEY || '')
  if (!/^https?:\/\//.test(url)) fail(`VITE_SUPABASE_URL is missing or not a URL in ${file}`)
  if (!secretKey) fail(`SUPABASE_SECRET_KEY is missing in ${file} (Project Settings > API Keys > Secret keys)`)
  return { file, url, secretKey, publishableKey, ownerEmail: (env.OWNER_EMAIL || '').trim().toLowerCase() }
}

export const adminClient = (t) =>
  createClient(t.url, t.secretKey, { auth: { persistSession: false, autoRefreshToken: false } })

/** Stops with a clear message if the migrations have not been applied to this project. */
export async function requireSchema(db, t) {
  const { error } = await db.from('menu_versions').select('version', { head: true, count: 'exact' })
  if (error)
    fail(
      `${t.url} has no menu tables yet (${error.message}).\n` +
        'Apply the migrations first: supabase link --project-ref <ref> && supabase db push (see README).',
    )
}

export const contentType = (path) =>
  ({ webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml' })[
    String(path).split('.').pop().toLowerCase()
  ] || 'application/octet-stream'

/** Every file path in the bucket (recursive). */
export async function listAll(db, prefix = '') {
  const out = []
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.storage.from(BUCKET).list(prefix, { limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } })
    if (error) throw new Error(`list ${prefix || '/'}: ${error.message}`)
    for (const e of data) {
      const p = prefix ? `${prefix}/${e.name}` : e.name
      if (e.id === null) out.push(...(await listAll(db, p))) // folder
      else if (e.name !== '.emptyFolderPlaceholder') out.push(p)
    }
    if (data.length < 1000) return out
  }
}

/** All rows of a table, 100 at a time (menu versions can be large). */
export async function allRows(db, table, order) {
  const rows = []
  for (let from = 0; ; from += 100) {
    const { data, error } = await db.from(table).select('*').order(order).range(from, from + 99)
    if (error) throw new Error(`${table}: ${error.message}`)
    rows.push(...data)
    if (data.length < 100) return rows
  }
}

export async function upload(db, path, body) {
  const { error } = await db.storage
    .from(BUCKET)
    .upload(path, body, { contentType: contentType(path), upsert: true, cacheControl: '3600' })
  if (error) throw new Error(`upload ${path}: ${error.message}`)
}

/** Image paths used by a menu (image + thumb of every product). */
export const menuImagePaths = (menu) =>
  Array.from(new Set((menu.products || []).flatMap((p) => [p.image, p.thumb]).filter(Boolean)))

export const host = (url) => new URL(url).host
