// npm run backup [-- --env .env.local] [--out backups]
//
// Saves everything the menu CMS holds into backups/<project>-<date>/:
//   db.json     all menu versions (published or not), the admin draft, branches and the
//               owner allowlist (contains the owner's e-mail: backups/ is git-ignored)
//   storage/    every file in the "menu-images" bucket, at its path in the bucket
// Login accounts (passwords) are not exported; Supabase does not allow that. See README.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { adminClient, allRows, arg, BUCKET, fail, host, listAll, loadTarget, menuImagePaths, requireSchema } from './lib/supabase.mjs'

const t = loadTarget()
const db = adminClient(t)
await requireSchema(db, t)

const stamp = new Date().toISOString().replace(/[:T]/g, '-').replace(/\..+$/, '')
const dir = join(arg('--out', 'backups'), `${host(t.url).split('.')[0]}-${stamp}`)
console.log(`Backing up ${host(t.url)} to ${dir}/`)

const tables = {
  menu_versions: await allRows(db, 'menu_versions', 'version'),
  menu_draft: await allRows(db, 'menu_draft', 'id'),
  branches: await allRows(db, 'branches', 'slug'),
  admin_users: await allRows(db, 'admin_users', 'email'),
}
mkdirSync(dir, { recursive: true })
writeFileSync(
  join(dir, 'db.json'),
  JSON.stringify({ format: 1, exportedAt: new Date().toISOString(), source: host(t.url), bucket: BUCKET, tables }, null, 2),
)
for (const [name, rows] of Object.entries(tables)) console.log(`  ${name.padEnd(14)} ${rows.length} row(s)`)

const files = await listAll(db)
let bytes = 0
for (const path of files) {
  const { data, error } = await db.storage.from(BUCKET).download(path)
  if (error) fail(`download ${path}: ${error.message}`)
  const buf = Buffer.from(await data.arrayBuffer())
  bytes += buf.length
  const out = join(dir, 'storage', path)
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, buf)
}
console.log(`  storage        ${files.length} file(s), ${(bytes / 1024).toFixed(0)} KB`)

// Every image referenced by any version should be in the backup.
const have = new Set(files)
const missing = new Set()
for (const v of tables.menu_versions) for (const p of menuImagePaths(v.data)) if (!have.has(p)) missing.add(`${p} (v${v.version})`)
if (missing.size) console.log(`  warning: ${missing.size} referenced image(s) not in the bucket:\n    ${[...missing].join('\n    ')}`)

console.log(`\nDone: ${dir}`)
