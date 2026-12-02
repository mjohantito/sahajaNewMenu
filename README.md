# Kedai Kopi Bersahaja: menu digital

Explore-only menu for a landscape tablet (Huawei MatePad SE 11). Read-only, in Indonesian,
works offline. No ordering, cart or backend.

## Run

```bash
npm install
npm run dev        # http://localhost:5173 (also shown with a LAN address for the tablet)
npm run build      # production build in dist/
npm run preview    # serve the production build
```

To open the dev server on the tablet, connect the tablet to the same Wi-Fi as this computer
and open the "Network" URL that `npm run dev` prints (e.g. `http://192.168.1.20:5173`).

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

All content lives in **`src/data/menu.json`**. Edit it, save, and rebuild (`npm run build`).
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
tablets fall back to the newest still-published one.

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

On your computer:

5. Fill in `.env.local` (table above).
6. Apply the migrations with the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started):
   ```bash
   supabase login
   supabase link --project-ref <ref>     # <ref> = the part before .supabase.co; asks for the database password
   supabase db push                      # applies supabase/migrations in order
   ```
   Without the CLI: open the dashboard's SQL Editor and run each file in
   `supabase/migrations/` in order (oldest first).
7. Fill the project from the current `menu.json` and add the branches:
   ```bash
   npm run seed -- --branches "cabang-satu:Cabang Satu,cabang-dua:Cabang Dua"
   ```
   This uploads the images, publishes `menu.json` as version 1, makes it the admin draft, adds
   the branches and allowlists `OWNER_EMAIL`. Running it again changes nothing except
   re-uploading images (`--force` publishes `menu.json` as a new version).
8. `npm run dev`, then hold the brand for 3 seconds: the debug box should show
   "sinkron: siap" or "terbaru" and, after 2 minutes idle, "menu: versi 1 (tersimpan)".

To allow another e-mail to edit later, run this in the SQL Editor (and create the login as in
step 3): `insert into public.admin_users (email) values ('nama@contoh.com');`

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
2. **Set up the new project:** steps 1–4 of "Setting up a new project" in the new account,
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
  the tablets. They pick up the redeployed app (step 5d), keep showing their stored menu,
  download the latest published menu and all its photos from the new project, even if the
  version number is the same, and switch at the next idle reset. If the download fails they
  keep the old menu and retry.
- **Different web address** (e.g. a new `*.vercel.app` name): an installed app belongs to its
  address, so each tablet must open the new address once with `?branch=<code>` and be
  installed again (see 5d); the old one can be removed. Until its first sync it shows the
  menu built into the app.

### Local Supabase (for development and tests)

With Docker running, `supabase start` runs a local copy of Supabase with these migrations
(sign-ups off, see `supabase/config.toml`). `node scripts/supabase-test.mjs` resets that
local database and checks the migrations, the row-level security rules (as a tablet, as a
logged-in stranger and as the owner), seed, backup → wipe → restore, and a tablet syncing
from it. It never touches a hosted project. `supabase stop` shuts it down.
