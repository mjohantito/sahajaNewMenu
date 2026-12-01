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
- The steam is positioned for a cup centred in a square cut-out, like the placeholders.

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
- In development, the browser console warns about unknown `categoryId` or `recommendationIds`.
- Product order in the file is the order in the grid.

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

- Put photos in **`public/images/`** and point `"image"` at them (`"images/name.webp"`).
- Format: **WebP** (quality ~80). JPEG also works but is larger.
- Size: **square**. `image` about **1000x1000 px** (big hero photo). Optional `thumb` about
  **600x600 px** (grid and recommendation cards); without `thumb` the cards use `image`.
  Aim for under ~150 KB per hero photo and ~60 KB per thumb so scrolling stays smooth.
- The current images are generated placeholders (cut-outs, plus one "photo" example
  marked "FOTO CONTOH" for Kopi V60), made by
  `node scripts/gen-placeholders.mjs`. Replace them with real photos one by one.

Convert a photo to WebP, e.g. with `cwebp -q 80 -resize 1000 1000 foto.jpg -o public/images/es-kopi-susu.webp`
and `cwebp -q 78 -resize 600 600 foto.jpg -o public/images/es-kopi-susu-600.webp` for the thumb
(from the `webp` package: `brew install webp`), or export as WebP from Photoshop/Figma/Squoosh.
