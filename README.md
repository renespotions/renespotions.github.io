# Rene's Potions & Lotions website

A simple, one-page product catalog. It shows the products only; there is no ordering or checkout.

## Editing the site

| To change… | Edit this file |
|---|---|
| Products (names, descriptions, ingredients, photos) | `products.js` |
| Product photos | add them to the `images/` folder |
| Colors and fonts | the top of `styles.css` |
| Page text in English and Chinese (headline, story, ordering) | `i18n.js` |
| Garden plants (which ones and where) | `tools/garden.py`, then run `python3 tools/garden.py index.html` |
| Garden sounds / plant reactions | `ambience.js` / `garden-interact.js` |
| 3D product models | `viewer3d.js` |
| Picture shown when the link is texted or posted | `images/share.jpg` (1200 × 630) |

### English / Chinese
The site is in English and Traditional Chinese (繁體中文). The site opens in English. The **中文 / EN** button in the header switches language, and the choice is remembered on that visitor's device.

When you change any text, change both languages:
- products: in `products.js`, each product has `name`, `description` and so on, plus `name_zh`, `description_zh` and so on for Chinese
- the rest of the page: in `i18n.js`, under `en` and `zh`

To share a link that opens straight in one language, add `?lang=zh` or `?lang=en`, for example `https://renespotions.github.io/?lang=zh`.

### Adding a product
1. Upload the photo to `images/`, e.g. `images/lavender-lotion.jpg`. Landscape photos (4:3) look best.
2. In `products.js`, copy one `{ ... }` block, paste it at the end of the list, and fill in the name, category, image path and description. Leave out the `model3d` line unless a 3D model has been made for it.

If a photo is missing, a "Photo coming soon" placeholder is shown.

When replacing a photo, give the new file a new name (for example `tallow-balm-3.jpg`) and update it in `products.js`, so visitors don't keep seeing the old one.

## Putting it online (GitHub Pages, free)
1. On GitHub, open the repo, then go to **Settings → Pages**.
2. Under "Build and deployment", set **Source** to *Deploy from a branch*, then choose **main** and **/ (root)**. Click **Save**.
3. After a minute or two the site will be live at
   `https://renespotions.github.io/`
