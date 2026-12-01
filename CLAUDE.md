# Kedai Kopi Bersahaja: explore-only digital menu

The full original brief is in `BRIEF.md`. Reference images are in `docs/reference/`
(`wireframe.png` = layout to follow, `style-reference.png` = mood only: shapes, spacing and
feel, NOT its colors or its cart/order/home screens). Use `docs/reference/logo.png` in the
left pane header if it ever appears (alt text = brand name).

## Non-negotiables

- **Explore-only.** No ordering, cart, checkout, quantity steppers, "add" buttons, login,
  accounts or backend. Option chips are for **price preview only**; nothing is saved.
  The only call to action is the note "Ini hanya menu. Silakan pesan langsung ke kasir."
- **Indonesian only.** Every visible string (labels, empty states, aria-labels) is Indonesian.
  "DEALS" and the menu's own product/option names (e.g. "Less Sugar") are the exceptions.
- **Fully offline** after first load. No CDNs, no runtime network calls. Fonts come from
  `@fontsource/*` (latin subset imports), data from `src/data/menu.json`, images from
  `public/images`. Phase 5 adds a service worker (vite-plugin-pwa) + Capacitor fallback.
- **Target device:** Huawei MatePad SE 11, landscape, ~1280x800 CSS px, HarmonyOS 2.0
  (older Chromium engine, likely no Google services). Layout must be fluid from
  1024x640 to 1920x1200. Never hardcode the viewport size.
- **Old-browser baseline (Chrome 80 / ES2018).** `@vitejs/plugin-legacy` builds a modern
  (Chrome 80+) bundle plus a legacy fallback. In CSS do NOT use: flexbox `gap` (Chrome 84;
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
- Fonts: EB Garamond 600/700 for the brand name, hero product name and sheet title only.
  Plus Jakarta Sans 400/500/600/700 for everything else, including prices.
- Theme is stored in `localStorage` (`kb-theme`) and applied before first paint in `index.html`.

## Layout (see wireframe)

Left pane ~28%: brand, category pills, 3-column product grid (scrolls on its own),
search pinned at the bottom. Right pane: top bar (DEALS + theme toggle), hero snap
carousel with the next image peeking at the right edge, and a fixed, non-draggable bottom
sheet (~38% of the height) with details/options on the left and "Rekomendasi" on the right.

## Process

Work in phases and **stop after each one** for the user to review on the tablet:

1. Scaffold, tokens, fonts, theme toggle, two-pane shell with static placeholders. (done)
2. Data model, category pills, grid, selection, search, on-screen keyboard fix. (done)
3. Hero carousel, bottom sheet, option price preview, recommendations. (done)
4. Deals view, idle reset (2 min), dark mode polish, debug overlay (long-press brand 3 s), empty states.
5. Offline packaging: PWA build first, then the Capacitor Android wrapper as fallback.

**Testing caveat:** the user currently tests on an **iPad Air 5 (modern Safari)**, not the
MatePad. Old-engine behaviour is unverified, so keep the baseline strictly and include an
**"Old-browser risks" list** (feature → fallback) in every phase report.

At the end of each phase: `npm run build` must pass (it runs the compat check), run the dev server, run
`node scripts/screenshot.mjs` (1280x800, 1920x1200, 1024x640, light + dark, using the local
Chrome via playwright-core) and check the screenshots, make **one git commit** for the phase,
then tell the user what to test on the tablet.

## Commands

- `npm run dev`: dev server (exposed on the LAN so the tablet can open it)
- `npm run build` / `npm run preview`: production build / serve it. The build runs
  `scripts/check-compat.mjs` before (stylelint + `stylelint-no-unsupported-browser-features`,
  and `eslint-plugin-compat` on Oxc-stripped TS/TSX) and `--dist` after (es-check: modern
  bundle <= ES2018 / Chrome 64+, legacy <= ES2018). Baseline = `browserslist` in package.json (`chrome >= 80`).
  `.stylelintrc.json` also bans what the plugin can't see (flexbox `gap`, `inset`, `dvh`,
  `:has/:is/:where`, nesting, `@container`, `overflow: clip`). eslint-plugin-compat does NOT
  know every DOM API (it misses e.g. `Element.replaceChildren`, Chrome 86): check MDN for new APIs.
- `npm run check:compat`: the source part of the check on its own
- `node scripts/screenshot.mjs [url] [outDir]`: headless screenshots (output is git-ignored)
- `node scripts/scenarios.mjs [url] [outDir]`: interaction checks at 1280x800 (category, search,
  empty state, simulated on-screen keyboard). Extend it in each phase; all checks must PASS.
- `node scripts/contrast.mjs`: WCAG contrast check of the tokens
- `node scripts/gen-placeholders.mjs`: regenerate placeholder SVGs in `public/images`

## Architecture notes

- Content: `src/data/menu.json` (types in `src/data/types.ts`, helpers in `src/data/menu.ts`:
  `formatPrice` gives "10rb" / "12,5rb"). Image paths are relative to `public/` and go
  through `imageUrl()` (uses `import.meta.env.BASE_URL`).
- One state source: `src/state/useMenuState.ts` (view = category | deals, query, selectedId,
  derived `list`). The hero carousel, grid and sheet all read it; the selection always stays
  inside the current list. Selecting a product outside the list (recommendation) switches
  to its category. Clearing search returns to the selected product's category.
- **On-screen keyboard:** the app never follows the shrinking window. `--app-h` is frozen
  while an input is focused (`kiosk.ts`), the root font size is based on `--app-h` (not vh),
  and only the search bar moves up via `transform` (`useKeyboardShift.ts`). A capture-phase
  scroll listener resets any container the browser scrolls, except `.scroll-y` / `.scroll-x`
  elements. Any new scroller MUST carry one of those classes.
- **Hero carousel** (`HeroCarousel.tsx`): native scroll + CSS scroll-snap (`scroll-snap-stop:
  always`), no JS animation. Carousel -> selection only after scrolling settles (120 ms, no
  `scrollend`: Chrome 114) and no finger is down; selection -> carousel via a programmatic
  `target` that blocks stale settles. Finger-lift is detected on `document` from remaining
  touches. The sync is covered by `scripts/scenarios.mjs` (CDP touch swipes, fast flicks,
  grid taps mid-swipe); keep those checks passing.
- Options (`useOptions.ts`): price preview only, reset on product change; hero price =
  base (promo price if any) + deltas, animated by `AnimatedPrice` (transform/opacity).
