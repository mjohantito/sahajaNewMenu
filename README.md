# Kedai Kopi Bersahaja: menu digital

Explore-only menu for a landscape tablet (Huawei MatePad SE 11). Read-only, in Indonesian,
works offline. No ordering or cart. The owner edits the menu online at **`/admin`** (from a
phone); tablets download each published version and keep working without internet.

## Run

```bash
npm install
npm run dev        # tablet menu AND admin page, on localhost and the LAN
npm run dev:admin  # the same server, but also opens the admin page in the browser
npm run build      # production build in dist/ (tablet menu + dist/admin/)
npm run preview    # serve the production build (tablet menu + admin, like Vercel)
npm test           # unit tests of the admin page's logic (no browser, no Supabase)
npm run test:routes  # after a build: /admin really serves the admin (dev, preview, Vercel rules)
```

One server serves both pages. `npm run dev` (and `npm run preview`) print all the URLs:

```
  ➜  Local:   http://localhost:5173/
  ➜  Network: http://192.168.1.20:5173/
  ➜  Admin:   http://localhost:5173/admin/
  ➜  Admin:   http://192.168.1.20:5173/admin/  (LAN)
```

| What | `npm run dev` | `npm run preview` | Deployed (Vercel) |
|---|---|---|---|
| Tablet menu | `http://localhost:5173/` | `http://localhost:4173/` | `https://<site>/` |
| Admin page | `http://localhost:5173/admin/` | `http://localhost:4173/admin/` | `https://<site>/admin/` |
| On a phone/tablet (same Wi-Fi) | `http://<LAN-IP>:5173/` and `…/admin/` | `http://<LAN-IP>:4173/` and `…/admin/` | same as above |

`/admin`, `/admin/` and any `/admin/<path>` all open the admin page. Vite's own fallback only
handles `/admin/` (with the slash) and sends everything else to the tablet menu, so a small
plugin in `vite.config.ts` (`kb-admin-routes`) rewrites them for dev and preview, and
`vercel.json` has the same rule for Vercel (files such as `/admin/assets/*.js` are still
served as files). `npm run test:routes` fails if any of these serves the tablet menu instead.

To open the dev server on the tablet, connect the tablet to the same Wi-Fi as this computer
and open the "Network" URL that `npm run dev` prints (e.g. `http://192.168.1.20:5173`). The
LAN address uses plain http, so the admin page works there too, but log in only on your own
Wi-Fi.

## Layout

"Concept A + carousel": a full-width top bar (brand, category pills, search, "Lihat semua",
DEALS, dark/light), a slim thumbnail rail on the left, a large hero carousel in the centre
(the active product big, the previous/next ones small and faded at the sides), and a fixed
bottom sheet with the description, option chips (price preview only) and recommendations.
"Lihat semua" opens every product in a grid. Nothing can be ordered: guests order at the
cashier.

- **Carousel:** swipe left/right (or tap a side product) to browse; it loops around the
  current list. Hot drinks (`"hot": true`) show soft steam; the active product floats gently.
- **Idle reset:** after 2 minutes without a touch the menu returns to the first category and
  product (the dark/light choice is kept). Add `?idle=10` to the URL to test with 10 seconds.
- **Debug info:** press and hold the brand name "Kedai Bersahaja" for 3 seconds to see the
  screen size the browser reports (tap the box to close).

## Editing the menu

Day to day, the owner edits the menu at **`/admin`** (see "Admin page" below). This section is
about **`src/data/menu.json`**: the menu built into the app (shown until a tablet has
synced) and what `npm run seed` puts into a new Supabase project. Edit it, save, and rebuild (`npm run build`).
While `npm run dev` is running, changes show up immediately.

```jsonc
{
  "categories": [{ "id": "kopi", "label": "Kopi" }],   // order here = order of the pills
  "products": [
    {
      "id": "es-kopi-susu",            // unique, lowercase, no spaces (used for links between products)
      "name": "Es Kopi Susu",
      "categoryId": "kopi",            // must match a category id
      "shortDescription": "…",         // one line, shown in the hero
      "longDescription": "…",          // a few sentences, shown in the bottom sheet
      "image": "images/es-kopi-susu.webp",  // file in public/images/ (hero, ~1000x1000)
      "thumb": "images/es-kopi-susu-600.webp", // optional smaller copy for rail/cards (~600x600)
      "imageType": "cutout",           // "cutout" (transparent background) or "photo" (square photo)
      "tint": { "light": "#F3DDB8", "dark": "#3B2F22" },  // backdrop circle colour per theme
      "hot": true,                     // optional: served hot, shows gentle steam in the hero
      "price": 18000,                  // rupiah, no dots: shown as "18rb"
      "promo": { "price": 15000 },     // optional: puts it in DEALS, shows a red badge + struck price
      "optionGroups": [
        {
          "id": "ukuran", "label": "Ukuran",
          "type": "single",            // "single" = pick one, "multi" = pick any (add-ons)
          "choices": [
            { "id": "kecil", "label": "Kecil", "priceDelta": 0, "default": true },
            { "id": "besar", "label": "Besar", "priceDelta": 4000 }   // shown as "+4rb"
          ]
        }
      ],
      "recommendationIds": ["pisang-goreng", "roti-bakar"]   // 2–4 other product ids
    }
  ]
}
```

Tips:
- Remove `"promo"` entirely to end a promo. Prices are whole rupiah (`12500` shows as "12,5rb").
- A product can have no options: use `"optionGroups": []`.
- Product order in the file is the order in the rail and the carousel.
- After every edit run **`npm run validate`** (see below). `npm run build` runs it too and
  stops if there is an error.

## Content checklist for the client

Per product, please provide:

| What | Example | Notes |
|---|---|---|
| Name | Es Kopi Susu | As it should appear on the menu. |
| Category | Kopi / Non-kopi / Snack | New categories are fine; tell us the name and order. |
| Price | 18.000 | Normal price in rupiah. |
| Promo price (optional) | 15.000 | Only for products on promo (they appear under DEALS). |
| Short description | Espresso, susu segar, dan gula aren yang pas. | One sentence, max ~90 characters (2 lines). |
| Long description | 2–3 sentences | Taste, ingredients, origin, how it is served. |
| Options (optional) | Ukuran: Kecil (+0) / Besar (+4.000) | Per group: name, pick one or pick several, each choice with its extra price, and the default choice. |
| Recommendations | Pisang Goreng, Roti Bakar | 2–4 other products that go well with it. |
| Served hot? | ya / tidak | Hot drinks get a soft steam effect. |
| Photo | es-kopi-susu.png | See below. |

Photo checklist:
- **Cut-out preferred:** the product on a **transparent background** (PNG), cropped close
  around the product, at least **1000x1000 px**. A normal square photo also works.
- One photo per product, **named after the product** (`es-kopi-susu.png`, the id in
  menu.json), in one folder. JPEG or PNG; not HEIC (export iPhone photos as JPEG).
- Same lighting and angle for all products looks best; no text or logos on the photo.
- Optional per product: a backdrop colour that suits it (otherwise we pick one).

Also tell us: the final category names and order, and whether option names such as
"Less Sugar" / "Half Sugar" should stay in English or become Indonesian
("Sedikit gula" / "Setengah gula").

### Validate the menu: `npm run validate`

Checks `src/data/menu.json` and reports, per product:
- **errors** (the build stops): invalid JSON, duplicate product/category/option/choice ids,
  unknown `categoryId`, missing image or thumb files in `public/`, recommendation ids that
  don't exist (or a product recommending itself / the same one twice), missing names or
  descriptions, prices that aren't whole rupiah, a promo price not lower than the price,
  more than one default in a single-select group, invalid `imageType` / `tint` / `hot`;
- **warnings**: suspiciously low prices (18 instead of 18000), short descriptions longer than
  two lines, single-select groups without a default, fewer than 2 or more than 4
  recommendations, missing tint, categories without products, no promos at all.

Example output:

```
Validating src/data/menu.json: 15 products, 3 categories
  ERROR    products[2] "kopi-tubruk": recommendation "pisang-gorng" is not a product id
  ERROR    products[3] "cappuccino": image file not found: public/images/cappuccino.webp
  warning  products[6] "matcha-latte": price 26 looks too small (rupiah, not thousands: 18000 = 18rb)
```

The same rules (in `src/data/validate.ts`) are used by the admin page, with Indonesian
messages, and by the tablet itself, which refuses to use a downloaded menu that has errors.

### Prepare photos: `npm run images`

1. Put the original photos in a folder named **`photos/`** (not committed to git), each named
   after the product id: `photos/es-kopi-susu.png`, `photos/roti-bakar.jpg`, …
2. Run `npm run images` (or `npm run images -- --update-menu` to also point menu.json at the
   new files and set `imageType` automatically).
3. Run `npm run validate`.

For every photo it writes to `public/images/`:
- `<id>.webp`: hero, about **1000x1000**, quality 80;
- `<id>-600.webp`: thumbnail, about **600x600**, quality 78.

Cut-outs (PNG/WebP with transparency) **keep their transparency**; empty transparent borders
are trimmed and the product is centred on a square with a small margin, so it appears as large
as possible. Normal photos are cropped to a square around the most interesting area. Small
originals are never enlarged. The report lists each file's original size, hero and thumbnail
sizes, and warns about: heroes over 150 KB, thumbnails over 60 KB, originals smaller than
1000px, files whose name matches no product, and unsupported files (HEIC). Options:
`--in <folder>`, `--out <folder>`, `--menu <file>`.

### Product photos

Two styles are supported, per product (`"imageType"`):

- **`"cutout"` (recommended for the big hero):** the drink/food on a **transparent**
  background (WebP or PNG with alpha). It sits on the product's tint circle, and its top
  (straw, steam, cup rim) rises over the circle's edge. **Crop tight**: leave only a small
  margin around the subject, or it will look small. Square canvas, subject centred, its
  bottom resting near the bottom edge.
- **`"photo"`:** a normal square photo. It is shown as a rounded square with a soft shadow,
  overlapping the tint circle.

`"tint"` is the circle colour: a soft colour that suits the product in light mode, and a
deep, muted version for dark mode (it should stay quiet behind the image).

- Images live in **`public/images/`**; `"image"` / `"thumb"` point at them (`"images/name.webp"`).
- Format: **WebP**. Size: **square**. `image` about **1000x1000 px** (hero), `thumb` about
  **600x600 px** (rail, cards, recommendations; without `thumb` the cards use `image`).
  Aim for under ~150 KB per hero and ~60 KB per thumb so scrolling stays smooth.
  **`npm run images` does all of this for you** (see above).
- The current images are generated placeholders (cut-outs, plus one "photo" example
  marked "FOTO CONTOH" for Kopi V60), made by `node scripts/gen-placeholders.mjs`.
  Replace them with real photos one by one.
- The steam on hot drinks is positioned for a cup centred in a square cut-out.

## Online menu updates (sync)

The menu shipped with the app (`src/data/menu.json`) is the offline default. Once an online
menu source is set up (Supabase, step 5b), each tablet keeps its **own copy of the latest
published menu, including all photos**, so it keeps working without internet.

- **When it checks:** when the app starts, every 30 minutes while nobody is using it, and
  as soon as the internet connection comes back.
- **Safe updates:** a new version is checked with the same rules as `npm run validate`. If it
  has errors, the tablet ignores it and keeps the last good menu. All photos are downloaded
  before the version counts as ready; if the download is interrupted, the next check
  continues where it stopped.
- **Never mid-use:** a ready version is shown only when the menu returns to its start screen
  after 2 minutes without a touch (or at the next app start).
- **Status:** hold the brand name for 3 seconds: the debug box shows the branch, the menu
  version on screen, a waiting version, the last check and any rejection reasons.

### Branches

Each tablet can belong to a branch. Open the app once with **`?branch=<code>`**, e.g.
`https://<site>/?branch=cabang-dua`, before installing it; the code is stored on the
tablet and used on every later start. `?branch=` (empty) clears it. A product with
`"hiddenInBranches": ["cabang-dua"]` is not shown on that tablet (nor recommended there); a
category whose products are all hidden disappears. Codes are lowercase with dashes.

### Testing the sync

`node scripts/sync-test.mjs` (with `npm run dev` running) runs the sync against a fake online
source: a valid update, an invalid one, no internet, an interrupted photo download, branches
and the 30-minute timer (shortened). It needs no Supabase account.

## Installed app (PWA)

The tablet runs the menu as an **installed web app** (Chrome on Android, fullscreen,
landscape), served from Vercel. Nothing is installed from an app store.

- **Offline:** a service worker (`vite-plugin-pwa`, `sw.js`) keeps the app itself on the
  tablet: the page, the code (also the legacy bundle for old engines), the fonts and the
  menu built into the app with its photos (`public/images`). The synced menu and its photos
  are kept by the app's own store (see "Online menu updates"), not by the service worker.
  `/admin` is never cached: the owner always gets the live admin page.
- **App updates:** after a new deployment, a tablet downloads the new version in the
  background (it checks at start, every 30 minutes and when the internet comes back), then
  waits. The new version takes over **only at the idle reset** (2 minutes without a touch),
  by reloading the start screen, so a guest is never interrupted. A new menu version that has
  been downloaded by then is applied by the same reload; one that is still downloading
  follows at the next idle reset.
- **Screen stays on:** the app asks for a screen wake lock at start and again whenever it
  comes back to the foreground. Where the browser can't (older Chrome, or plain http), it
  carries on silently; set "stay awake" in the tablet settings as the fallback (below).
- **Debug box** (hold the brand name 3 s): app build, display mode ("fullscreen (aplikasi
  terpasang)" when installed), service worker state, wake lock state ("layar menyala"),
  branch, menu version and sync state, and the **branch panel** to set this tablet's branch.
- Icons: `public/icons/` (192, 512, maskable 512, Apple touch). They are generated by
  `node scripts/gen-icons.mjs` (a cream cup on the brand green); put the real logo at
  `docs/reference/logo.png` and run it again to use the logo instead.
- In `npm run preview` the service worker runs too (on `localhost` only; plain-http LAN
  addresses don't allow it). After a rebuild, the new version appears after 2 minutes
  without touching the page, or open the page with `?idle=5`.

## Deploying to Vercel

Do this once, from the GitHub repository (`vercel.json` already holds the build settings,
the `/admin` rewrites and the cache headers):

1. **vercel.com > Add New > Project**, import the repository. Framework: Vite (detected).
   Build command `npm run build` and output `dist` come from `vercel.json`; leave them.
2. **Environment Variables** (before the first deploy), for **Production** and **Preview**:

   | Name | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | `https://<ref>.supabase.co` |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` |

   **Only these two.** Never add `SUPABASE_SECRET_KEY` (it bypasses every security rule and
   is only for `npm run seed / backup / restore` on your computer) or `OWNER_EMAIL`. The build
   stops if a `VITE_` variable holds a secret key. Values are built into the app: after
   changing them, **Deployments > ⋯ > Redeploy**.
3. **Deploy.** Check `https://<project>.vercel.app/` (menu) and `…/admin/` (login).
4. **Supabase > Authentication > URL Configuration:** Site URL and Redirect URLs =
   `https://<domain>/admin/` (see "Auth URL settings").
5. Every push to the main branch deploys again; tablets pick the new version up at their
   next idle reset (above). Pushes to other branches get Preview URLs (same Supabase data:
   don't publish from a preview's `/admin` by accident).

### Custom domain

Set it up **before installing the tablets**: an installed app belongs to its address, so
moving from `*.vercel.app` to a domain later means re-installing both tablets.

1. Vercel project > **Settings > Domains > Add**, e.g. `menu.kedaibersahaja.id`.
2. At the domain registrar, add the DNS record Vercel shows (usually a `CNAME` to
   `cname.vercel-dns.com` for a subdomain, or an `A` record for the bare domain). HTTPS is
   issued automatically within minutes. A service worker, installing and the screen wake
   lock all require HTTPS.
3. Update the Supabase Auth URL settings (step 4 above) to the new domain.

## Setting up a tablet (Android, Chrome)

Per tablet, on the shop Wi-Fi:

1. **Update Chrome** in the Play Store (and Android System WebView). Use Chrome for the
   install, not the Xiaomi/Mi browser.
2. Open the menu **with the tablet's branch**, e.g.
   `https://<domain>/?branch=cabang-satu` on the first tablet and
   `https://<domain>/?branch=cabang-dua` on the second (codes = the `branches` table, also
   shown in `/admin`). The code is stored on the tablet; hold the brand 3 s and check
   "cabang".
3. Wait until the debug box shows "menu: versi N (tersimpan)" (a minute, then 2 minutes
   without touching), so the published menu and its photos are on the tablet.
4. **Install:** Chrome menu **⋮ > Add to home screen > Install** (or **Install app**). Choose
   Install, not "Create shortcut": a shortcut opens a normal tab with an address bar.
5. Open **Bersahaja** from the home screen. It should start fullscreen, in landscape,
   without an address bar. Debug box: "mode: fullscreen (aplikasi terpasang)", "cabang"
   as set, "service worker: aktif" or "siap offline", "layar menyala: aktif".
6. **Offline check:** turn Wi-Fi off, close the app (recent apps, swipe it away), open it
   again: the menu, photos and fonts must all be there. Wi-Fi back on.

The installed app shares Chrome's storage for the site, so the branch stored in step 2
carries over to it and every later launch, also offline. **To change the branch later**
(or if it was forgotten): hold the brand 3 s, and in the branch panel tap the branch (the
list comes from Supabase) or type its code and tap "Simpan"; "Semua produk" removes it. The
menu restarts with the new branch.

### Kiosk settings (Android, Xiaomi HyperOS / MIUI)

The names and places of these settings differ between HyperOS and MIUI versions (and
between Xiaomi and Redmi tablets): use the **search field at the top of Settings** with the
words in quotes, and look for an option that does what is described.

- **Screen pinning** (guests can't leave the menu): search "pin" / "screen pinning" /
  "Pin apps" (often under Security or Additional settings) and turn it on, ideally with
  "ask for PIN/password before unpinning". Open Bersahaja, open recent apps, long-press its
  card (or its menu) and choose **Pin**. To unpin: hold Back + Recents (or the gesture shown
  on screen), then enter the PIN.
- **Keep the screen on:** the app's wake lock does this while it is open. As a fallback:
  Settings > "Sleep" (Display / Lock screen) = Never or the longest value, and in Developer
  options (enable them by tapping "OS version" / "MIUI version" 7 times in "About tablet")
  turn on **"Stay awake" (screen never sleeps while charging)**. Keep the tablet on its
  charger.
- **Landscape only:** turn **auto-rotate off** (quick settings, "Rotate" / "Auto-rotate")
  while the tablet is in landscape. The app also asks for landscape.
- **Don't let the system stop it:** App info for **Chrome** (and for **Bersahaja** if it is
  listed separately) > "Battery saver" / "Battery usage" = **No restrictions**; turn off the
  global "Battery saver" / "Ultra battery saver". If there is an **"Autostart"** or
  "Background activity" setting (Security app or App management), allow it for Chrome and
  Bersahaja.
- **Lock the app in recent apps** so a memory clean-up doesn't close it: open recent apps,
  long-press (or pull down) the Bersahaja card and tap the **lock** icon.
- Optional: Do Not Disturb on (no pop-ups over the menu), automatic system updates at night
  only, brightness fixed.

### If a tablet shows an old menu

1. Hold the brand 3 s. Compare "menu: versi N" with the live version in `/admin` > Riwayat.
2. "versi M menunggu" = downloaded, shown after **2 minutes without a touch**. Nothing to do.
3. "sinkron: offline" / "gagal": check the tablet's Wi-Fi; is the Supabase project paused
   (see "Keep-alive")? The tablet retries every 30 minutes and as soon as it is back online.
4. "ditolak": the published version has errors; open `/admin` > Terbitkan, fix them and
   publish again (the tablet keeps the last good menu meanwhile).
5. "cabang" wrong: change it in the branch panel (above).
6. Still old: close the app from recent apps and open it again (a downloaded version is
   applied at start). For an old **app** (layout/code), compare "aplikasi: build …" with the
   latest Vercel deployment time; it updates at the next idle reset after the check.
7. Last resort: Chrome > Settings > Site settings > All sites > the menu's address > Clear
   & reset, then set up the tablet again from step 2 (the published menu downloads again).

## Admin page (`/admin`)

The owner edits the menu at `https://<site>/admin/` (phone-friendly, in Indonesian). Nothing in
the tablet menu links to it, and search engines are told to skip it (`noindex` meta tag and an
`X-Robots-Tag` header in `vercel.json`). It is a separate page with its own build
(`vite.admin.config.ts` -> `dist/admin/`), so none of its code reaches the tablet; it needs a
current Chrome or Safari.

- **Login:** e-mail + password (Supabase Auth). The session stays on the device until
  "Keluar" (tab *Lainnya*). An account that is not on the owner allowlist sees "Belum ada
  akses" (add it with the SQL under "Setting up a new project"). "Lupa kata sandi?" e-mails a
  reset link that opens `/admin/` (needs the Auth URL settings below).
- **Produk / Kategori:** add, edit, delete and reorder (arrows; "Atur urutan" in the product
  list). Per product: photo, name, category, descriptions, price, promo on/off + promo price,
  "Sajian panas" (steam), backdrop colours (light/dark, or "Ambil warna dari foto"), option
  groups (pick one / pick several, price add-ons, default choice, "Salin dari produk lain"),
  2–4 recommendations, and per-branch visibility ("Tampil di <cabang>", from the `branches`
  table). Products with a problem are marked in the list.
- **Photos:** picked from the phone's gallery or camera and converted in the browser like
  `npm run images`: a PNG/WebP with transparency becomes a cut-out (empty border trimmed,
  4% margin, transparency kept), anything else is centre-cropped to a square; hero ≤ 1000px
  and thumb ≤ 600px WebP. Chrome encodes WebP itself; Safari can't, so a WebAssembly encoder
  is loaded only there. Each upload gets a new name with a content hash
  (`images/es-kopi-susu-3f9a1c0b7e-hero.webp` + `-thumb.webp`), so tablets never show an old
  cached photo; the data stores only that relative path. iPhone HEIC photos are converted
  to JPEG by Safari when picked; if a browser can't read a file, the page says so.
- **Autosave:** every change is saved to the draft (`menu_draft`) about a second later. The
  header shows "Tersimpan" / "Menyimpan…" / "Belum tersimpan" (retries every 5 s). If the
  draft was saved from another device in the meantime, the page asks which version to keep.
- **Pratinjau:** the draft inside the real tablet menu (`/?pratinjau`, drawn at 1280x800 and
  scaled to fit), optionally as a branch sees it, shown over the screen it was opened from
  (`#/pratinjau?kembali=produk/<id>`). **"Kembali"** always returns to that screen with the
  same draft, scroll position and unsaved edits: it navigates to the address in the URL
  instead of using the browser history, so it also works after reloading the preview or when
  the preview link was opened directly. "Tab baru" opens the tablet page on its own with a
  "Kembali ke pengelola menu" button (only in preview mode). The preview only reads the
  draft: it never saves, publishes or calls Supabase, and the preview page never syncs or
  stores anything, so it can't affect a tablet.
- **Terbitkan:** runs the shared validator (Indonesian messages, links to the product), checks
  that every photo is in the bucket, lists what changes compared with the live version, asks
  for confirmation and calls `publish_menu()` with an optional note. Errors block publishing;
  warnings don't. Afterwards, photos no longer used by the draft or by any version in the
  history are deleted (never ones uploaded in the last hour); *Lainnya* > "Periksa foto" does
  the same on demand.
- **Riwayat:** every version with date, author and an editable note; "Perubahan" shows what it
  changed. "Terbitkan lagi" (rollback) publishes an older version's data as a new version;
  "Salin ke draf" loads it into the draft for editing. *Lainnya* > "Buang perubahan draf"
  resets the draft to the live version.

### Auth URL settings (password reset links)

In the Supabase dashboard, **Authentication > URL Configuration**: set **Site URL** to
`https://<site>/admin/` and add the same URL under **Redirect URLs** (plus
`http://localhost:5173/admin/` for development). Without this, "Lupa kata sandi?" links
point at the wrong page. The local stack already has these in `supabase/config.toml`.

## Supabase backend

The online menu lives in a Supabase project. Everything needed to recreate it is in
`supabase/migrations/` (tables, row-level security, the photo bucket and its rules), so a new
project is set up by applying those files. Nothing in the code or data names a specific
project: the app builds every URL from `VITE_SUPABASE_URL`.

### What is stored

| Table / bucket | What | Who can read | Who can write |
|---|---|---|---|
| `menu_versions` | one row per "Terbitkan": `version`, `data` (the menu JSON), `published`, `note`, `created_at`, `created_by` | anyone: published rows only; the owner: all | the owner: new versions, and `published` / `note` only (history can't be edited or deleted) |
| `menu_draft` | the menu being edited in `/admin` (one row) | the owner | the owner |
| `branches` | `slug` (e.g. `cabang-dua`), `label`, `sort` | anyone | the owner |
| `admin_users` | e-mail addresses allowed to edit (the owner) | nobody through the API | SQL editor / `npm run seed` / `npm run restore` |
| bucket `menu-images` | photos, public; max 2 MB; WebP/PNG/JPEG/SVG | anyone (public URL) | the owner |

"The owner" = logged in with an e-mail that is in `admin_users`. Public sign-ups are disabled,
so the only accounts are the ones created in the dashboard. The function `publish_menu(menu,
note)` publishes the next version number; tablets always use the highest published version.
Rollback = publish an older version's data again (a new number); unpublishing a version makes
tablets fall back to the newest still-published one. Two helper functions (migration
`…_admin_helpers.sql`): `ping()` (anyone, read-only: the newest published version number; used
by the keep-alive below) and `menu_image_paths()` (owner only: every photo path used by the
draft or any version; used by the photo cleanup).

Image paths in the menu data are **relative** (`images/es-kopi-susu-hero.webp`): to `public/`
for the menu built into the app, to the `menu-images` bucket for a published menu. The tablet
turns them into `<VITE_SUPABASE_URL>/storage/v1/object/public/menu-images/<path>`. Full URLs
are refused by the validator, so the data moves between projects unchanged.

### Environment variables

Copy `.env.example` to **`.env.local`** (git-ignored) and fill it in. Never commit it.

| Variable | Where to find it | Used by |
|---|---|---|
| `VITE_SUPABASE_URL` | Project Settings > Data API > Project URL (`https://<ref>.supabase.co`) | the app (also set in Vercel) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Project Settings > API Keys > Publishable key (`sb_publishable_…`; a legacy `anon` key also works) | the app (also set in Vercel) |
| `SUPABASE_SECRET_KEY` | Project Settings > API Keys > Secret keys (`sb_secret_…`; a legacy `service_role` key also works) | `npm run seed / backup / restore` only. **Never** in Vercel, never with a `VITE_` prefix |
| `OWNER_EMAIL` | the owner's login e-mail | `npm run seed` (adds it to the allowlist) |

`VITE_` values are built into the app and visible to anyone, which is fine for the URL and the
publishable key (row-level security limits them to reading published menus). The build stops
if a `VITE_` variable holds a secret key. Without the two `VITE_` variables the app simply
uses its built-in menu. **Vite builds the values into the app**, so after changing them in
Vercel you must redeploy.

### Setting up a new project

In the Supabase dashboard:

1. **New project.** Region: Southeast Asia (Singapore), the closest to Indonesia. Keep the
   database password somewhere safe (needed for `supabase link`).
2. **Authentication > Sign In / Providers:** turn **off** "Allow new users to sign up".
   Leave the Email provider on.
3. **Authentication > Users > Add user > Create new user:** the owner's e-mail and a
   password, with **Auto Confirm User** ticked.
4. **Project Settings > API Keys:** copy the publishable key; under "Secret keys" create one
   (or reveal the default) and copy it. **Project Settings > Data API:** copy the Project URL.
   Leave "public" in the exposed schemas (the default).
5. **Authentication > URL Configuration:** Site URL and Redirect URLs = `https://<site>/admin/`
   (see "Auth URL settings" above; can wait until the Vercel address exists, see "Deploying to Vercel").

On your computer:

6. Fill in `.env.local` (table above).
7. Apply the migrations with the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started):
   ```bash
   supabase login
   supabase link --project-ref <ref>     # <ref> = the part before .supabase.co; asks for the database password
   supabase db push                      # applies supabase/migrations in order
   ```
   Without the CLI: open the dashboard's SQL Editor and run each file in
   `supabase/migrations/` in order (oldest first).
8. Fill the project from the current `menu.json` and add the branches:
   ```bash
   npm run seed -- --branches "cabang-satu:Cabang Satu,cabang-dua:Cabang Dua"
   ```
   This uploads the images, publishes `menu.json` as version 1, makes it the admin draft, adds
   the branches and allowlists `OWNER_EMAIL`. Running it again changes nothing except
   re-uploading images (`--force` publishes `menu.json` as a new version).
9. `npm run dev`, then hold the brand for 3 seconds: the debug box should show
   "sinkron: siap" or "terbaru" and, after 2 minutes idle, "menu: versi 1 (tersimpan)".

To allow another e-mail to edit later, run this in the SQL Editor (and create the login as in
step 3): `insert into public.admin_users (email) values ('nama@contoh.com');`

### Keep-alive (free plan)

**The risk:** a project on Supabase's free plan is **paused after about 7 days without
activity**. Supabase e-mails the account owner a warning before pausing (check the spam
folder of the e-mail that owns the Supabase account). A paused project
keeps its data, but nothing can be read or saved until someone restores it in the dashboard
(Project > "Restore project", a few minutes); after a long pause (90 days) it can no longer
be restored from the dashboard. While paused, the tablets keep showing their stored menu (so
guests notice nothing), but `/admin` can't log in or save and new versions don't reach the
tablets. The tablets' own checks every 30 minutes count as activity while they are online, but
don't rely on that (closed for a holiday, Wi-Fi down).

**The keep-alive:** `.github/workflows/keep-alive.yml` calls `ping()` every 3 days with the
publishable key (read-only; it can't change anything).

Setup (once, in the GitHub repository):
1. **Settings > Secrets and variables > Actions > New repository secret**:
   `SUPABASE_URL` = the project URL (`https://<ref>.supabase.co`) and
   `SUPABASE_PUBLISHABLE_KEY` = the publishable key (same values as the `VITE_` ones). Never
   the secret key.
2. **Actions** tab > "Supabase keep-alive" > **Run workflow**. It should finish green with
   "Supabase is awake. Newest published menu version: N".

If it stops running or fails (GitHub e-mails the repository owner when a scheduled run fails):
- **Red run, "secrets are not set":** step 1 again (names must match exactly).
- **Red run, HTTP 401/404:** wrong URL or key, or the project was moved (update both secrets).
- **Red run, HTTP 5xx / timeouts 3 times:** the project is probably paused already: restore
  it in the dashboard, then "Run workflow".
- **No runs at all for a week:** GitHub **disables scheduled workflows after 60 days without
  any commit** in a public repository (it shows a banner in the Actions tab, and e-mails a
  warning first). Click "Enable workflow", or push any commit. Also check that Actions is not
  disabled under Settings > Actions.
- Scheduled runs can start up to an hour late; that's normal.

When the project moves to another account (see "Moving to another Supabase project"),
update both secrets.

### Weekly backup routine

Once a week (e.g. Monday morning), on the computer with `.env.local`:

```bash
npm run backup          # -> backups/<project>-<date>/ (menu versions, draft, branches, photos)
```

Keep the last few folders, and copy one to cloud storage now and then (`backups/` is
git-ignored because it contains the owner's e-mail). Restoring is described below. A backup
also protects against mistakes that a rollback can't fix (e.g. deleted photos).

### Backup and restore

```bash
npm run backup                                    # -> backups/<project>-<date>/
npm run restore -- backups/<folder> --env .env.client
```

`npm run backup` saves every menu version, the draft, the branches and the owner allowlist to
`db.json`, and every file of the photo bucket to `storage/`, in `backups/` (git-ignored: it
contains the owner's e-mail). It warns if a version points at a photo that is missing.

`npm run restore` puts such a folder into another project whose migrations are already
applied: photos first, then branches, allowlist, versions (same numbers) and the draft. It
reads the target from the env file given with `--env` (or `--url` / `--secret-key` /
`--publishable-key`), refuses a project that already has versions, or the project the backup
came from, unless `--force`. With the publishable key it finishes by checking what a
tablet will see: the latest published version and that each of its photos is public.

Login accounts are not part of a backup (Supabase does not export passwords).

### Moving to another Supabase project (e.g. the client's account)

1. **Backup the current project:** `npm run backup`.
2. **Set up the new project:** steps 1–5 of "Setting up a new project" in the new account,
   including creating the owner login (step 3) with the **same e-mail**. Passwords can't be
   copied, so the owner sets a new one.
3. **Env file for the new project:** copy `.env.example` to `.env.client` (git-ignored) and
   fill in the new URL, publishable key and secret key.
4. **Apply the migrations to it:** `supabase link --project-ref <new-ref>` then
   `supabase db push`.
5. **Restore:** `npm run restore -- backups/<folder> --env .env.client`. The owner allowlist
   comes with it; if the owner's e-mail changes, add the new one with the SQL above.
6. **Point the app at it:** in Vercel, Project Settings > Environment Variables, replace
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (Production and Preview), then
   **redeploy** (the values are built in). If the Vercel project moves to the client's
   account too, create it there from the repository with the same two variables and move the
   domain. Make `.env.client` your `.env.local` from then on.
7. **Check:** log in to `/admin` with the owner account; on a tablet, hold the brand for 3
   seconds and wait for the new version (below).
8. Keep the old project until both tablets show the new source, then pause or delete it.

**What happens to installed tablets:**
- **Same web address (recommended: use a custom domain from the start):** nothing to do on
  the tablets. They pick up the redeployed app (see "Installed app"), keep showing their stored menu,
  download the latest published menu and all its photos from the new project, even if the
  version number is the same, and switch at the next idle reset. If the download fails they
  keep the old menu and retry.
- **Different web address** (e.g. a new `*.vercel.app` name): an installed app belongs to its
  address, so each tablet must open the new address once with `?branch=<code>` and be
  installed again (see "Setting up a tablet"); the old one can be removed. Until its first sync it shows the
  menu built into the app.

### Local Supabase (for development and tests)

With Docker running, `supabase start` runs a local copy of Supabase with these migrations
(sign-ups off, see `supabase/config.toml`). `node scripts/supabase-test.mjs` resets that
local database and checks the migrations, the row-level security rules (as a tablet, as a
logged-in stranger and as the owner), seed, backup → wipe → restore, and a tablet syncing
from it. It never touches a hosted project. `supabase stop` shuts it down.

### Tests

| Command | Needs | Checks |
|---|---|---|
| `npm test` | nothing | admin logic: validator rules with Indonesian messages, hashed photo names (SHA-256 vs Node's), draft editing, change summary, photo maths |
| `node scripts/supabase-test.mjs` | `supabase start` | migrations, row-level security (tablet / logged-in stranger / owner, incl. `ping()` and the admin's own calls refused for a non-owner), the admin data layer (autosave conflicts, publish, rollback, hashed upload, photo cleanup), backup → restore, tablet sync |
| `npm run test:routes` | `npm run build` first | `/admin`, `/admin/`, `/admin/<path>` serve the admin page and `/` the tablet menu in `npm run dev`, `npm run preview` and under the `vercel.json` rules (compiled with Vercel's own `@vercel/routing-utils`), incl. the `noindex` header and that asset files stay files |
| `npm run test:pwa` | `supabase start` | the installed app: Chrome's installability check (manifest, icons, service worker), sync, then **offline reload** (app shell, synced menu + photos, fonts; `/admin` not cached), app update waiting during browsing and taking over at the idle reset together with a new menu, branch kept on relaunch (also offline) + the debug box's branch panel, wake lock (and silent without the API) |
| `node scripts/admin-e2e.mjs` | `supabase start`; WebKit once: `npx playwright-core install webkit` | `/admin` in Chrome: non-owner message, autosave, cut-out + photo upload (incl. Safari's WebAssembly path), Pratinjau, Terbitkan, rollback, logout. Pratinjau → "Kembali" in Chrome **and WebKit (Safari)**, portrait + landscape: unsaved edit and scroll kept, after a reload, opened directly (no history), "Tab baru"; the preview publishes nothing and never writes the draft. Saves phone/laptop screenshots to `screenshots/admin/` |

Both Supabase scripts reset the LOCAL database first. If `supabase start` fails to pull a
`postgrest` image after `supabase link`, the CLI is using the hosted project's version
(`supabase/.temp/rest-version`); move that file aside while working locally.
