// Unit tests for the admin page's logic (no browser, no Supabase). Run: npm test
// Imports the real TypeScript modules (Node strips the types).
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'
import { publishChecks } from '../src/admin/lib/checks.ts'
import { diffMenus, menusEqual } from '../src/admin/lib/diff.ts'
import * as d from '../src/admin/lib/draft.ts'
import { centreSquare, looksLikeCutout, opaqueBounds, squareAround, suggestTint } from '../src/admin/lib/imageMath.ts'
import { HASH_LENGTH, isHashedPhotoPath, photoPaths, sha256Hex } from '../src/admin/lib/photoNames.ts'
import { validateMenu } from '../src/data/validate.ts'

const base = JSON.parse(readFileSync('src/data/menu.json', 'utf8'))
const clone = (x) => JSON.parse(JSON.stringify(x))
const allFiles = new Set(base.products.flatMap((p) => [p.image, p.thumb].filter(Boolean)))
/** menu.json with one product changed by `fn`. */
const withProduct = (fn, i = 0) => {
  const m = clone(base)
  fn(m.products[i], m)
  return m
}
const texts = (r) => r.errors.map((e) => e.text)
const warnTexts = (r) => r.warnings.map((e) => e.text)
const ENGLISH = /\b(must|missing|not|is|the|should|found)\b/i

// ------------------------------------------------------------------------------------------
describe('hashed photo names', () => {
  test('sha256Hex matches node:crypto at block boundaries and for a large file', () => {
    for (const n of [0, 1, 3, 55, 56, 57, 63, 64, 65, 119, 120, 128, 1000, 250_000]) {
      const buf = randomBytes(n)
      assert.equal(sha256Hex(new Uint8Array(buf)), createHash('sha256').update(buf).digest('hex'), `length ${n}`)
    }
    assert.equal(sha256Hex(new TextEncoder().encode('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })

  test('format: images/<product>-<hash>-hero.webp / -thumb.webp, one shared hash', () => {
    const hero = new Uint8Array(randomBytes(5000))
    const thumb = new Uint8Array(randomBytes(2000))
    const p = photoPaths('es-kopi-susu', hero, thumb)
    assert.match(p.hero, /^images\/es-kopi-susu-[0-9a-f]{10}-hero\.webp$/)
    assert.equal(p.thumb, p.hero.replace('-hero.webp', '-thumb.webp'))
    assert.equal(p.hash.length, HASH_LENGTH)
    assert.ok(isHashedPhotoPath(p.hero) && isHashedPhotoPath(p.thumb))
  })

  test('same content -> same name; any changed byte -> NEW names for both files', () => {
    const hero = new Uint8Array(randomBytes(4000))
    const thumb = new Uint8Array(randomBytes(1500))
    const a = photoPaths('kopi-v60', hero, thumb)
    assert.deepEqual(photoPaths('kopi-v60', hero.slice(), thumb.slice()), a)
    const hero2 = hero.slice()
    hero2[1234] ^= 1
    const b = photoPaths('kopi-v60', hero2, thumb)
    assert.notEqual(b.hero, a.hero)
    assert.notEqual(b.thumb, a.thumb)
    const thumb2 = thumb.slice()
    thumb2[0] ^= 1
    assert.notEqual(photoPaths('kopi-v60', hero, thumb2).hero, a.hero, 'a new thumb also renames the hero')
  })

  test('the stored paths are relative and accepted by the shared validator', () => {
    const p = photoPaths('es-kopi-susu', new Uint8Array([1, 2, 3]), new Uint8Array([4]))
    const m = withProduct((x) => {
      x.image = p.hero
      x.thumb = p.thumb
    })
    const files = new Set([...allFiles, p.hero, p.thumb])
    assert.equal(publishChecks(m, files).ok, true)
    assert.ok(!/^[a-z]+:|^\//.test(p.hero))
  })
})

// ------------------------------------------------------------------------------------------
describe('publish checks (shared validator, Indonesian)', () => {
  test('menu.json with all its photos in the bucket passes', () => {
    const r = publishChecks(base, allFiles)
    assert.equal(r.ok, true, texts(r).join('\n'))
  })

  const cases = [
    ['price missing', (p) => (p.price = 0), /harga harus angka rupiah bulat/],
    ['price not whole rupiah', (p) => (p.price = 18.5), /harga harus angka rupiah bulat/],
    ['promo not cheaper', (p) => (p.promo = { price: p.price }), /harga promo .* harus lebih murah/],
    ['promo zero', (p) => (p.promo = { price: 0 }), /harga promo harus angka rupiah bulat/],
    ['no name', (p) => (p.name = ' '), /belum ada nama/],
    ['category deleted', (p) => (p.categoryId = 'hilang'), /kategorinya belum dipilih atau sudah dihapus/],
    ['no photo', (p) => (p.image = ''), /belum ada foto/],
    ['photo is a URL', (p) => (p.image = 'https://contoh.com/a.webp'), /harus berupa nama file, bukan alamat web/],
    ['photo path escapes', (p) => (p.image = 'images/../x.webp'), /alamat foto tidak valid/],
    ['photo not in bucket', (p) => (p.image = 'images/es-kopi-susu-0000000000-hero.webp'), /file foto tidak ada di penyimpanan foto/],
    ['thumb not in bucket', (p) => (p.thumb = 'images/x-thumb.webp'), /file foto kecil tidak ada di penyimpanan foto/],
    ['bad tint', (p) => (p.tint = { light: 'coklat', dark: '#000000' }), /warna latar harus kode warna/],
    ['unknown recommendation', (p) => (p.recommendationIds = ['tidak-ada', p.recommendationIds[0]]), /rekomendasi "tidak-ada" tidak ada di menu/],
    ['recommends itself', (p) => (p.recommendationIds = [p.id, p.recommendationIds[0]]), /merekomendasikan dirinya sendiri/],
    ['same recommendation twice', (p) => (p.recommendationIds = [p.recommendationIds[0], p.recommendationIds[0]]), /tercantum dua kali/],
    ['two defaults in a single-select group', (p) => p.optionGroups[0].choices.forEach((c) => (c.default = true)), /"pilih satu" hanya boleh satu/],
    ['negative price delta', (p) => (p.optionGroups[0].choices[1].priceDelta = -1000), /tambahan harga harus angka rupiah bulat/],
    ['option group without choices', (p) => (p.optionGroups[0].choices = []), /belum ada isi pilihan/],
    ['bad branch slug', (p) => (p.hiddenInBranches = ['Cabang Dua']), /daftar cabang yang menyembunyikan produk ini tidak valid/],
  ]
  for (const [name, fn, expected] of cases)
    test(`error: ${name}`, () => {
      const r = publishChecks(withProduct(fn), allFiles)
      assert.equal(r.ok, false)
      const hit = r.errors.find((e) => expected.test(e.text))
      assert.ok(hit, `expected ${expected} in:\n${texts(r).join('\n')}`)
      assert.equal(hit.productId, 'es-kopi-susu', 'error links to the product')
      assert.match(hit.text, /^Produk ("Es Kopi Susu"|ke-1)/) // nameless products are numbered
      assert.doesNotMatch(hit.text.replace(/"[^"]*"/g, ''), ENGLISH, 'message is Indonesian')
    })

  test('error: duplicate product id', () => {
    const m = clone(base)
    m.products[1].id = m.products[0].id
    assert.match(texts(publishChecks(m, allFiles)).join('\n'), /kode produk "es-kopi-susu" dipakai dua kali/)
  })
  test('error: no categories / no products', () => {
    assert.match(texts(publishChecks({ categories: [], products: [] })).join('\n'), /belum ada kategori[\s\S]*belum ada produk/)
  })
  test('warnings (publish still allowed): empty category, unknown branch, hidden everywhere, long description', () => {
    const m = withProduct((p, menu) => {
      menu.categories.push({ id: 'teh', label: 'Teh' })
      menu.branches = [{ slug: 'cabang-satu', label: 'Cabang Satu' }]
      p.hiddenInBranches = ['cabang-satu']
      p.shortDescription = 'x'.repeat(95)
      menu.products[1].hiddenInBranches = ['cabang-tiga']
    })
    const r = publishChecks(m, allFiles)
    assert.equal(r.ok, true, texts(r).join('\n'))
    const w = warnTexts(r).join('\n')
    assert.match(w, /Kategori "teh": belum ada produknya/)
    assert.match(w, /disembunyikan di cabang yang tidak dikenal \("cabang-tiga"\)/)
    assert.match(w, /disembunyikan di semua cabang/)
    assert.match(w, /deskripsi singkat 95 huruf/)
  })
  test('the checks never throw on garbage', () => {
    for (const g of [null, 42, 'menu', [], { categories: 'x', products: {} }, { categories: [null], products: [null, 1] }]) assert.equal(publishChecks(g).ok, false)
  })
})

// ------------------------------------------------------------------------------------------
describe('draft editing helpers', () => {
  test('ids: slugify + unique', () => {
    assert.equal(d.slugify('  Kopi Tubruk Gula Aren! '), 'kopi-tubruk-gula-aren')
    assert.equal(d.slugify('Café Crème'), 'cafe-creme')
    assert.equal(d.uniqueId('Es Kopi Susu', ['es-kopi-susu', 'es-kopi-susu-2']), 'es-kopi-susu-3')
    assert.equal(d.uniqueId('!!!', [], 'produk'), 'produk')
  })
  test('new product: valid id, placed at the end of its category', () => {
    const p = d.newProduct(base, 'Es Kopi Susu', 'kopi')
    assert.equal(p.id, 'es-kopi-susu-2')
    const m = d.addProduct(base, p)
    const kopi = m.products.filter((x) => x.categoryId === 'kopi')
    assert.equal(kopi[kopi.length - 1].id, p.id)
    assert.equal(m.products.length, base.products.length + 1)
    assert.notEqual(m, base)
    assert.equal(base.products.length, 15, 'input not mutated')
  })
  test('reorder products within a category only', () => {
    const kopi = base.products.filter((p) => p.categoryId === 'kopi').map((p) => p.id)
    const m = d.moveProduct(base, kopi[1], -1)
    const after = m.products.filter((p) => p.categoryId === 'kopi').map((p) => p.id)
    assert.deepEqual(after, [kopi[1], kopi[0], ...kopi.slice(2)])
    assert.deepEqual(m.products.filter((p) => p.categoryId !== 'kopi'), base.products.filter((p) => p.categoryId !== 'kopi'))
    assert.equal(d.moveProduct(base, kopi[0], -1), base, 'first stays first')
  })
  test('reorder categories', () => {
    assert.deepEqual(d.moveCategory(base, 'snack', -1).categories.map((c) => c.id), ['kopi', 'snack', 'non-kopi'])
  })
  test('removing a product removes it from every recommendation', () => {
    const target = base.products.find((p) => base.products.some((q) => q.recommendationIds.includes(p.id))).id
    const m = d.removeProduct(base, target)
    assert.ok(!m.products.some((p) => p.id === target || p.recommendationIds.includes(target)))
    assert.equal(publishChecks(m, allFiles).ok, true)
  })
  test('a category with products cannot be removed; an empty one can', () => {
    assert.equal(d.removeCategory(base, 'kopi'), base)
    const { menu, id } = d.addCategory(base, 'Teh Tarik')
    assert.equal(id, 'teh-tarik')
    assert.equal(d.removeCategory(menu, id).categories.length, base.categories.length)
  })
  test('moving a product to another category puts it at the end there', () => {
    const m = d.updateProduct(base, 'es-kopi-susu', { categoryId: 'snack' })
    const snack = m.products.filter((p) => p.categoryId === 'snack')
    assert.equal(snack[snack.length - 1].id, 'es-kopi-susu')
  })
  test('promo off / hot off / no hidden branches remove the field', () => {
    const m = d.updateProduct(base, 'es-kopi-susu', { promo: undefined, hot: false, hiddenInBranches: [] })
    const p = m.products.find((x) => x.id === 'es-kopi-susu')
    assert.ok(!('promo' in p) && !('hot' in p) && !('hiddenInBranches' in p))
  })
  test('single-select keeps one default; switching multi -> single keeps the first', () => {
    const g = { id: 'g', label: 'Ukuran', type: 'single', choices: [{ id: 'a', label: 'A', priceDelta: 0, default: true }, { id: 'b', label: 'B', priceDelta: 0 }] }
    const g2 = d.setDefaultChoice(g, 'b', true)
    assert.deepEqual(g2.choices.map((c) => !!c.default), [false, true])
    const multi = { ...g, type: 'multi', choices: g.choices.map((c) => ({ ...c, default: true })) }
    assert.deepEqual(d.setGroupType(multi, 'single').choices.map((c) => !!c.default), [true, false])
    assert.deepEqual(d.setDefaultChoice(multi, 'a', false).choices.map((c) => !!c.default), [false, true])
  })
  test('forPublish adds the branch list; menusEqual ignores it and key order', () => {
    const pub = d.forPublish(base, [{ slug: 'cabang-dua', label: 'Cabang Dua' }])
    assert.deepEqual(pub.branches, [{ slug: 'cabang-dua', label: 'Cabang Dua' }])
    assert.ok(menusEqual(base, pub))
    const reordered = clone(base)
    reordered.products[0] = Object.fromEntries(Object.entries(reordered.products[0]).reverse())
    assert.ok(menusEqual(base, reordered))
    assert.ok(!menusEqual(base, d.updateProduct(base, 'es-kopi-susu', { price: 19000 })))
  })
})

// ------------------------------------------------------------------------------------------
describe('change summary', () => {
  const lines = (c) => c.map((x) => `${x.kind} ${x.title}: ${x.details.join('; ')}`).join('\n')
  test('nothing changed', () => assert.deepEqual(diffMenus(base, clone(base)), []))
  test('price, promo, photo, options, branch, hot', () => {
    let m = d.updateProduct(base, 'es-kopi-susu', { price: 20000, promo: undefined, image: 'images/es-kopi-susu-abcdef0123-hero.webp', hot: true, hiddenInBranches: ['cabang-dua'] })
    const p = m.products[0]
    m = d.updateProduct(m, p.id, { optionGroups: [{ ...p.optionGroups[0], choices: p.optionGroups[0].choices.map((c) => (c.id === 'besar' ? { ...c, priceDelta: 5000 } : c)) }, ...p.optionGroups.slice(1)] })
    const out = lines(diffMenus(base, m, [{ slug: 'cabang-dua', label: 'Cabang Dua' }]))
    assert.match(out, /changed Es Kopi Susu: harga 18rb → 20rb; promo dihentikan; foto diganti; ditandai sajian panas; pilihan “Ukuran”: “Besar” \+4rb → \+5rb; disembunyikan di Cabang Dua/)
  })
  test('added, removed, renamed category, order', () => {
    let m = d.addProduct(base, { ...d.newProduct(base, 'Es Teh Leci', 'non-kopi'), price: 15000 })
    m = d.removeProduct(m, 'kopi-v60')
    m = d.updateCategory(m, 'snack', { label: 'Camilan' })
    m = d.moveCategory(m, 'snack', -1)
    m = d.moveProduct(m, base.products[1].id, -1)
    const out = lines(diffMenus(base, m))
    assert.match(out, /added Es Teh Leci: produk baru di Non-kopi, 15rb/)
    assert.match(out, /removed Kopi V60: produk dihapus/)
    assert.match(out, /changed Kategori “Snack”: nama jadi “Camilan”/)
    assert.match(out, /order Urutan kategori/)
    assert.match(out, /order Urutan produk di Kopi/)
  })
  test('first publish: everything is new', () => {
    const c = diffMenus(null, base)
    assert.equal(c.filter((x) => x.kind === 'added').length, base.products.length + base.categories.length)
  })
})

// ------------------------------------------------------------------------------------------
describe('photo maths', () => {
  const img = (w, h, fill) => {
    const a = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a.set(fill(x, y), (y * w + x) * 4)
    return a
  }
  test('trim box of a cut-out, then a centred square with a 4% margin', () => {
    const a = img(100, 80, (x, y) => (x >= 30 && x < 70 && y >= 10 && y < 70 ? [200, 120, 50, 255] : [0, 0, 0, 0]))
    assert.ok(looksLikeCutout(a))
    const box = opaqueBounds(a, 100, 80)
    assert.deepEqual(box, { x: 30, y: 10, w: 40, h: 60 })
    assert.deepEqual(squareAround(box), { size: 65, dx: 13, dy: 3 })
  })
  test('an opaque photo is not a cut-out and is centre-cropped', () => {
    const a = img(40, 20, () => [10, 20, 30, 255])
    assert.ok(!looksLikeCutout(a))
    assert.deepEqual(centreSquare(400, 300), { x: 50, y: 0, w: 300, h: 300 })
    assert.equal(opaqueBounds(img(4, 4, () => [0, 0, 0, 0]), 4, 4), null)
  })
  test('tint suggestions are valid colours the validator accepts', () => {
    for (const rgb of [[120, 72, 30], [30, 120, 60], [128, 128, 128], [250, 250, 250], null]) {
      const t = suggestTint(rgb)
      assert.match(t.light, /^#[0-9A-F]{6}$/)
      assert.match(t.dark, /^#[0-9A-F]{6}$/)
      assert.equal(validateMenu(withProduct((p) => (p.tint = t))).ok, true)
    }
    const brown = suggestTint([120, 72, 30])
    assert.ok(parseInt(brown.light.slice(1, 3), 16) > 200 && parseInt(brown.dark.slice(1, 3), 16) < 80, 'pastel light, deep dark')
  })
})
