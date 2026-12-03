// Old-browser baseline check (browserslist in package.json: Chrome 80).
//
//   node scripts/check-compat.mjs          -> CSS (stylelint) + JS/TS source APIs (eslint-plugin-compat)
//   node scripts/check-compat.mjs --dist   -> only the built bundles' syntax (es-check), after vite build
//
// Limitation: eslint-plugin-compat knows many but not all DOM APIs (e.g. it misses
// Element.replaceChildren, Chrome 86). Check MDN for anything new you use.
//
// typescript-eslint does not support TypeScript 7 yet, so source files are first stripped
// of types with Vite's Oxc transform (JSX kept), then linted with eslint-plugin-compat.
// Reported line numbers are mapped back to the .ts/.tsx source via the source map.
import { TraceMap, originalPositionFor } from '@jridgewell/trace-mapping'
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { Linter } from 'eslint'
import compat from 'eslint-plugin-compat'
import { transformWithOxc } from 'vite'

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const browsers = pkg.browserslist
const distOnly = process.argv.includes('--dist')
let failed = false

// ---------- CSS ----------
if (!distOnly) {
console.log(`CSS  (stylelint, ${browsers.join(', ')})`)
try {
  execFileSync('npx', ['stylelint', 'src/**/*.css'], { stdio: 'inherit' })
  console.log('  ok')
} catch {
  failed = true
}

// ---------- JS/TS source APIs ----------
console.log(`JS   (eslint-plugin-compat, ${browsers.join(', ')})`)
// src/admin is the owner's /admin page (current Chrome and Safari only, never on the
// tablet), so it is not held to the Chrome 80 baseline. Same for CSS: see .stylelintignore.
const walk = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    if (p === join('src', 'admin')) return []
    return statSync(p).isDirectory() ? walk(p) : /\.(tsx?|jsx?)$/.test(f) ? [p] : []
  })

const linter = new Linter({ configType: 'flat' })
const config = [
  {
    plugins: { compat },
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    settings: {
      browsers,
      // APIs we polyfill or feature-detect go here, with a reason, e.g. ['IntersectionObserver'].
      polyfills: [],
    },
    rules: { 'compat/compat': 'error' },
  },
]

let jsProblems = 0
for (const file of walk('src')) {
  const src = readFileSync(file, 'utf8')
  const lang = file.endsWith('x') ? 'tsx' : 'ts'
  const out = await transformWithOxc(src, file, { lang, jsx: 'preserve', target: 'esnext', sourcemap: true })
  const map = out.map ? new TraceMap(out.map) : null
  for (const msg of linter.verify(out.code, config, { filename: file + '.js' })) {
    const pos = map ? originalPositionFor(map, { line: msg.line, column: msg.column - 1 }) : null
    const line = pos && pos.line ? pos.line : msg.line
    console.log(`  ${relative('.', file)}:${line}  ${msg.message}`)
    jsProblems++
  }
}
if (jsProblems) failed = true
else console.log('  ok')
}

// ---------- Built bundle syntax ----------
if (distOnly) {
  console.log('DIST (es-check: modern bundle <= ES2018 syntax, legacy bundle <= ES2018)')
  const assets = readdirSync('dist/assets').filter((f) => f.endsWith('.js'))
  const legacy = assets.filter((f) => f.includes('-legacy')).map((f) => join('dist/assets', f))
  const modern = assets.filter((f) => !f.includes('-legacy')).map((f) => join('dist/assets', f))
  try {
    // Modern bundle targets Chrome 64+ (see vite.config.ts), so no ES2019+ syntax
    // (optional chaining, ??, optional catch binding...) may survive the build.
    // Allowed: dynamic import() (Chrome 63; it is plugin-legacy's own "modern" test, so any
    // engine running this bundle has it). Builtins that core-js polyfills via
    // `modernPolyfills: true` (e.g. Promise.allSettled) are ignored.
    execFileSync(
      'npx',
      ['es-check', 'es2018', '--module', '--checkFeatures', '--allowList=DynamicImport', '--ignorePolyfillable=core-js', ...modern],
      { stdio: 'inherit' },
    )
    // The legacy bundle is Babel output for Chrome 61+ (vite.config.ts). It legitimately keeps
    // arrow functions and object spread (Chrome 60), so ES2018 is the right bar, not ES5.
    // It only loads on engines too old for the modern bundle; Chrome 80 uses the modern one.
    execFileSync('npx', ['es-check', 'es2018', ...legacy], { stdio: 'inherit' })
    // The service worker (vite-plugin-pwa / Workbox) is not transpiled by Vite: keep it <= ES2018 too.
    const sw = readdirSync('dist').filter((f) => f === 'sw.js' || /^workbox-.*\.js$/.test(f)).map((f) => join('dist', f))
    if (sw.length) execFileSync('npx', ['es-check', 'es2018', ...sw], { stdio: 'inherit' })
  } catch {
    failed = true
  }
}

if (failed) {
  console.log('\nCompat check FAILED (baseline: ' + browsers.join(', ') + ')')
  process.exit(1)
}
console.log('\nCompat check passed (baseline: ' + browsers.join(', ') + ')')
