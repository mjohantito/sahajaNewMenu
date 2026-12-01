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

Instructions for editing `src/data/menu.json` and the product photos arrive in phase 2.
