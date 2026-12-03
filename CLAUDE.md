# Kedai Kopi Bersahaja: explore-only digital menu

The full original brief is in `BRIEF.md`. **The layout has since changed** (client-approved
"Concept A + carousel", see Layout below); `docs/reference/wireframe.png` is now OUTDATED.
`style-reference.png` = mood only: shapes, spacing and feel, NOT its colors or its
cart/order/home screens. Use `docs/reference/logo.png` in place of the brand text in the top
bar if it ever appears (alt text = brand name). Everything else in BRIEF.md still applies.

## Non-negotiables

- **Explore-only.** No ordering, cart, checkout, quantity steppers, "add" buttons, login or
  accounts for guests. Option chips are for **price preview only**; nothing is saved. The only
  backend (phase 5) is the owner's menu CMS (Supabase, `/admin`); the guest menu only reads
  published menus from it.
  The only call to action is the note "Ini hanya menu. Silakan pesan langsung ke kasir."
- **Indonesian only.** Every visible string (labels, empty states, aria-labels) is Indonesian.
  "DEALS" and the menu's own product/option names (e.g. "Less Sugar") are the exceptions.
  Tone (phase 4 review): warm and polite, **no pronouns** in UI copy (no "kamu"/"Anda"/"-mu"),
  sentence case, a friendly "ya" in empty states, prices always "rb" lowercase.
- **Fully offline** after first load. No CDNs. Fonts come from `@fontsource/*` (latin subset
  imports), data from the bundled `src/data/menu.json` or the synced copy on the device
  (`src/sync/`), images from `public/images` or the device image store. The only runtime
  network calls are the background menu sync (never blocks the UI, never required).
  Phase 5 adds the service worker (vite-plugin-pwa); the app ships as an installed PWA on
  Vercel (no Capacitor/APK).
- **Target device:** a Xiaomi/Redmi Android tablet with Chrome (model not decided yet:
  3:2 or 16:10), landscape, installed as a fullscreen PWA. Originally a Huawei MatePad SE 11
  (~1280x800, older engine), so the old-browser baseline stays. Layout must be fluid from
  1024x640 to 1920x1200. Never hardcode the viewport size.
- **Old-browser baseline (Chrome 80 / ES2018).** `@vitejs/plugin-legacy` builds a modern
  bundle (compiled for Chrome 64+, ES2018 syntax) plus a legacy fallback. In CSS do NOT use: flexbox `gap` (Chrome 84;
  grid `gap` is fine), `aspect-ratio` (88, use the padding-top hack), `inset` (87),
  `:has()`, container queries, CSS nesting, `dvh`/`svh` without a `vh` fallback.
  The app height comes from the `--app-h` CSS var set in `src/kiosk.ts`.
  Inline scripts in `index.html` must be ES5.
- **Motion:** animate only `transform` and `opacity`, with CSS transitions (no animation
  library). Respect `prefers-reduced-motion` (handled globally in `global.css`).
- **Kiosk behaviour:** no text selection, no pinch-zoom, no pull-to-refresh, no long-press
  menus, scrollbars hidden but scrolling works, no page scroll (only inner panes scroll).
- **Touch:** every interactive element is at least 44 CSS px high (`--control-h`) and has a
  pressed state (`.pressable` class, or an equivalent `:active` rule).

## Design tokens (`src/styles/tokens.css`)

Light: bg `#FFFADD`, surface `#F3EDC8`, surface-2 `#E9E2B8`, text `#1F2A24`,
muted `#526158`, primary `#2E7155` (on-primary `#FFFADD`), accent `#A52A3F`.
Dark: bg `#0F1A15`, surface `#17251E`, surface-2 `#1F3128`, text `#FFFADD`, muted `#A9B8AE`,
selected pill = cream `#FFFADD` with dark text `#0F1A15`, accent `#E8728A`.

- Two values were adjusted from the brief to pass WCAG AA: muted `#5B6B61` became `#526158`,
  dark accent `#E2607A` became `#E8728A`. Run `node scripts/contrast.mjs` after any color
  change (keep its values in sync with `tokens.css`).
- **Red (`--accent`) is only for DEALS and promo badges/prices.**
- Radius: cards 20px, pills fully round, bottom sheet top corners 28px. Soft shadows.
- 8px spacing grid (`--s-1` .. `--s-6`, in rem; the root font size is fluid, 16px at 1280x800).
- Fonts: EB Garamond 600/700 for the brand name, hero product name and overlay title only.
  Plus Jakarta Sans 400/500/600/700 for everything else, including prices.
- Theme is stored in `localStorage` (`kb-theme`) and applied before first paint in `index.html`.

## Layout: "Concept A + carousel" (replaces wireframe.png)

```
┌ top bar: Kedai Bersahaja | Kopi Non-kopi Snack (or inline search) | 🔍 ▦ Lihat semua  DEALS  ☾ ┐
├ rail ┬───────────────────────── stage (tallest) ──────────────────────────────┤
│ ◯    │   prev (0.6, 50%)      ACTIVE hero image (~60% stage h)    next        │
│ ◯    │                         Name (Garamond) / desc / price                 │
│ ◯    ├──────────── bottom sheet (~29% h, fixed, rounded top 28px) ────────────┤
│ ...  │ long description + option groups (price preview) │ Rekomendasi → → →   │
└──────┴─────────────────────────────────────────────────────────────────────────┘
```

- **Top bar** (`TopBar.tsx`): brand (long-press 3 s = debug overlay), category pills, then
  search icon, "Lihat semua" (grid icon), DEALS (red), theme switch (sun | moon, icon-only at
  every width, Indonesian aria-label). Search icon expands an inline field over the pills
  (fade/slide, no width animation); × clears and closes it.
- **Rail** (`Rail.tsx`, 96px + 8px left padding): round ~64px thumbnails + 12px name wrapping
  to max 2 lines, primary ring on the selected one, red "%" dot on promos; lists category /
  deals / search results; keeps the selected item in view. Empty search shows a compact
  empty state here.
- **Stage** (`Stage.tsx` + `useCarouselSlides.ts`): looping, index-based carousel; see
  "Carousel" under Architecture. Hero image box `--s` ≈ 60% of `--stage-h`. Each product has
  a tint backdrop circle; cut-outs break out over its top edge, photos are a rounded framed
  square. Neighbours: image scaled 0.6 + faded 0.5, with a full-strength contact shadow.
- **Sheet** (`Sheet.tsx`): fixed ~29% height; long description + option chips + the
  "Ini hanya menu…" note on the left (bottom fade while more content is below);
  "Rekomendasi" horizontal row on the right.
- **"Lihat semua"** (`AllProductsOverlay.tsx`): modal with all products grouped by category
  in the Phase 2 card grid (3 columns, 4 from 1200px). Tap = select + close.
- Sizes come from vars on `.app` (`layout.css`): `--topbar-h`, `--sheet-h`, `--stage-h`,
  `--rail-w`, `--thumb`, all derived from `--app-h`.

## Process

Work in phases and **stop after each one** for the user to review on the tablet:

1. Scaffold, tokens, fonts, theme toggle, two-pane shell with static placeholders. (done)
2. Data model, category pills, grid, selection, search, on-screen keyboard fix. (done)
3. Hero carousel, bottom sheet, option price preview, recommendations. (done, then reworked:)
   - 3a. Layout rework to "Concept A + carousel" (static stage). (done)
   - 3b. Carousel behaviour: swipe/drag/velocity, transitions, loop, float, steam, idle
     reset, debug overlay (pulled forward from phase 4). (done)
4. Polish: 1–2 product lists, copy review, `npm run images`, `npm run validate`, client
   content checklist (README), DEALS polish, dark mode, empty states. (done)
5. Online menu + offline PWA (replaces the Capacitor plan): stop after each step.
   - 5a. Data layer: shared validator, MenuSource (bundled + synced copy), sync, branches. (done)
   - 5b. Supabase backend: migrations, RLS, storage bucket, seed, backup/restore, docs. (done)
   - 5c. `/admin` (Indonesian, phone-friendly, separate build): drafts, photo upload, publish, history. (done)
   - 5d. vite-plugin-pwa, manifest, wake lock, offline test, Vercel + tablet setup README. (done)

**Testing caveat:** the user currently tests on an **iPad Air 5 (modern Safari)**, not the
MatePad. Old-engine behaviour is unverified, so keep the baseline strictly and include an
**"Old-browser risks" list** (feature → fallback) in every phase report.

At the end of each phase: `npm run build` must pass (it runs the compat check), run the dev server, run
`node scripts/screenshot.mjs` (1280x800, 1920x1200, 1024x640, 1366x860 iPad, 1280x854 3:2, light + dark, using the local
Chrome via playwright-core) and check the screenshots, make **one git commit** for the phase,
then tell the user what to test on the tablet.

## Commands

- `npm run dev`: dev server (exposed on the LAN so the tablet can open it)
- `npm run dev:admin`: same dev server, opens /admin/. Dev + preview print an "Admin:" URL
  (plugin `kb-admin-routes` in vite.config.ts rewrites /admin, /admin/<path> -> admin page;
  vercel.json has the same rewrite).
- `npm run test:routes` (after build): fails if any /admin URL serves the tablet menu in dev,
  preview or under the vercel.json rules (Vercel's own route compiler). Must PASS.
- `npm run test:pwa`: LOCAL stack only: builds a copy pointed at it, serves it on localhost:
  installability (CDP, persistent profile), offline reload, SW update only at idle (+ menu in
  the same reload), branch survives relaunch, debug branch panel, wake lock. Must PASS.
- `node scripts/gen-icons.mjs`: PWA icons -> public/icons (from docs/reference/logo.png if present)
- `npm test`: admin logic unit tests (`scripts/admin-unit.test.mjs`, node:test, imports the TS directly)
- `node scripts/admin-e2e.mjs [outDir]`: LOCAL stack only: `/admin` in Chrome (non-owner, autosave,
  uploads incl. the Safari WASM path, Pratinjau, publish, rollback, logout) + phone/laptop
  screenshots in `screenshots/admin/`. All checks must PASS.
- `npm run build` / `npm run preview`: production build / serve it. The build also runs
  `vite build --config vite.admin.config.ts` (admin -> `dist/admin/`, modern only, no shared chunks). The build runs
  `scripts/check-compat.mjs` before (stylelint + `stylelint-no-unsupported-browser-features`,
  and `eslint-plugin-compat` on Oxc-stripped TS/TSX) and `--dist` after (es-check: modern
  bundle <= ES2018 / Chrome 64+, legacy <= ES2018). Baseline = `browserslist` in package.json (`chrome >= 80`).
  `.stylelintrc.json` also bans what the plugin can't see (flexbox `gap`, `inset`, `dvh`,
  `:has/:is/:where`, nesting, `@container`, `overflow: clip`). eslint-plugin-compat does NOT
  know every DOM API (it misses e.g. `Element.replaceChildren`, Chrome 86): check MDN for new APIs.
- `npm run check:compat`: the source part of the check on its own
- `npm run validate [-- file]`: menu.json checks (errors stop `npm run build`; see README).
  Rules live in `src/data/validate.ts` (shared with admin + runtime; messages in en + id).
- `npm run seed [-- --branches "slug:Label,..."] [--env file] [--force]`: menu.json + images
  into a fresh Supabase project (version 1, draft, branches, OWNER_EMAIL allowlist).
- `npm run backup` / `npm run restore -- backups/<folder> --env .env.client [--force]`:
  versions, draft, branches, allowlist + all bucket files; scripts read ONE env file.
- `node scripts/supabase-test.mjs [--no-browser]`: LOCAL stack only (`supabase start`, Docker):
  db reset, seed, RLS as anon / non-owner / owner, backup->wipe->restore, tablet sync.
- `node scripts/sync-test.mjs [url]`: menu sync against a fake remote (valid / invalid update,
  offline, interrupted download, apply only at idle, branches, scheduled check). Uses the
  **dev-only** `?remote=<json url>` and `?sync=<seconds>` overrides. All checks must PASS.
- `npm run images [-- --in photos --out public/images --update-menu]`: originals -> WebP hero
  (~1000) + `-600` thumb, transparency kept for cut-outs, size report (uses `sharp`, dev only)
- `node scripts/screenshot.mjs [url] [outDir]`: headless screenshots (output is git-ignored)
- `node scripts/scenarios.mjs [url] [outDir]`: interaction checks at 1280x800 (rail/stage sync,
  search, empty states, simulated keyboard, overlay, DEALS incl. 0/1/2 promos, 1/2-product
  lists, options, gestures, idle reset). Extend it in each step; all checks must PASS.
  DEALS-size tests use the **dev-only** `?promo=id1,id2` override (`src/data/menu.ts`,
  stripped from production builds; tests SKIP there).
- `node scripts/swipe-frames.mjs [url] [w] [h]`: frame-by-frame swipe jump/mirror test
  (default 1373x922, the iPad's reported viewport). Must pass 12/12.
- `node scripts/contrast.mjs`: WCAG contrast check of the tokens
- `node scripts/gen-placeholders.mjs`: regenerate placeholder SVGs in `public/images`

## Architecture notes

- Content: `src/data/menu.json` (types in `src/data/types.ts`, helpers in `src/data/menu.ts`:
  `formatPrice` gives "10rb" / "12,5rb"). Image paths are relative to `public/` and go
  through `imageUrl()` (uses `import.meta.env.BASE_URL`). Per product: `imageType`
  ("cutout" | "photo"), `tint` {light, dark} (backdrop colour, applied via `--tint-l/-d`
  vars + `.tinted`), optional `hot` (steam effect, 3b). `ProductImage.tsx` renders both
  image types for thumbs and the hero.
- **Menu source + sync** (`src/sync/`, phase 5a). `menu` in `src/data/menu.ts` is a live
  binding swapped by `setActiveMenu(data, images)` (applies the branch filter, builds the
  lookup map). `main.tsx` awaits `bootMenu()` (max 2.5 s) before the first render: stored
  synced copy if valid, else bundled. `menuSync.ts` checks at start, every 30 min while idle
  (deferred to the next idle reset if a guest is browsing) and on `online`; a new version is
  validated (`validateMenu`, any error = rejected, last good copy kept), all its images are
  stored (Cache API `kb-images-v1`, IndexedDB fallback on non-secure origins), then saved as
  `pending` in IndexedDB `kb-menu`. It is applied **only** in the idle reset (`syncAtIdle()`
  -> `Root` remounts `App`) or at the next launch. Synced images are shown via `blob:` URLs.
  Remote sources implement `RemoteSource` (`remote.ts`). Debug overlay shows sync status.
- **Supabase (5b).** Config only from env (`src/config.ts`, `.env.example`): `VITE_SUPABASE_URL`,
  `VITE_SUPABASE_PUBLISHABLE_KEY` (browser), `SUPABASE_SECRET_KEY` + `OWNER_EMAIL` (scripts only;
  `vite.config.ts` refuses to build if a `VITE_` var holds a secret key). Schema/RLS/bucket only
  in `supabase/migrations` (never in the dashboard). **Image paths in menu data are always
  relative** (validator rejects URLs); a stored copy remembers `source` + `imageBase`, and a
  different source re-downloads even at the same version number. Tablet reads REST with the
  `apikey` header only (no supabase-js in the tablet bundle). Owner = logged in + e-mail in
  `admin_users` (`is_owner()`); versions are immutable except `published`/`note`; publish via
  `publish_menu()`. Photo files must get NEW names when replaced (tablets cache by URL).
- Branch: `?branch=slug` is stored in localStorage `kb-branch` (`?branch=` clears it);
  products with that slug in `hiddenInBranches` are hidden, with their recommendations, and
  categories left empty only by hiding disappear.
- One state source: `src/state/useMenuState.ts` (view = category | deals, query, selectedId,
  derived `list`). Stage, rail and sheet all read it; the selection always stays
  inside the current list. Selecting a product outside the list (recommendation) switches
  to its category. Clearing search returns to the selected product's category.
- **On-screen keyboard:** search is in the top bar, so the keyboard never covers it. The app
  never follows the shrinking window: `--app-h` is frozen while an input is focused
  (`kiosk.ts`) and the root font size is based on `--app-h` (not vh). `useViewportGuard.ts`
  counter-translates `.app` if the browser pans the visual viewport (iPad Safari). A
  capture-phase scroll listener resets any container the browser scrolls, except
  `.scroll-y` / `.scroll-x` elements. Any new scroller MUST carry one of those classes.
- `min()` in a custom property is only set inside `@supports (width: min(1px, 2px))` with a
  plain `calc()` before it (a var holding an unsupported function collapses at use time).
- `max()`/`min()`/`clamp()` inside custom properties live behind `@supports` (see `tokens.css`,
  `layout.css`, `global.css`, `Stage.css`). Plain declarations can use a normal fallback line.
- **Carousel** (`Stage.tsx`, `useCarouselSlides.ts`). No scroll-linked effects, no scroll-snap.
  - Selection (`useMenuState`) is the single source of truth. A swipe or neighbour tap calls
    `select()`; slides re-render from the selected index. That is why stage, rail and sheet
    can't desync, however fast the swipes.
  - **Never insert, remove or reorder slide elements during a slide transition.** Moving a
    DOM node cancels its CSS transition: that caused the right-swipe jump (React reordered
    keys on "previous"). Every slide persists for the life of a list, keyed by product id
    (+ copy number), in a fixed DOM order, positioned only by `translateX(offset * 100%)`.
  - Offsets -2..+2 are displayed (±2 at opacity 0, already in place); farther ones stay
    mounted with `display: none` and no image. Lists of 3+ loop (3–4 are repeated virtually
    to >= 5 positions so they use the same path). Lists of 1–2 do NOT loop: n = 2 shows the
    other product on one side only (edge swipe = slight rubber-band, no change), n = 1 has
    no neighbours and swiping is disabled, n = 0 shows the stage empty state.
  - Loop seam: a slide whose offset changes by > 1 is placed (invisible, transitions off) at
    newOffset + dir, then released two frames later. Left and right are one code path with
    the sign of `dir` flipped; swipe/tap pass the direction via `dirHint` (needed for n = 2).
  - ±1 change in the same list = SLIDE (380 ms ease-out). Anything else (rail jump, overlay,
    recommendation, search, DEALS, category) = CROSSFADE: the whole layer fades out and a
    new layer (generation) fades in; only then are elements created/removed.
  - `scripts/swipe-frames.mjs` records every visible slide's position on every frame during
    left/right swipes (middle + both seams, n = 6/4/3/2/1/0) and fails on a first-frame jump,
    a later spike, or a non-mirrored right swipe (progress curves aligned on motion start,
    end positions within 2px). Keep it at 12/12.
- **Empty states**: list empty (search, DEALS, category) -> stage message + action, rail
  short note, sheet shows only the "Ini hanya menu" note. Texts live in `App.tsx`.
  - Gestures: pointer events, passive listeners, `touch-action: pan-y` on the stage. Axis lock
    at 8px; drag-follow = 0.55 × finger, max half a slot (inline transform on `.stage__track`,
    `will-change` only during the drag). Commit if |dx| > 22% of a slot or velocity > 0.35
    px/ms in the same direction. The click within 450 ms after a drag is swallowed
    (`onClickCapture`), so a swipe never selects a neighbour. Move/up/cancel listen on
    `document`; a new pointerdown ends any stuck gesture.
  - Float (5 s, -6px) on the active image and steam (`hot: true`) are CSS keyframes on
    transform/opacity, paused via `.stage.is-dragging` / `.app.is-overlay-open` (the pause
    selectors must out-rank the `animation` shorthand), off with prefers-reduced-motion.
- **Admin (5c).** `admin/index.html` + `src/admin/` is a SEPARATE Vite build
  (`vite.admin.config.ts`): never import admin code (or supabase-js) from tablet code, and never
  add it to `vite.config.ts` inputs (plugin-legacy would share the polyfills chunk). The admin
  is exempt from the Chrome 80 checks (`.stylelintignore`, `check-compat.mjs` skips
  `src/admin`); it targets current Chrome/Safari. Pure, Node-testable logic lives in
  `src/admin/lib/*.ts` (erasable TS, `.ts` imports, no DOM): `api.ts` (all Supabase calls, client
  passed in), `draft.ts`, `diff.ts`, `checks.ts`, `photoNames.ts` (pure-JS SHA-256: no
  crypto.subtle on LAN http), `imageMath.ts`; `photo.ts` is the canvas pipeline (WASM WebP
  fallback for Safari). Hash routes (`#/produk/<id>`…); `ProductEdit` is keyed by id.
  Autosave: `useDraft.ts` (0.8 s debounce, `updated_at` conflict check). Pratinjau is an
  overlay route `#/pratinjau?kembali=<route>` over the still-mounted screen; "Kembali" =
  `leavePreview()` (location.replace of the hash, NEVER history.back: it leaves the admin or
  gets eaten by the iframe in Safari). One iframe, reloaded via `contentWindow.location.replace`.
  The preview must stay read-only (no store.edit/flush, no API). e2e covers Chrome + WebKit. Helper SQL:
  `ping()` (anon keep-alive, `.github/workflows/keep-alive.yml`) and `menu_image_paths()`.
- **Pratinjau** (`src/preview.ts`): `/?pratinjau` reads the draft from localStorage
  `kb-preview` (`src/previewHandoff.ts`, import-free), no sync, no storage, branch override
  in memory only. Parsed with `Response.json()`: a `JSON.parse` in tablet code adds ~4 KB of
  core-js polyfill to the tablet's polyfills chunk.
- **PWA (5d).** `VitePWA` in vite.config.ts (tablet build only): precache shell + legacy
  bundle + woff2 + public/images + icons; NO runtime caching (synced photos are src/sync's);
  `/admin` excluded (globIgnores + navigateFallbackDenylist). `registerType: 'prompt'`:
  `src/pwa.ts` registers, checks every 30 min + online, and `applyUpdateAtIdle()` in App's
  idle reset activates a waiting SW (reload), BEFORE syncAtIdle (the reload applies a pending
  menu via bootMenu). Never skipWaiting/clientsClaim. `src/wakeLock.ts` (feature-detected).
  Branch fallback: debug box BranchPanel -> `setStoredBranch()` (branch.ts). `__APP_BUILD__`
  (KB_BUILD_ID) shown in the debug box. vercel.json: sw.js + manifest no-cache, /assets immutable.
- Idle reset (`useIdleReset.ts`): 2 min without pointer/touch/key; `?idle=N` = N seconds for
  testing. Resets menu state, options, search, overlays, rail + sheet scroll (via `resetKey`);
  keeps the theme.
- Debug overlay (`DebugOverlay.tsx`): long-press the brand 3 s; shows inner size, dpr,
  visualViewport, screen, --app-h, root font size, user agent.
- Options (`useOptions.ts`): price preview only, reset on product change; hero price =
  base (promo price if any) + deltas, animated by `AnimatedPrice` (transform/opacity).
