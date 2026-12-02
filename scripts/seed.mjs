// npm run seed [-- --env .env.local] [--branches "cabang-satu:Cabang Satu,cabang-dua:Cabang Dua"] [--force]
//
// First fill of a NEW Supabase project from the bundled menu:
//   1. validates src/data/menu.json (same rules as npm run validate),
//   2. uploads every image it uses from public/ to the "menu-images" bucket, at the same
//      relative path (images/x.webp -> menu-images/images/x.webp), so the data is unchanged,
//   3. publishes it as version 1 and makes it the admin draft,
//   4. adds the branches given with --branches, and allowlists OWNER_EMAIL from the env file.
// Safe to re-run: images are overwritten; versions and the draft are only written when the
// project has none, unless --force (which publishes menu.json as a NEW version).
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { formatIssue, validateMenu } from '../src/data/validate.ts'
import { adminClient, arg, fail, flag, host, loadTarget, menuImagePaths, requireSchema, upload } from './lib/supabase.mjs'

const t = loadTarget()
const menuFile = arg('--menu', 'src/data/menu.json')
const menu = JSON.parse(readFileSync(menuFile, 'utf8'))
const res = validateMenu(menu, { imageExists: (p) => existsSync(join('public', p)) })
if (!res.ok) fail(`${menuFile} has errors:\n  ${res.errors.map((e) => formatIssue(e, 'en')).join('\n  ')}`)

const db = adminClient(t)
await requireSchema(db, t)
console.log(`Seeding ${host(t.url)} from ${menuFile} (${res.productCount} products)`)

// 1. images
const paths = menuImagePaths(menu)
for (const p of paths) await upload(db, p, readFileSync(join('public', p)))
console.log(`  images     ${paths.length} uploaded to menu-images/`)

// 2. version 1 + draft
const { count } = await db.from('menu_versions').select('version', { head: true, count: 'exact' })
if (count && !flag('--force')) {
  console.log(`  versions   ${count} already exist: nothing published (use --force to publish menu.json as a new version)`)
} else {
  const { data: last } = await db.from('menu_versions').select('version').order('version', { ascending: false }).limit(1)
  const version = last && last.length ? last[0].version + 1 : 1
  const { error } = await db.from('menu_versions').insert({ version, data: menu, published: true, note: 'Dari menu.json (seed)', created_by: 'seed' })
  if (error) fail(`publish: ${error.message}`)
  console.log(`  versions   published menu.json as version ${version}`)
}
const { data: draft } = await db.from('menu_draft').select('id').eq('id', 1)
if (draft && draft.length && !flag('--force')) console.log('  draft      already exists: kept')
else {
  const { error } = await db.from('menu_draft').upsert({ id: 1, data: menu, updated_by: 'seed' })
  if (error) fail(`draft: ${error.message}`)
  console.log('  draft      set to menu.json')
}

// 3. branches
const branches = arg('--branches')
if (branches) {
  const rows = branches.split(',').map((b, i) => {
    const [slug, ...label] = b.split(':')
    return { slug: slug.trim(), label: (label.join(':') || slug).trim(), sort: i }
  })
  const { error } = await db.from('branches').upsert(rows)
  if (error) fail(`branches: ${error.message}`)
  console.log(`  branches   ${rows.map((r) => r.slug).join(', ')}`)
}

// 4. owner allowlist
if (t.ownerEmail) {
  const { error } = await db.from('admin_users').upsert({ email: t.ownerEmail })
  if (error) fail(`admin_users: ${error.message}`)
  console.log('  owner      OWNER_EMAIL allowlisted')
} else console.log('  owner      OWNER_EMAIL not set in the env file: no one can edit yet')

console.log('\nDone.')
