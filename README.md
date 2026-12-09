# Rene's Potions & Lotions website

A simple, one-page product catalog. It shows the products only; there is no ordering or checkout.

## Editing the site

| To change… | Edit this file |
|---|---|
| Products (names, descriptions, ingredients, photos) | `products.js` |
| Product photos | add them to the `images/` folder |
| About text, contact details, headline | `index.html` (look for `PLACEHOLDER` comments) |
| Colors and fonts | the top of `styles.css` |

### Adding a product
1. Upload the photo to `images/`, e.g. `images/lavender-lotion.jpg`. Landscape photos (4:3) look best.
2. In `products.js`, copy one `{ ... }` block, paste it at the end of the list, and fill in the name, category, image path and description.

If a photo is missing, a "Photo coming soon" placeholder is shown.

## Putting it online (GitHub Pages, free)
1. On GitHub, open the repo, then go to **Settings → Pages**.
2. Under "Build and deployment", set **Source** to *Deploy from a branch*, then choose **main** and **/ (root)**. Click **Save**.
3. After a minute or two the site will be live at
   `https://renespotionsandlotions-sketch.github.io/website/`
