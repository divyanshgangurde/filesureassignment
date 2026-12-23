# Company Search — Web Application

A fast, accessible, zero-framework company search web application built for the assignment to search **600 sample companies** by current name, former name, company number (CIN), or close spelling. Built with plain HTML, CSS, and JavaScript (no bundler, no backend).

> **Sample data notice:** Every company in `companies.csv` is made up for demonstration. This application is not affiliated with FileSure or any government body, and status dates are not provided.

## Links
- **Live demo:** **Pending — update after Vercel deployment**
- **Repository:** [github.com/divyanshgangurde/filesureassignment](https://github.com/divyanshgangurde/filesureassignment)
- **AI chat logs:** [ai-chats/README.md](ai-chats/README.md) *(full unedited AI chats to be added here)*

---

## Features

### Search & ranking
- **Input cleaning:** Drops leading `M/s`, strips punctuation, collapses whitespace, maps `pvt` → `private` and `ltd` → `limited`, and removes suffixes to form core words while keeping `india`.
- **Company number (CIN) lookup:**
  - Full number match (`[UL]`, 5 digits, 2 letters, 4 digits, 3 letters, 6 digits) ignoring spaces and hyphens.
  - Unknown full numbers strictly report `No company has this number.` (never suggests a near number).
  - Partial match for any single alphanumeric word of 4+ characters containing at least one digit (e.g. `101370`, `2023PTC`).
- **10-tier ranking:** Each company appears once in its best tier:
  1. Number match / Number contains
  2. Exact current name (including suffix)
  3. Exact current name, suffix differs or omitted
  4. Exact former name (including suffix)
  5. Former name (core words equal)
  6. Current core name starts with query (spaced or spaces removed)
  7. All query words in current name (any order; last word may be a prefix)
  8. Former name matches by rule 6 or 7
  9. Close spelling of current name
  10. Close spelling of former name
- **Tie-breaking within a tier:** Status (`Active` → `Under Liquidation` → `Amalgamated` → `Strike Off`), then name A–Z, incorporation date (newest first), and company number.
- **Close spelling fallback:** Uses Damerau-Levenshtein distance (neighbouring letter swaps count as 1 edit; allowed edits: 0 for ≤4 chars, 1 for 5–7 chars, 2 for ≥8 chars; prefix allowed on last word if ≥5 chars). Runs **only when tiers 1–8 return nothing** and **before** filters are applied.

### Filters
- Multi-select **State** (10 values) and **Status** (4 values): OR within a filter, AND between filters.
- Option counts reflect the active query and the **other** filter.
- Active filters appear as removable chips that animate in/out, persist when the query changes, and never alter ranking order.
- **Phone (`< 900px`):** Slide-up bottom sheets with fading backdrop, checkboxes, **Clear**, and **Apply**.
- **Laptop (`≥ 900px`):** Sticky left sidebar (`232px`) applying immediately.

### Interactive design & animations
- **Interactive hero background:** Pink-to-lavender gradient with a DPI-scaled `<canvas>` plus/star field (`#9C4FAE` / `#843E96`). On laptop/desktop, a soft purple radial glow follows the cursor, nearby marks brighten and scale smoothly, and the gradient, canvas, and floating cards shift with subtle pointer parallax. On touch devices, a gentle ambient glow wave drifts without blocking scroll or tap. Includes a pure CSS SVG fallback if canvas/JS fails.
- **Search panel polish:** Focus animates border colour, shadow, and a soft outer purple glow ring; **Search** lifts on hover and compresses on press; example chips lift with a border/tint shift; the clear (`×`) button fades and scales in/out cleanly; explicit searches show a brief GPU-composited skeleton shimmer with zero layout shift.
- **Result cards:** Staggered fade-and-lift entrance capped to the first 10 visible cards (`<li>` wrapper decoupled from `<article>:hover` so lifting works smoothly even right after entry), hover/focus elevation with purple border and left accent bar, and gentle crossfade on filter changes without scroll jumping.
- **Filter & detail transitions:** Mobile bottom sheet slides up smoothly with a fading backdrop; laptop detail panel slides/fades in from the right; active filter chips animate in on add and out on remove; closing detail views restores focus accurately without scroll jump.
- **Micro-interactions & accessibility:** Copy button animates its icon into a check mark with `"Copied"` feedback; clear hover/active/focus states on all controls; similar-name warnings use icon + left bar + text (never colour alone); zero pulsing/infinite status animations; all motion runs with `transform`/`opacity` and disables cleanly under `prefers-reduced-motion: reduce`.

### Accessibility & responsive verification
- Semantic landmarks, single `h1` per view, visible `2px` purple focus outlines, `44×44px` minimum touch targets, `16px` input font size, keyboard shortcuts (`/` focuses search, `Esc` closes sheet/panel), focus trap in the phone filter sheet, and single `aria-live="polite"` region.
- Verified with **zero horizontal overflow** at `320×640`, `360×800`, `390×844`, `1024×768`, and `1440×900`.

---

## Search examples

Try these queries (or tap the example chips on the start screen):

| Query | What it demonstrates | Expected result |
|---|---|---|
| `U16488TG1997PTC100685` | Exact CIN (also works with spaces/hyphens) | 1 row (`Number match`) |
| `U16488TG1997PTC100686` | Unknown full CIN (no fuzzy guessing) | 0 rows, `No company has this number.` |
| `101370` | Partial number match | 1 row: Kaveriya Trading, Maharashtra |
| `2023PTC` | Partial number match | 14 rows |
| `Manthan Steels` | Match strength beats status | 2 rows: Everline Healthcare (Amalgamated, former name) ranked first |
| `Harbourly Electricals Limited` | Former-name suffix ranking | 7 rows: Gujarat exact, Rajasthan suffix-differs, then Yashodeep Foods (`Exact former name`) |
| `Jaldhara Healthcare Pvt Ltd` | Suffix normalization (`pvt`/`ltd`) | 5 rows: 3 current, then 2 former |
| `Udayan Healthcare` | Current vs former name order | 5 rows: former-name hit last |
| `M/s Manthan Logistics` | Leading `M/s` stripped; `India` kept | 7 rows: `India` row last |
| `ChandikaTextiles` | Joined-space prefix matching | 5 rows |
| `Yashodip Agro` | Close spelling fallback | 7 rows with amber banner & `Close spelling` labels |
| `Vasundhara` | Close spelling across current & former | 37 rows (31 current, 6 former) |
| `Agra` | Short words (`≤ 4` chars) never fuzzy-guess | 0 rows |
| `india` | `india` kept as core word + pagination | 211 rows (124 Active), first 20 shown |
| `Manthan Logistics` + Telangana + Active | Multi-select filters | `2 of 7 companies` |
| `Sahyadriya Healthcare` + Kerala | Filtered-to-zero recovery | `0 here, 3 without filters.` |

---

## Automated tests

All search logic lives in the DOM-free module [search.js](search.js) and is verified by [tests/search.test.mjs](tests/search.test.mjs) (requires Node.js 18+; tested on Node `v24.21.0`).

```powershell
node tests/search.test.mjs
```

**Latest run: 28/28 passed (0 failed)**
- **20/20** acceptance tests from [plan.md](plan.md) (`T01`–`T20`)
- **8/8** data integrity and edge-case tests (`DATA`, `E01`–`E07`)
- Syntax checks (`node --check search.js`, `node --check app.js`): **passed**
- Headless browser checks (`node scripts/capture-screenshots.mjs`): **0 console errors, 0 page errors, 0 horizontal overflow**

---

## Screenshots

### Phone (`390×844`)

| Start | Duplicate results (`Manthan Logistics`) | Sticky search (scrolled) |
|---|---|---|
| ![Phone start screen](screenshots/phone-start.png) | ![Phone results](screenshots/phone-results.png) | ![Phone sticky search](screenshots/phone-sticky.png) |

| Former name (`Manthan Steels`) | Detail screen | Close spelling (`Yashodip Agro`) | Filter bottom sheet | No match |
|---|---|---|---|---|
| ![Phone former-name result](screenshots/phone-former-name.png) | ![Phone detail view](screenshots/phone-detail.png) | ![Phone close spelling](screenshots/phone-close-spelling.png) | ![Phone filter sheet](screenshots/phone-filter-sheet.png) | ![Phone no match](screenshots/phone-no-match.png) |

### Laptop (`1440×900`)

| Start | Hero glow, focus & chip hover | Results & card hover (`Harbourly Electricals Limited`) |
|---|---|---|
| ![Laptop start screen](screenshots/laptop-start.png) | ![Laptop hero hover](screenshots/laptop-hero-hover.png) | ![Laptop results](screenshots/laptop-results.png) |

| Detail side panel | Filters active (`2 of 7 companies`) | No match |
|---|---|---|
| ![Laptop detail panel](screenshots/laptop-detail.png) | ![Laptop filters active](screenshots/laptop-filters.png) | ![Laptop no match](screenshots/laptop-no-match.png) |

---

## Design decisions

1. **Match strength always beats company status.** Searching `Manthan Steels` ranks an Amalgamated company first because `Manthan Steels Pvt Ltd` was its exact former core name, ahead of a newer partial current-name match.
2. **Exact suffix ranking applies to former names too.** Searching `Harbourly Electricals Limited` ranks `Exact former name` (`Harbourly Electricals Limited`) ahead of two `Private` former names.
3. **Close spelling runs before filters.** This ensures a filter hiding valid fuzzy matches shows `0 here, N without filters.` instead of misleadingly saying no company exists.
4. **Independent identity & honest copy.** Clean `Company search` header with no copied logo, shield, headline, or branding assets, no "verified/official/live" claims, and one discreet footer disclaimer stating the dataset is made up and unaffiliated with FileSure or any government body.
5. **Safe highlighting without `innerHTML`.** Matched substrings and close-spelling words are wrapped in `<mark>` using DOM text nodes only.
6. **Decoupled card entrance & hover lift.** Staggered entrance animations live on the `<li>` wrapper rather than `<article class="company-card">`, so `animation-fill-mode: both` never overrides card `:hover` elevation.
7. **Brand palette & WCAG AA contrast.** Uses `#9C4FAE` / `#843E96`:

| Foreground / Background | Ratio | WCAG AA |
|---|---|---|
| White on `--brand` (`#9C4FAE`) | **5.07:1** | PASS |
| White on `--brand-strong` (`#843E96`) | **6.75:1** | PASS |
| `--brand` (`#9C4FAE`) on white | **5.07:1** | PASS |
| `--brand-strong` (`#843E96`) on `--brand-tint` (`#F4E9F9`) | **5.74:1** | PASS |
| `--ink` (`#17151C`) on `--mark` (`#FFEB8A`) | **15.08:1** | PASS |
| `--muted` (`#5B5766`) on white / `--hero-from` (`#FDEFF6`) | **7.00:1 / 6.28:1** | PASS |
| `--control` (`#85808F`) on white (input border) | **3.83:1** | PASS (UI ≥ 3:1) |
| Status pills (Active / Under Liq / Amalgamated / Strike Off) | **5.73–6.50:1** | PASS |

---

## Run locally

Because the browser loads `companies.csv` with `fetch()`, serve the folder over HTTP (do not open `index.html` via `file://`).

```powershell
python -m http.server 8000
```

Or with Node:

```powershell
npx --yes serve . -l 8000
```

Then open `http://localhost:8000`.

### Capture screenshots & animation checks

Requires Chrome or Edge installed locally (uses Node 24 built-in WebSocket/CDP, zero extra packages):

```powershell
node scripts/capture-screenshots.mjs
```

---

## Deploy

### Vercel (recommended)
1. Push the repository to `https://github.com/divyanshgangurde/filesureassignment`.
2. In the [Vercel dashboard](https://vercel.com/new), click **Add New → Project** and import **`divyanshgangurde/filesureassignment`**.
3. Configure:
   - **Framework Preset:** `Other`
   - **Root Directory:** `./`
   - **Build Command:** *(leave empty)*
   - **Output Directory:** `.` *(leave empty / root)*
4. Click **Deploy**.
5. Once live, replace the **Live demo** line at the top of this README with the deployed `.vercel.app` URL.

### GitHub Pages (alternative)
1. Open repository **Settings → Pages**.
2. Set **Source** to **Deploy from a branch**.
3. Choose branch **`main`** and folder **`/ (root)`**, then click **Save**.
4. Ensure `companies.csv` stays alongside `index.html`, `styles.css`, `search.js`, and `app.js`.

---

## AI chat logs requirement

Full, unedited AI chat transcripts used during design, implementation, testing, and review belong in [`ai-chats/`](ai-chats/). See [ai-chats/README.md](ai-chats/README.md) for details.

---

## Sample data & limitations

- **Sample dataset only:** `companies.csv` contains 600 synthetic rows. Do not use results as legal, compliance, or due-diligence advice.
- **No external or government source:** Not affiliated with FileSure, MCA, or any government body.
- **Fields not present in the CSV (never invented):** No directors, director search, registered office address, city, status effective date, compliance scores, filing history, due dates, or penalties.
- **Intentionally out of scope:** Share button, URL-persisted search state, and dark mode.

---

## Project structure

```text
.
├── index.html                    # Semantic HTML shell, header, hero canvas/sticky bar, filters, detail view, footer
├── styles.css                    # :root tokens (#9C4FAE/#843E96), gradient/glow/plus styles, responsive layout, animations
├── search.js                     # Pure DOM-free search engine (CSV parser, cleaning, tiers 1–10, close spelling, facets)
├── app.js                        # UI controller (hero canvas/parallax, fetch/retry, shimmer, highlighting, sheets/panel, a11y)
├── companies.csv                 # 600 sample companies (unchanged)
├── tests/
│   └── search.test.mjs           # 28 automated tests (20 acceptance + 8 data/edge cases)
├── scripts/
│   └── capture-screenshots.mjs   # Headless Chromium (CDP) screenshot, hover, reduced-motion, and overflow checker
├── screenshots/                  # Verified phone and laptop PNG captures
├── ai-chats/
│   └── README.md                 # Note for full unedited AI chat logs
├── package.json                  # Zero-dependency ESM manifest for npm test
├── plan.md                       # Functional specification and acceptance tests
├── design.md                     # Visual, voice, motion, and accessibility specification
└── .gitignore
```
