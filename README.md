# Where did it come from Bible (3D Interactive Web & Mobile App)

Explore the ancient manuscripts behind every verse and word of the Bible in an interactive 3D cosmos—prioritizing the **Dead Sea Scrolls** and oldest extant papyri first.

## Features
- **3D Cosmic Landing & Tendrils**: Rotating leather-bound 3D Bible with luminous age-graded tendrils leading to a swipe-up catalog of 12 key **Codices, Scrolls & Lexicons** rendered as standalone floating 3D books.
- **66 Sculpted Blender `.glb` Scrolls + Northern-Lights Holograms**: Exploded horizontal canon timeline sized by book length and median source antiquity, with 66 bespoke book holograms, Phone/Tablet/Full presets, and true `0°/90°/180°/270°` screen rotation.
- **Middle-Chapter Vertical Scroll Reader**: Opens each book to its central chapter with photorealistic **Blender Cycles** roller/finial/deckle edges, horizontal chapter-swipe rotation, and word-tap provenance inspection.
- **Dead Sea Scrolls & Oldest-Source Priority**:
  - Exact-pixel word highlighting across **616,073 word boxes** covering **31,061 / 31,102 verses** (including all **54 columns / 66 chapters / 1,292 verses** of the **Great Isaiah Scroll `1QIsaᵃ`, c. 125 BCE**, plus Leningrad Codex, Codex Vaticanus, Codex Sinaiticus, and early papyri `P52`, `P66`, `P46`, `P75`, Ketef Hinnom, Nash Papyrus, `4QGenᵍ`, `11QPsᵃ`, `1QpHab`).
  - **Exact-Match-Only** manuscript photography (no unrelated generic specimen photos), paired with an **Earliest Surviving Source** priority banner and compact oldest-first **Contributing Sources Bookshelf** with 1-tap `← Back to <Book> <Ch>:<V>` return.
- **19,570-Lemma Hebrew/Aramaic/Greek Lexicon** & **5-Era Historical English Translation Propagation** (Tyndale 1526 → Geneva 1599 → KJV 1611 → YLT 1862 → ASV 1901 → WEB/BSB/ESV).
- **Capacitor 6 Native Wrappers** ready for Android & iOS (`npx cap sync`).

## Run Locally
```bash
npm install
npm run dev
```

## Build & Sync Native Mobile
```bash
npm run build
npx cap sync
```

## GitHub Pages (1-Step Auto-Deploy)
This repository includes [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml), which builds a 100% static, subpath-safe bundle (`VITE_BASE_PATH="/<repo>/"`) with zero backend dependencies on every push to `main`.

1. On GitHub, open **Settings -> Pages -> Source: GitHub Actions**.
2. Push to `main` (or trigger **Actions -> Deploy to GitHub Pages -> Run workflow**) to publish at `https://<user>.github.io/<repo>/` (e.g. `https://joeyspinny.github.io/SOURCES-Bible-Mobile/`).

