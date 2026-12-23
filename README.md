# Company search — prototype

Static HTML/CSS/JavaScript prototype for searching 600 **made-up** companies by current name, former name, company number (CIN), or close spelling. Built with zero frameworks, zero bundlers, and no backend.

> **Sample data notice:** These companies are made up. Not affiliated with FileSure or any government body. Status date is not provided.

## Links
- **Live demo:** `<LIVE_URL_PLACEHOLDER>`
- **Repository:** https://github.com/divyanshgangurde/filesureassignment
- **AI chat logs:** See [ai-chats/README.md](ai-chats/README.md) (full unedited chats to be added)

## Files

```
.
├── index.html                    # Semantic HTML structure, header, hero/sticky bar, filters, detail view, footer
├── styles.css                    # Design tokens (:root), #9C4FAE/#843E96 palette, hero gradient & plus pattern, motion, reduced-motion
├── search.js                     # Pure search logic module (no DOM code): CSV parser, cleaning, tiers 1–10, close spelling, facets
├── app.js                        # UI controller: fetch/retry, 150ms debounce, safe text-node highlighting, sheets/panel, copy, a11y
├── companies.csv                 # 600 made-up companies (unchanged)
├── tests/
│   └── search.test.mjs           # Automated acceptance tests (20/20 from plan.md + edge cases)
├── scripts/
│   └── capture-screenshots.mjs   # Headless Chromium (CDP) screenshot, sticky-bar, and overflow check script
├── screenshots/                  # Phone (390×844) and laptop (1440×900) captures
├── ai-chats/
│   └── README.md                 # Placeholder note for full unedited AI chat transcripts
├── package.json                  # Zero-dependency ESM manifest for Node test script
├── plan.md                       # Functional spec and acceptance tests
├── DESIGN.md                     # Visual, copy, motion, and accessibility spec
└── .gitignore
```

## Run locally

Because the browser loads `companies.csv` with `fetch()`, serve the folder with any local static web server (do not open `index.html` via `file://`).

Using Python 3:
```powershell
python -m http.server 8000
```

Or using Node:
```powershell
npx --yes serve . -l 8000
```

Then open `http://localhost:8000`.

### Keyboard shortcuts (laptop)
- `/` focuses the search input.
- `Enter` runs the search immediately.
- `Esc` closes the filter sheet or detail panel and restores focus.

## Run tests

Requires Node.js 18+ (tested on Node v24.21.0). Zero packages to install.

```powershell
node tests/search.test.mjs
```

Or:
```powershell
npm test
```

## Capture screenshots

With Chrome or Edge installed locally:

```powershell
node scripts/capture-screenshots.mjs
```

Screenshots are saved to `screenshots/`, and the script checks horizontal overflow at `320×640`, `360×800`, `390×844`, `1024×768`, and `1440×900` plus sticky compact search position after scrolling.

## Deploy (not deployed yet — do not push/deploy until ready)

Pure static site with no build step; serve the repository root as-is so `companies.csv` loads alongside `index.html`, `styles.css`, `search.js`, and `app.js`.

### Option A: GitHub Pages
1. Create a new GitHub repository and add the remote:
   ```powershell
   git remote add origin https://github.com/divyanshgangurde/filesureassignment.git
   git branch -M main
   git push -u origin main
   ```
2. In GitHub, open **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Select branch **`main`** and folder **`/ (root)`**, then click **Save**.
5. Once published, update `<LIVE_URL_PLACEHOLDER>` above (typically `https://<username>.github.io/<repo>/`).

### Option B: Vercel
1. Push the repository to GitHub (steps 1 above), or install Vercel CLI (`npm i -g vercel`).
2. In the Vercel dashboard, click **Add New → Project** and import `https://github.com/divyanshgangurde/filesureassignment`.
3. Set:
   - **Framework Preset:** `Other`
   - **Build Command:** *(leave empty)*
   - **Output Directory:** `.` (root)
4. Click **Deploy** (or run `vercel --prod` locally once approved).
5. Update `<LIVE_URL_PLACEHOLDER>` above with the assigned `.vercel.app` URL.

## Addendum overrides applied
- **Brand colours:** `--brand: #9C4FAE` (5.07:1 with white), `--brand-strong: #843E96` (6.75:1 with white; 5.74:1 on `--brand-tint` `#F4E9F9`), hero plus-pattern SVG updated to `#9C4FAE`, `<meta name="theme-color" content="#9C4FAE">`.
- **Instant tab/filter swaps:** Removed transitions/animations from filter triggers, active filter chips, and the mobile filter bottom sheet so filtering swaps immediately.
- **No pulsing status:** Confirmed zero looping/infinite/pulsing animations anywhere in CSS or JS.
- **Sticky compact search after hero:** Verified `.search-section.is-compact` sticks at `top: 0` when scrolled on both phone (`390×844`) and laptop (`1440×900`).

## Implemented scope
- Cleaning: drops leading `M/s`, strips punctuation, maps `pvt` → `private` and `ltd` → `limited`, removes suffixes for core words while keeping `india`.
- Company number: exact match (spaces/hyphens stripped), strict unknown full-number message (no near-number suggestions), partial match (≥4 alphanumeric chars with ≥1 digit).
- Ranking tiers 1–10 with status → name A–Z → incorporated (newest first) → company number ordering within tiers.
- Close spelling fallback (Damerau-Levenshtein with neighbouring swaps = 1 edit) runs only when tiers 1–8 return nothing, **before** filters are applied.
- Multi-select State and Status filters with OR within group, AND between groups, live counts reflecting query + the other filter, removable chips, and persistence across query changes.
- All states: Start, 1 char, suffix-only, loading, CSV load error with Retry, results (20 + Show more), close spelling banner, filtered-to-zero (`0 here, N without filters.`), no match, unknown full number, and over-100-char handling (embedded CIN or first 100 chars).
- Accessibility & motion: 44×44 px touch targets, 16 px input, visible focus outline, single polite live region, focus trap in phone bottom sheet, and functional `< 200ms` transitions respecting `prefers-reduced-motion: reduce`.
- No FileSure logo, mark, name in the title, or copied headline; no dark mode, URL state, or share button.
