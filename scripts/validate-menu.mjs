// npm run validate [-- path/to/menu.json]
// Checks src/data/menu.json before it reaches the tablet. Exits with 1 on any ERROR
// (npm run build runs this first); WARNINGs are printed but don't fail the build.
// The rules live in src/data/validate.ts, shared with the admin page and the tablet runtime
// (which rejects a downloaded menu with errors and keeps its last good copy).
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { formatIssue, validateMenu } from '../src/data/validate.ts'

const file = process.argv[2] || 'src/data/menu.json'

let menu
try {
  menu = JSON.parse(readFileSync(file, 'utf8'))
} catch (e) {
  console.error(`ERROR ${file}: not valid JSON (${e.message}).\nTip: look for a missing comma or quote near that position.`)
  process.exit(1)
}

const res = validateMenu(menu, {
  imageExists: (path) => existsSync(join('public', path.replace(/^\//, ''))),
})

console.log(`Validating ${file}: ${res.productCount} products, ${res.categoryCount} categories`)
for (const e of res.errors) console.log(`  ERROR    ${formatIssue(e, 'en')}`)
for (const w of res.warnings) console.log(`  warning  ${formatIssue(w, 'en')}`)
if (!res.ok) {
  console.log(`\n${res.errors.length} error(s), ${res.warnings.length} warning(s). Fix the errors before building.`)
  process.exit(1)
}
console.log(`\nOK: no errors, ${res.warnings.length} warning(s).`)
