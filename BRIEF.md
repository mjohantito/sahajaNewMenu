# Claude Code prompt: Kedai Kopi Bersahaja explore-only digital menu (2D, landscape tablet)

Replaces earlier 3D / portrait / ordering briefs. Only brand colors and fonts carry over.

## Prompt (paste into Claude Code in VS Code)

You are building an explore-only digital menu for the cafe "Kedai Kopi Bersahaja". Guests browse products on a landscape tablet. There is NO ordering, cart, login or backend. Everything is read-only, in Indonesian only, and must work fully offline.

### Reference images (in /docs/reference/)

- wireframe.png: the layout to follow
- style-reference.png: the mood to follow (warm, soft, rounded, pill chips, big food photos, light + dark themes sharing one structure). Take the shapes, spacing and feel, NOT its colors or its cart/order/home screens.

### Target device

Huawei MatePad SE 11: 11", 1920x1200 physical px, 16:10 landscape, ~207 ppi, HarmonyOS 2.0 (probably no Google services, older browser engine). Assume ~1280x800 CSS px but do not hardcode: layout must be fluid and work from 1024x640 up to 1920x1200. Add a hidden debug overlay (long-press the brand name for 3 seconds) showing window.innerWidth/innerHeight and devicePixelRatio.

### Tech

- Vite + React + TypeScript. Plain CSS with CSS variables (design tokens) or CSS Modules. No heavy UI library.
- Self-host fonts via @fontsource packages (no CDN): EB Garamond (600, 700) for the brand name, product names in the hero and the sheet title; Plus Jakarta Sans (400, 500, 600, 700) for everything else including prices.
- Conservative browser baseline because the tablet's browser engine is old: build target around es2018 / Chrome 80 (use @vitejs/plugin-legacy if needed). Avoid container queries, :has(), CSS nesting, and `dvh` without a `vh` fallback. Animate only transform and opacity, using CSS transitions (no animation library).
- Respect prefers-reduced-motion.
- All UI text in Indonesian.

### Design tokens

Light: bg #FFFADD, surface #F3EDC8, text #1F2A24, muted text #5B6B61, primary #2E7155 (on-primary #FFFADD), accent/deals #A52A3F.
Dark: bg #0F1A15, surface #17251E, surface-2 #1F3128, text #FFFADD, selected pill = cream background with dark text, accent red lightened to about #E2607A.
Check every text/background pair for WCAG AA and adjust if one fails. Red is only for DEALS and promo badges. Radius: cards 20px, pills fully round, bottom sheet top corners 28px. Soft shadows. 8px spacing grid. Touch targets at least 44px high.

### Layout (follow wireframe.png)

Two panes filling the screen, no page scroll.

LEFT PANE (fixed, ~28% width):

- Brand name "Kedai Bersahaja" (Garamond) at top.
- Category pills: Kopi, Non-kopi, Snack (single select; selected = primary fill).
- Product grid, 3 columns, scrolls vertically on its own. Card = image, name, price (e.g. "10rb", "12,5rb"). Selected card gets a primary-color outline. Promo cards show a red badge and the promo price.
- Search field pinned at the bottom of the pane. Live-filters the grid across all categories by name. Make sure the on-screen keyboard does not break the layout (use the visualViewport API if needed).

RIGHT PANE:

- Top bar: "DEALS" button (red accent, sparkle icon) and a dark/light toggle. Theme persists in localStorage.
- Hero: large product image on the left; on the right the product name (Garamond, large), the short description, and the current price (large, bold). The hero is a horizontal snap carousel across the products of the current list (category, deals or search result). The next product's image peeks in at the right edge, so swiping is obvious. Swiping or tapping the peek changes the selected product and keeps the left grid in sync (scroll the selected card into view).
- Bottom sheet: FIXED at the bottom of the right pane, always visible at a constant height (about 35-40% of the screen) with rounded top corners. It is NOT draggable or expandable. Its content scrolls vertically inside it. Left column: product name, long description, then option groups. Right column: "Rekomendasi", a vertically scrollable list of 2-4 recommended product cards. Tapping a recommendation selects that product everywhere.

### Interactions

- Option groups per product are tappable for PRICE PREVIEW only (nothing is saved or ordered). Types: single-select (e.g. Ukuran: Besar/Kecil; Gula: Less Sugar/Half Sugar/Normal) and multi-select (Add-ons). Each choice can have a price delta, shown on the chip (e.g. "+3rb"). The hero price = base price (or promo price) + size delta + add-on deltas, and animates with a subtle fade/slide when it changes. Selections reset when the product changes.
- Under the options show a small muted note: "Ini hanya menu. Silakan pesan langsung ke kasir."
- DEALS: tapping it switches the left grid to a "Deals" list of promo products only (the category pills deselect and DEALS shows as active). Tapping DEALS again, or any category pill, goes back. Promo products show the original price struck through next to the promo price.
- Idle reset: after 2 minutes without touch, return to the first category, first product, empty search, default options, sheet scrolled to top. Keep the theme.
- Empty search result: friendly Indonesian empty state.
- Prevent text selection, pinch-zoom and pull-to-refresh. Hide the scrollbars but keep them scrollable.

### Data

Content comes from src/data/menu.json (and /public/images). Shape:
{ categories: [{id, label}], products: [{id, name, categoryId, shortDescription, longDescription, image, price, promo?: {price}, optionGroups: [{id, label, type: "single"|"multi", choices: [{id, label, priceDelta, default?}]}], recommendationIds: [..]}] }
Create 15 realistic placeholder products (Es Kopi Susu, Americano, Kopi Tubruk, Matcha Latte, Teh Tarik, Coklat Dingin, Pisang Goreng, Roti Bakar, etc.) with 3 on promo, and generated placeholder images (simple warm-toned SVG or WebP) that I will replace. Write a short README section explaining how to edit the JSON and what image size/format to use (recommend WebP, about 600x600 for cards and 1000x1000 for hero).

### Process

Work in phases and STOP after each so I can review on screen:

1. Scaffold, tokens, fonts, theme toggle, two-pane shell with static placeholders.
2. Data model, category pills, grid, selection, search.
3. Hero carousel, bottom sheet, option price preview, recommendations.
4. Deals view, idle reset, dark mode polish, debug overlay, empty states.
5. Offline packaging: first make a static production build that works offline (service worker via vite-plugin-pwa if it works on the device browser). Then prepare a Capacitor Android wrapper (fullscreen, landscape locked, keep screen awake) as the fallback if the tablet browser lacks PWA/kiosk support. Explain the steps to sideload the APK on the MatePad.
   At each phase, run the dev server, check the layout at 1280x800 and 1920x1200 with a headless browser screenshot, and tell me what to test on the tablet.

### Acceptance

- Matches the wireframe structure and the style reference's feel in both themes.
- No ordering UI anywhere. Indonesian only.
- Works with no internet after the first load.
- Smooth scrolling on a mid-range tablet (compressed images, lazy loading below the fold).
- Every interactive element is at least 44px and has a pressed state.

## Device notes

Huawei MatePad SE 11 specs per Huawei and GSMArena: 11", 1920x1200, ~207 ppi, listed with HarmonyOS 2.0. Confirm the actual OS/browser on the unit before phase 5.
