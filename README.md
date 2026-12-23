# Company Search — Web Application

A fast, accessible, zero-framework company search web application built to search **600 sample companies** by current name, former name, company number (CIN), or close spelling. Built with plain HTML, CSS, and JavaScript (no bundler, no backend).

> **Sample data notice:** Every company in `companies.csv` is made up for demonstration. This application is not affiliated with FileSure or any government body, and status dates are not provided.

## Links
- **Live demo:** [https://filesureassignment.vercel.app/](https://filesureassignment.vercel.app/)
- **Repository:** [https://github.com/divyanshgangurde/filesureassignment](https://github.com/divyanshgangurde/filesureassignment)
- **AI chat logs:** [ai-chats/README.md](ai-chats/README.md) *(index covering Claude share link, Antigravity transcript export, and Muse conversation summary)*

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
- Active filters appear as removable chips alongside **Clear all**, persist when the query changes, and never alter ranking order.
- **Phone (`< 900px`):** Filter bottom sheets with fading backdrop, checkboxes, **Clear**, and **Apply**.
- **Laptop (`≥ 900px`):** Sticky left sidebar (`232px`) applying immediately.

### Interactive design & stability
- **Interactive hero background (background only):** Pink-to-lavender gradient with a DPI-scaled `<canvas>` plus/star field (`#9C4FAE` / `#843E96`). On laptop/desktop, a soft purple radial glow follows the cursor and nearby marks brighten subtly behind completely stationary content. On touch devices, a gentle ambient glow drifts behind fixed content without interfering with scroll or tap. Includes a pure CSS SVG fallback if canvas/JS fails.
- **Zero movement on text boxes:** Every header, hero heading, search panel, input, chip, explanation card, result card, filter control, active-filter chip, detail panel, bottom sheet, empty state, and footer remains fixed in place (`transform: none`). Hover and focus feedback uses colour, border, background tint, and shadow only.
- **Opacity-only transitions & micro-interactions:** Results, filter updates, active filter chips, mobile filter sheet, and laptop detail panel fade in/out using `opacity` only (no sliding, lifting, scaling, or stagger translation). Loading skeletons shimmer internally inside fixed-height boxes. Copy feedback swaps the icon to a check mark and displays a non-reflowing `"Copied"` badge so button and card dimensions never change.
- **Reduced motion & safety:** Zero pulsing/infinite status animations; all decorative background motion and opacity transitions disable cleanly under `prefers-reduced-motion: reduce`.

### Accessibility & responsive verification
- Semantic landmarks, single `h1` per view, visible `2px` purple focus outlines, `44×44px` minimum touch targets, `16px` input font size, keyboard shortcuts (`/` focuses search, `Esc` closes sheet/panel), focus trap in the phone filter sheet, and single `aria-live="polite"` region.
- Verified with **zero horizontal overflow** at `320×640`, `360×800`, `390×844`, `1024×768`, and `1440×900`.

---

## Search examples

| Query | What it demonstrates | Expected result |
|---|---|---|
| `U16488TG1997PTC100685` | Exact CIN (also works with spaces/hyphens) | 1 row (`Number match`) |
| `U16488TG1997PTC100686` | Unknown full CIN (no fuzzy guessing) | 0 rows, `No company has this number.` |
| `101370` | Partial number match | 1 row: Kaveriya Trading, Maharashtra |
| `2023PTC` | Partial number match | 14 rows |
| `Everline Healthcare` | Exact core name lookup | 1 row: Everline Healthcare Private Limited |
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

## Automated tests & QA

All search logic lives in the DOM-free module [search.js](search.js) and is verified by [tests/search.test.mjs](tests/search.test.mjs) (requires Node.js 18+; tested on Node `v24.21.0`).

```powershell
node tests/search.test.mjs
```

- **Unit & acceptance tests:** **28/28 passed** (20/20 acceptance tests `T01`–`T20` from [plan.md](plan.md) + 8 data/edge tests `DATA`, `E01`–`E07`).
- **Syntax checks:** `node --check search.js` and `node --check app.js` passed.
- **Browser checks (`node scripts/capture-screenshots.mjs`):** **0 console errors, 0 page errors, 0 horizontal overflow** across `320×640`, `360×800`, `390×844`, `1024×768`, and `1440×900`; copy feedback leaves button (`44×44px`) and card height unchanged; `prefers-reduced-motion: reduce` disables glow, transforms, and transitions.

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
6. **Zero movement on text-containing boxes.** Every card, panel, chip, button, sheet, and detail view stays fixed in place; only the decorative hero background reacts to the pointer, and UI transitions use colour, border, shadow, and `opacity` only.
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

### Capture screenshots & automated browser checks

Requires Chrome or Edge installed locally (uses Node 24 built-in WebSocket/CDP, zero extra packages):

```powershell
node scripts/capture-screenshots.mjs
```

---

## Deployment

Deployed directly from `main` via **Vercel** with no build step:
- **Framework Preset:** `Other`
- **Root Directory:** `./`
- **Build Command:** *(empty)*
- **Output Directory:** `.` *(root)*
- **Live URL:** [https://filesureassignment.vercel.app/](https://filesureassignment.vercel.app/)

Any push to `origin/main` triggers an automatic Vercel redeployment.

---

## AI chat logs

See [`ai-chats/README.md`](ai-chats/README.md) for the AI-assistance index:
- **Claude** (planning & design): external share link
- **Antigravity** (build, QA & finalization): [`ai-chats/antigravity-chat.md`](ai-chats/antigravity-chat.md) *(verbatim export of user prompts & assistant replies; omitted hidden/binary items noted in file)*
- **Muse** (guidance, animation & QA): [`ai-chats/muse-chat.md`](ai-chats/muse-chat.md) *(conversation summary; earlier excerpt in [`ai-chats/muse-chat-excerpt.md`](ai-chats/muse-chat-excerpt.md))*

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
├── styles.css                    # :root tokens (#9C4FAE/#843E96), hero background glow/plus styles, opacity transitions
├── search.js                     # Pure DOM-free search engine (CSV parser, cleaning, tiers 1–10, close spelling, facets)
├── app.js                        # UI controller (hero canvas, fetch/retry, shimmer, highlighting, sheets/panel, a11y)
├── companies.csv                 # 600 sample companies (unchanged)
├── tests/
│   └── search.test.mjs           # 28 automated tests (20 acceptance + 8 data/edge cases)
├── scripts/
│   └── capture-screenshots.mjs   # Headless Chromium (CDP) screenshot, movement, reduced-motion, and overflow checker
├── screenshots/                  # Verified phone and laptop PNG captures
├── ai-chats/
│   ├── README.md                 # AI chats index (Claude link, Antigravity export, Muse conversation)
│   ├── antigravity-chat.md       # Exported Antigravity session transcript
│   ├── muse-chat.md              # Attached Muse conversation summary
│   └── muse-chat-excerpt.md      # Earlier author-provided Muse excerpt
├── package.json                  # Zero-dependency ESM manifest for npm test
├── plan.md                       # Functional specification and acceptance tests
├── design.md                     # Visual, voice, motion, and accessibility specification
└── .gitignore
```
