# BY FARA

A local, catalogue-led storefront for BY FARA FZC LLC. The launch edit includes 16 styles across Pyjama Sets, Nightdresses, Loungewear and the Plus-Size Collection.

## Run locally

Use Node.js 22 LTS or newer with npm.

```powershell
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). To build and run the production version:

```powershell
npm run lint
npm run build
npm run typecheck
npm run start
```

Set `SITE_URL` to the client’s verified origin before the production build so Open Graph image URLs resolve to public pages on that origin.

## Catalogue and photography

- `scripts/import_catalogue.py` inventories the PDF with PyMuPDF, records each embedded image’s page coordinates and exports only the curated photos as WebP. It also trims the supplied logo’s transparent margins and derives the favicon from its monogram.
- `scripts/curation.json` binds the public launch styles to PDF page numbers, model numbers and image references. Display names and descriptions are based on visible product details. Colour names in quick view are transcribed from the catalogue where it lists them.
- `src/data/products.json` is generated customer-facing data. The frontend reads it through `src/data/catalogue.ts`. Brand details and collection covers live in `src/data/brand.ts`.
- `src/data/card-framing.json` selects and frames the 3:4 card images. After adjusting a dedicated crop, run `python scripts/export-card-thumbnails.py` with Pillow installed. The script only writes card thumbnails. Quick view and the lightbox read the complete photos in `public/images/products/`.
- `private/catalogue-source.json` holds the internal inventory, including wholesale prices in AED per dozen, original catalogue text and candidate image matches. Keep it and the original PDF in private storage. The `private/` directory is gitignored. Share the app source and `public/` assets separately from the internal inventory.

To regenerate the launch export, install the import dependencies in a Python virtual environment, then pass the original files:

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r scripts/requirements.txt
.venv\Scripts\python.exe scripts/import_catalogue.py "C:\path\to\original catalogue.pdf" "C:\path\to\By Fara Monogram Logo.png" --contact-sheets
```

Use `--inventory-only` without a logo to rebuild the internal catalogue index. For additional products, use the inventory’s page and image positions to review each match, add the approved entry to `scripts/curation.json` and rerun the export. Geometric matches for future imports are candidates until reviewed against the catalogue. When retiring a style, remove its old WebPs as well as its curation entry.

## Reproduce browser QA

With the production server running, use installed Chrome or install the Playwright browser with `npx playwright install chromium`.

```powershell
$env:PLAYWRIGHT_CHANNEL = "chrome"
node scripts/verify-storefront.mjs
```

When using Playwright’s bundled Chromium, omit the `PLAYWRIGHT_CHANNEL` setting. Use `PREVIEW_URL` to test another port. The script checks seven viewport widths, exercises the storefront and checks for private catalogue content in public responses and assets. It saves full-page screenshots under `screenshots/`.
