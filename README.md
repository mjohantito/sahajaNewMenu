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
