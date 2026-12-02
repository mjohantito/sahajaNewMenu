// Checks before "Terbitkan": the shared validator (src/data/validate.ts, the same rules as
// npm run validate and the tablets), with its Indonesian messages, plus "is every photo
// really in the bucket?". A tablet downloads every photo before it accepts a version, so a
// missing file would stop the tablets from updating at all.
// Plain TypeScript with erasable syntax only (imported by the Node tests).
import type { Menu } from '../../data/types.ts'
import { validateMenu, type Issue } from '../../data/validate.ts'

export type CheckItem = {
  level: 'error' | 'warning'
  /** Indonesian, e.g. `Produk “Es Kopi Susu”: harga harus angka rupiah bulat`. */
  text: string
  productId?: string
}
export type CheckResult = { ok: boolean; errors: CheckItem[]; warnings: CheckItem[] }

const toItem = (i: Issue): CheckItem => {
  const item: CheckItem = { level: i.level, text: `${i.where.id}: ${i.msg.id}` }
  if (i.productId) item.productId = i.productId
  return item
}

/**
 * `bucketFiles` = every path in the photo bucket (omit it to skip the file check, e.g.
 * while editing, when the list has not been loaded).
 */
export function publishChecks(menu: Menu | unknown, bucketFiles?: Set<string>): CheckResult {
  const res = validateMenu(menu, bucketFiles ? { imageExists: (p) => bucketFiles.has(p) } : {})
  const errors = res.errors.map(toItem)
  const warnings = res.warnings.map(toItem)
  // The validator's "file not found" text is about public/ on a computer; say it plainly here.
  for (const e of errors) e.text = e.text.replace(/file (foto|foto kecil) tidak ditemukan$/, 'file $1 tidak ada di penyimpanan foto (unggah ulang fotonya)')
  return { ok: errors.length === 0, errors, warnings }
}

/** Issues of one product (for the product editor and the list badges). */
export function issuesFor(result: CheckResult, productId: string): CheckItem[] {
  return result.errors.concat(result.warnings).filter((i) => i.productId === productId)
}
