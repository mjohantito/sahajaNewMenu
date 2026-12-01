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
      "thumb": "images/es-kopi-susu-600.webp", // optional smaller copy for cards (~600x600)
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

- Put photos in **`public/images/`** and point `"image"` at them (`"images/name.webp"`).
- Format: **WebP** (quality ~80). JPEG also works but is larger.
- Size: **square**. `image` about **1000x1000 px** (big hero photo). Optional `thumb` about
  **600x600 px** (grid and recommendation cards); without `thumb` the cards use `image`.
  Aim for under ~150 KB per hero photo and ~60 KB per thumb so scrolling stays smooth.
- Center the food/drink with some space around it; corners get rounded.
- The current images are generated placeholders (marked "FOTO CONTOH"), made by
  `node scripts/gen-placeholders.mjs`. Replace them with real photos one by one.

Convert a photo to WebP, e.g. with `cwebp -q 80 -resize 1000 1000 foto.jpg -o public/images/es-kopi-susu.webp`
and `cwebp -q 78 -resize 600 600 foto.jpg -o public/images/es-kopi-susu-600.webp` for the thumb
(from the `webp` package: `brew install webp`), or export as WebP from Photoshop/Figma/Squoosh.
