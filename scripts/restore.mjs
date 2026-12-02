// npm run restore -- <backup folder> [--env .env.client] [--force] [--skip-images]
//   or: npm run restore -- <backup folder> --url https://<ref>.supabase.co --secret-key sb_secret_... [--publishable-key sb_publishable_...]
//
// Imports a folder made by `npm run backup` into another Supabase project (whose migrations
// are already applied): bucket files, branches, owner allowlist, every menu version (same
// numbers) and the draft. Refuses to write into a project that already has menu versions, or
// into the project the backup came from, unless --force (rows are then upserted by key).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { adminClient, BUCKET, fail, flag, host, loadTarget, menuImagePaths, positional, requireSchema, upload } from './lib/supabase.mjs'

const dir = positional()[0]
if (!dir || !existsSync(join(dir, 'db.json'))) fail('usage: npm run restore -- backups/<folder> [--env .env.client] [--force]')
const backup = JSON.parse(readFileSync(join(dir, 'db.json'), 'utf8'))
if (backup.format !== 1) fail(`unknown backup format ${backup.format}`)
const { menu_versions: versions, menu_draft: draft, branches, admin_users: owners } = backup.tables

const t = loadTarget()
const db = adminClient(t)
await requireSchema(db, t)
console.log(`Restoring ${dir} (from ${backup.source}, ${backup.exportedAt}) into ${host(t.url)}`)

if (host(t.url) === backup.source && !flag('--force')) fail('the target is the project this backup came from. Use --force to restore into it anyway.')
const { count } = await db.from('menu_versions').select('version', { head: true, count: 'exact' })
if (count && !flag('--force')) fail(`${host(t.url)} already has ${count} menu version(s). Use --force to merge the backup into it.`)

// 1. bucket files (before the data that points at them)
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]))
const storageDir = join(dir, 'storage')
const files = existsSync(storageDir) ? walk(storageDir) : []
if (flag('--skip-images')) console.log('  storage        skipped (--skip-images)')
else {
  for (const f of files) await upload(db, relative(storageDir, f).split(sep).join('/'), readFileSync(f))
  console.log(`  storage        ${files.length} file(s) uploaded to ${BUCKET}/`)
}

// 2. rows
const put = async (table, rows, onConflict, batch = 20) => {
  for (let i = 0; i < rows.length; i += batch) {
    const { error } = await db.from(table).upsert(rows.slice(i, i + batch), { onConflict })
    if (error) fail(`${table}: ${error.message}`)
  }
  console.log(`  ${table.padEnd(14)} ${rows.length} row(s)`)
}
await put('branches', branches, 'slug')
await put('admin_users', owners, 'email')
await put('menu_versions', versions, 'version')
await put('menu_draft', draft, 'id')

// 3. checks: what a tablet will see, using the publishable key if one was given
const latest = versions.filter((v) => v.published).sort((a, b) => b.version - a.version)[0]
if (latest && t.publishableKey) {
  const res = await fetch(`${t.url}/rest/v1/menu_versions?select=version&published=eq.true&order=version.desc&limit=1`, {
    headers: { apikey: t.publishableKey },
  })
  const rows = res.ok ? await res.json() : []
  const ok = rows.length && rows[0].version === latest.version
  console.log(`  check          publishable key reads version ${rows.length ? rows[0].version : '-'} ${ok ? '(ok)' : `(expected ${latest.version})`}`)
  const missing = []
  for (const p of menuImagePaths(latest.data)) {
    const r = await fetch(`${t.url}/storage/v1/object/public/${BUCKET}/${p}`, { method: 'HEAD' })
    if (!r.ok) missing.push(`${p} (${r.status})`)
  }
  console.log(`  check          ${missing.length ? `MISSING images: ${missing.join(', ')}` : `all ${menuImagePaths(latest.data).length} images of version ${latest.version} are public`}`)
  if (!ok || missing.length) process.exitCode = 1
}
if (!owners.length) console.log('  note           the backup has no owner e-mail: add one (README) before logging in to /admin')
console.log('\nDone. Next: create the owner login in the new project (README, "Moving to another Supabase project").')
