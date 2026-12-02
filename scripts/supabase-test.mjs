// Backend test against the LOCAL Supabase stack only (supabase start). Never touches a
// hosted project. Usage:  node scripts/supabase-test.mjs [--no-browser]
//   1. resets the local database (applies supabase/migrations from scratch),
//   2. npm run seed (menu.json -> version 1, images -> bucket, owner allowlist, branches),
//   3. row-level security as: anonymous (tablet), a logged-in NON-owner, the owner,
//   4. npm run backup -> wipe (db reset) -> npm run restore, then compares everything,
//   5. the tablet app (Vite dev server on :5174 with the local keys) syncs from Supabase.
import { createClient } from '@supabase/supabase-js'
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const problems = []
const check = (ok, msg) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`)
  if (!ok) problems.push(msg)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const sh = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts })
const shOk = (cmd, args) => {
  try {
    return { ok: true, out: sh(cmd, args) }
  } catch (e) {
    return { ok: false, out: `${e.stdout || ''}${e.stderr || ''}` }
  }
}

// ---------- local stack credentials
const st = Object.fromEntries(
  sh('supabase', ['status', '-o', 'env'])
    .split('\n')
    .map((l) => /^([A-Z_]+)="?(.*?)"?$/.exec(l.trim()))
    .filter(Boolean)
    .map((m) => [m[1], m[2]]),
)
const url = st.API_URL
const publishable = st.PUBLISHABLE_KEY || st.ANON_KEY
const secret = st.SECRET_KEY || st.SERVICE_ROLE_KEY
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url || '')) {
  console.error('Local Supabase is not running (or not local). Run: supabase start')
  process.exit(1)
}
console.log(`Local stack ${url}`)
const work = mkdtempSync(join(tmpdir(), 'kb-supa-'))
const envFile = join(work, '.env.test')
const OWNER = 'owner@example.test'
const INTRUDER = 'intruder@example.test'
const PASSWORD = 'test-password-123'
writeFileSync(envFile, `VITE_SUPABASE_URL=${url}\nVITE_SUPABASE_PUBLISHABLE_KEY=${publishable}\nSUPABASE_SECRET_KEY=${secret}\nOWNER_EMAIL=${OWNER.toUpperCase()}\n`)

const opts = { auth: { persistSession: false, autoRefreshToken: false } }
const admin = createClient(url, secret, opts)

async function resetDb() {
  sh('supabase', ['db', 'reset', '--local', '--no-seed'], { stdio: ['ignore', 'pipe', 'pipe'] })
  for (let i = 0; i < 40; i++) {
    const { error } = await admin.from('menu_versions').select('version', { head: true })
    if (!error) return
    await sleep(500)
  }
}
async function makeUser(email) {
  const { data: list } = await admin.auth.admin.listUsers()
  for (const u of list.users) if (u.email === email) await admin.auth.admin.deleteUser(u.id)
  const { error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true })
  if (error) throw error
  const c = createClient(url, publishable, opts)
  const { error: e2 } = await c.auth.signInWithPassword({ email, password: PASSWORD })
  if (e2) throw e2
  return c
}
const denied = (r) => !!r.error
const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4a00000000049454e44ae426082', 'hex')

// ======================================================================================
console.log('\n# 1. migrations from scratch + seed')
await resetDb()
check(true, 'supabase db reset applied the migrations')
let r = shOk('node', ['scripts/seed.mjs', '--env', envFile, '--branches', 'cabang-satu:Cabang Satu,cabang-dua:Cabang Dua'])
console.log(r.out.trim().replace(/^/gm, '      '))
check(r.ok, 'npm run seed succeeded')
const { data: v1 } = await admin.from('menu_versions').select('version,published,data').order('version')
check(v1.length === 1 && v1[0].version === 1 && v1[0].published, 'version 1 published from menu.json')
check(!JSON.stringify(v1[0].data).includes('supabase') && v1[0].data.products[0].image === 'images/es-kopi-susu.svg', 'data keeps relative image paths')
r = shOk('node', ['scripts/seed.mjs', '--env', envFile])
check(r.ok && /already exist/.test(r.out), 're-running seed does not publish again')
const { data: allow } = await admin.from('admin_users').select('email')
check(allow.length === 1 && allow[0].email === OWNER, `OWNER_EMAIL allowlisted in lowercase (${allow.map((a) => a.email)})`)
await admin.from('menu_versions').insert({ version: 2, data: v1[0].data, published: false, note: 'unpublished test' })

// ======================================================================================
console.log('\n# 2. anonymous (tablet, publishable key)')
const anon = createClient(url, publishable, opts)
let q = await anon.from('menu_versions').select('version').order('version')
check(!q.error && q.data.map((x) => x.version).join() === '1', `reads published versions only (${q.error ? q.error.message : q.data.map((x) => x.version)})`)
check(denied(await anon.from('menu_versions').insert({ version: 50, data: v1[0].data })), 'cannot insert a version')
check(denied(await anon.rpc('publish_menu', { menu: v1[0].data })), 'cannot call publish_menu')
q = await anon.from('menu_versions').update({ published: false }).eq('version', 1).select()
check(denied(q) || q.data.length === 0, 'cannot unpublish')
q = await anon.from('menu_draft').select('*')
check(denied(q) || q.data.length === 0, 'cannot read the draft')
check(denied(await anon.from('admin_users').select('*')), 'cannot read the owner allowlist')
q = await anon.from('branches').select('slug').order('sort')
check(!q.error && q.data.map((b) => b.slug).join() === 'cabang-satu,cabang-dua', 'reads branches')
check(denied(await anon.from('branches').insert({ slug: 'x', label: 'X' })), 'cannot add a branch')
check(denied(await anon.storage.from('menu-images').upload('images/hack.png', png, { contentType: 'image/png' })), 'cannot upload images')
let res = await fetch(`${url}/storage/v1/object/public/menu-images/images/es-kopi-susu.svg`)
check(res.ok && /image\/svg/.test(res.headers.get('content-type') || ''), `public image URL works (${res.status})`)
res = await fetch(`${url}/rest/v1/menu_versions?select=version&published=eq.true&order=version.desc&limit=1`, { headers: { apikey: publishable } })
check(res.ok && (await res.json())[0].version === 1, 'tablet query (apikey header only) returns the latest published version')
const su = await anon.auth.signUp({ email: 'stranger@example.test', password: PASSWORD })
check(!!su.error, `public sign-up disabled (${su.error && su.error.message})`)
check((await anon.rpc('is_owner')).data === false, 'is_owner() = false')

// ======================================================================================
console.log('\n# 3. logged-in user who is NOT the owner')
const intr = await makeUser(INTRUDER)
check((await intr.rpc('is_owner')).data === false, 'is_owner() = false')
check(denied(await intr.rpc('publish_menu', { menu: v1[0].data })), 'cannot publish')
check(denied(await intr.from('menu_versions').insert({ version: 51, data: v1[0].data })), 'cannot insert a version')
q = await intr.from('menu_versions').select('version')
check(!q.error && q.data.length === 1, 'sees published versions only')
q = await intr.from('menu_draft').select('*')
check(!q.error && q.data.length === 0, 'cannot read the draft')
check(denied(await intr.from('menu_draft').upsert({ id: 1, data: {} })), 'cannot overwrite the draft')
q = await intr.from('menu_versions').update({ published: false }).eq('version', 1).select()
check(denied(q) || q.data.length === 0, 'cannot unpublish')
check(denied(await intr.storage.from('menu-images').upload('images/hack.png', png, { contentType: 'image/png' })), 'cannot upload images')
check(denied(await intr.from('branches').insert({ slug: 'x', label: 'X' })), 'cannot add a branch')

// ======================================================================================
console.log('\n# 4. the owner')
const own = await makeUser(OWNER)
check((await own.rpc('is_owner')).data === true, 'is_owner() = true')
q = await own.from('menu_draft').select('*')
check(!q.error && q.data.length === 1, 'reads the draft')
const draft2 = { ...q.data[0].data, products: q.data[0].data.products.map((p, i) => (i ? p : { ...p, name: 'Es Kopi Susu Draf' })) }
q = await own.from('menu_draft').update({ data: draft2 }).eq('id', 1).select('updated_by')
check(!q.error && q.data[0].updated_by === OWNER, `saves the draft (updated_by ${q.data && q.data[0] && q.data[0].updated_by})`)
q = await own.rpc('publish_menu', { menu: draft2, note: 'uji' })
check(!q.error && q.data === 3, `publish_menu -> version ${q.data} ${q.error ? q.error.message : ''}`)
const par = await Promise.all([1, 2, 3, 4].map(() => own.rpc('publish_menu', { menu: draft2 })))
const nums = par.map((x) => x.data).sort()
check(nums.join() === '4,5,6,7', `4 parallel publishes get distinct numbers (${nums})`)
check(denied(await own.rpc('publish_menu', { menu: { products: 'x' } })), 'publish rejects data without categories/products lists')
q = await own.from('menu_versions').select('version').order('version')
check(q.data.length === 7, 'sees unpublished versions too (history)')
q = await own.from('menu_versions').update({ published: false }).eq('version', 7).select('version')
check(!q.error && q.data.length === 1, 'can unpublish a version')
res = await fetch(`${url}/rest/v1/menu_versions?select=version&published=eq.true&order=version.desc&limit=1`, { headers: { apikey: publishable } })
check((await res.json())[0].version === 6, 'tablets then get the newest still-published version (6)')
check(denied(await own.from('menu_versions').update({ data: {} }).eq('version', 3)), 'cannot rewrite a published version (history is immutable)')
await own.from('menu_versions').delete().eq('version', 3)
const { count: still } = await admin.from('menu_versions').select('version', { count: 'exact', head: true })
check(still === 7, 'cannot delete history')
q = await own.storage.from('menu-images').upload('images/test-hero.png', png, { contentType: 'image/png', upsert: true })
check(!q.error, `uploads an image ${q.error ? q.error.message : ''}`)
check(!(await own.storage.from('menu-images').remove(['images/test-hero.png'])).error, 'deletes an image')
check(denied(await own.storage.from('menu-images').upload('images/x.txt', Buffer.from('hi'), { contentType: 'text/plain' })), 'bucket refuses non-image files')
q = await own.from('branches').insert({ slug: 'cabang-tiga', label: 'Cabang Tiga' })
check(!q.error && !(await own.from('branches').delete().eq('slug', 'cabang-tiga')).error, 'manages branches')
check(denied(await own.from('admin_users').select('*')), 'allowlist not reachable through the API, even for the owner')

// ======================================================================================
console.log('\n# 5. backup -> wipe -> restore')
const bdir = join(work, 'backups')
r = shOk('node', ['scripts/backup.mjs', '--env', envFile, '--out', bdir])
console.log(r.out.trim().replace(/^/gm, '      '))
check(r.ok, 'npm run backup succeeded')
const folder = join(bdir, readdirSync(bdir)[0])
const before = {
  versions: (await admin.from('menu_versions').select('*').order('version')).data,
  draft: (await admin.from('menu_draft').select('data')).data,
  branches: (await admin.from('branches').select('slug,label,sort').order('slug')).data,
  files: (await admin.storage.from('menu-images').list('images', { limit: 1000 })).data.length,
}
await resetDb()
r = shOk('node', ['scripts/restore.mjs', folder, '--env', envFile])
check(!r.ok && /came from/.test(r.out), 'restore refuses the source project without --force')
r = shOk('node', ['scripts/restore.mjs', folder, '--env', envFile, '--force'])
console.log(r.out.trim().replace(/^/gm, '      '))
check(r.ok, 'npm run restore succeeded (checks with the publishable key passed)')
const after = {
  versions: (await admin.from('menu_versions').select('*').order('version')).data,
  draft: (await admin.from('menu_draft').select('data')).data,
  branches: (await admin.from('branches').select('slug,label,sort').order('slug')).data,
  files: (await admin.storage.from('menu-images').list('images', { limit: 1000 })).data.length,
}
check(JSON.stringify(after.versions) === JSON.stringify(before.versions), `all ${after.versions.length} versions identical (numbers, data, published, dates)`)
check(JSON.stringify(after.draft) === JSON.stringify(before.draft), 'draft identical')
check(JSON.stringify(after.branches) === JSON.stringify(before.branches), 'branches identical')
check(after.files === before.files && after.files > 0, `bucket files restored (${after.files})`)
r = shOk('node', ['scripts/restore.mjs', folder, '--env', envFile])
check(!r.ok, 'a second restore without --force is refused')
const own2 = await makeUser(OWNER) // logins are not part of a backup: recreated, as in the README
check((await own2.rpc('is_owner')).data === true, 'recreated owner login is allowlisted again by the restored e-mail')

// ======================================================================================
if (!process.argv.includes('--no-browser')) {
  console.log('\n# 6. tablet app syncing from local Supabase')
  const { chromium } = await import('playwright-core')
  // A second dev server next to `npm run dev`, with the local keys (--bypass-lock: Vite allows
  // only one dev server per project by default).
  const vite = spawn('npx', ['vite', '--port', '5174', '--strictPort', '--bypass-lock'], {
    env: { ...process.env, VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: publishable },
    stdio: 'ignore',
  })
  try {
    let up = false
    for (let i = 0; i < 80 && !up; i++) {
      up = await fetch('http://localhost:5174/').then((x) => x.ok, () => false)
      if (!up) await sleep(250)
    }
    if (!up) throw new Error('the Vite dev server on :5174 did not start')
    const browser = await chromium.launch({ channel: 'chrome' })
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
    await page.goto('http://localhost:5174/?idle=3')
    await page.waitForSelector('.slide.is-active .slide__name')
    let s
    for (let i = 0; i < 60; i++) {
      s = await page.evaluate(() => window.__kbSync.status())
      if (s.pendingVersion !== null || s.state === 'gagal' || s.state === 'ditolak') break
      await sleep(200)
    }
    check(s.remote === 'supabase' && s.pendingVersion === 6, `downloads the latest published version (${s.state}: ${s.detail})`)
    await sleep(3600)
    const name = await page.$eval('.slide.is-active .slide__name', (e) => e.textContent.trim())
    const src = await page.$eval('.slide.is-active .pimg--hero img', (e) => e.getAttribute('src'))
    s = await page.evaluate(() => window.__kbSync.status())
    check(s.version === 6 && name === 'Es Kopi Susu Draf', `applied at idle: v${s.version}, "${name}"`)
    const cached = await page.evaluate(() => caches.open('kb-images-v1').then((c) => c.keys()).then((k) => k.map((x) => x.url)))
    check(src.startsWith('blob:') && cached.every((u) => u.startsWith(`${url}/storage/v1/object/public/menu-images/images/`)), `images stored from the bucket (${cached.length})`)
    await browser.close()
  } finally {
    vite.kill()
  }
}

console.log(problems.length ? `\n${problems.length} problem(s):\n- ${problems.join('\n- ')}` : '\nAll Supabase checks passed.')
process.exit(problems.length ? 1 : 0)
