# DESIGN.md: company search prototype, in the manner of FileSure

Companion to `plan.md`. **This file changes appearance and wording only.** Search rules, tiers, ordering, counts and scope stay as `plan.md` defines them. If the two disagree, `plan.md` wins.

## 0. How much of this is real

Text of the FileSure pages was read on 23 Dec 2026. No page was rendered and no stylesheet was read. Visual and motion details marked **[R]** come from the project owner's written notes on a 17-second recording of filesure.in. The recording was **not viewed** while writing this file (the Drive link needs sign-in), so nothing here is sampled or timed from it.

Tags:
- **[O-n]** observed in the text of source n
- **[R]** reported by the owner from the recording
- **[I]** inferred or chosen here, including every hex value

| n | Source | Domain or publisher check |
|---|---|---|
| S1 | https://www.filesure.in/ | filesure.in |
| S2 | https://www.filesure.in/tools/compliance-check | filesure.in |
| S3 | https://api.filesure.in/ | filesure.in subdomain |
| S4 | https://play.google.com/store/apps/details?id=in.filesure&hl=en_IN | Publisher: FileSure India Private Limited |
| S5 | https://apps.apple.com/in/app/filesure/id6759514259 | India store; developer: FileSure India Private Limited |

**Rejected:** the Splunk and ByStorm file-visibility products and the filesure.cloud APK. They share a name only. Accept a future source only if it is on filesure.in or api.filesure.in, or is an app listing published by FileSure India Private Limited.

### Reported from the recording
These replace the earlier blue and navy screenshot description.

| Reported [R] | Our use |
|---|---|
| Brand purple `#8A2BB2` (matches the API theme colour [O-S3]) | `--brand` |
| Pink to lavender hero gradient, faint plus pattern | Search hero |
| White search panel, radius 16, shadow | Search panel |
| Companies / Directors radio switch | **Not used** (`plan.md` has no director search) |
| Purple Search button, chips | Same |
| Floating cards, dense tables and cards | Raised, compact cards |
| Dark footer | Footer |

### Observed, and what we borrow
| Pattern | Source | Our use |
|---|---|---|
| Header with logo, a few links and buttons | [O-S1] | Header with a text title and prototype label |
| Search labelled "Search for:", with a Search button | [O-S1] | Same label and button |
| Example chips under the search | [O-S1] | Three chips from our data |
| Companies / Directors tabs | [O-S1] | **Not used** (no director data) |
| Name or CIN search without sign-in | [O-S2] | No sign-in anywhere |
| Results on the same page | [O-S2] | No page reload |
| Short plain explanation next to each compliance form | [O-S2] | One plain line per status |
| Empty cell instead of ₹0 when a value is unknown | [O-S2] | Never show a made-up zero or placeholder value |
| "Loading…" text | [O-S2] | Loading label |
| Statement of where data comes from, and that accuracy is not guaranteed | [O-S1] [O-S2] | Sample-data notice |
| Independence statement: not a government app, not affiliated | [O-S4] [O-S5] | "Not affiliated" line |
| Short, direct, declarative copy | [O-S1] [O-S3] | Voice, section 1 |
| Pill labels such as "Active" and "Live", check icons | [O-S3] | Status pills |
| Material-style icon names | [O-S3] | Outline icons |

Not observed in page text: card design, result list layout, filters on a search results page, detail page layout on a phone, error messages, motion.

## 1. Voice
- Short sentences. Say what happened, then what to do. [I, following S1 and S3]
- Plain words: "company number (CIN)" at first use. [I]
- No sales copy, exclamation marks, "verified", "official" or "live". Our data is made up. [I]
- Never claim MCA or any government source. [I]

## 2. Logo and identity
- Do not copy FileSure's logo, mark, name, images or exact headline.
- Header title: **Company search** in text, followed by a `PROTOTYPE` tag. [I]
- Do not show app store badges, pricing, sign-up buttons or dead links.

## 3. Colour
`--brand` is reported [R] and matches the API site's theme colour [O-S3]. All other hex values are approximations [I]. Keep them in one `:root` block.

```css
:root {
  --brand: #8A2BB2;        /* buttons, links, focus */
  --brand-strong: #6E1F91; /* hover, pressed */
  --brand-tint: #F4E9F9;   /* chips, selected, notice strip */
  --hero-from: #FDEFF6;    /* pink */
  --hero-to: #F1EAFE;      /* lavender */
  --heading: #1E1433;
  --ink: #17151C;
  --muted: #5B5766;
  --bg: #FAF9FC;
  --surface: #FFFFFF;
  --footer-bg: #17121F;
  --footer-ink: #E9E5F0;
  --line: #E6E0EE;         /* decorative dividers only */
  --control: #85808F;      /* input and control borders */
  --mark: #FFEB8A;
  --shadow: 0 4px 16px rgb(30 20 51 / .08);
  --shadow-raised: 0 10px 28px rgb(30 20 51 / .14);

  --active-fg: #146C43;  --active-bg: #E7F5EC;
  --liq-fg: #855000;     --liq-bg: #FFF2D6;
  --amal-fg: #0B5F66;    --amal-bg: #E0F3F2;
  --strike-fg: #A32020;  --strike-bg: #FCEAEA;
}
```
No dark mode. Re-check contrast after changing any value (4.5:1 text, 3:1 controls).

## 4. Type [I]
Font: `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`. Company numbers: `ui-monospace, Menlo, Consolas, monospace`. No web fonts.

| Token | Size / line | Weight | Use |
|---|---|---|---|
| h1 | 24/32 (laptop 32/40) | 700 | Start screen heading |
| title | 16/22 | 650 | Company name on card |
| detail | 20/28 | 700 | Company name in detail |
| body | 16/24 | 400 | Inputs, text |
| meta | 14/20 | 400 | Card facts |
| small | 12/16 | 600 | Pills, labels |

Use `font-variant-numeric: tabular-nums` for money, dates and counts. Sentence case, except `PROTOTYPE`.

## 5. Spacing, shape, depth [I]
- Spacing: 4, 8, 12, 16, 24, 32, 48 px.
- Radius: 6 (tags), 10 (inputs, buttons), 12 (cards), 16 (sheet top), 999 (pills, chips).
- Floating card style [R]: `--shadow` with a 1px `--line` border; hover or keyboard focus `--shadow-raised`; sheet and panel `--shadow-raised`.
- Page width: max 1120 px, side padding 16 (phone) and 24 (laptop).
- Breakpoint: laptop layout at 900 px and above.

**Density:** compact. A phone card should be at most about 170 px tall without former name or warning, so about three show at once.

## 6. Components

### Header
56 px, white, bottom line. Left: **Company search** + `PROTOTYPE` tag (brand-tint, brand-strong). Under it, a full-width strip in `--brand-tint`, 12/16:
> Sample data. These companies are made up. Not affiliated with FileSure or any government body.

The strip cannot be dismissed. On phone the header and strip scroll away; the search box stays.

### Search hero (start screen)
- Background: `linear-gradient(135deg, var(--hero-from), var(--hero-to))` with a faint plus pattern (CSS or inline SVG, about 6% brand opacity, 24 px grid). [R; values I]
- Content centred, max 720 px. h1 in `--heading`: "Find the right company". Do not reuse FileSure's headline or logo.
- Subline: "Search by name, former name or company number (CIN)."
- White panel, radius 16, `--shadow-raised`, padding 16 phone and 24 laptop [R]. It holds the visible label "Search for:" [O-S1], input, button and chips.
- No Companies / Directors switch.
- Input 48 px high, 1px `--control`, radius 10, placeholder "e.g. Manthan Logistics".
- Clear (✕) button, 44×44, when not empty.
- **Search** button: brand fill, white text. Beside the input on laptop, full width below it on phone.
- Padding above the h1: 48 px laptop, 24 px phone. Search must be visible without scrolling at 360×800.

Once a query runs, the hero collapses to a compact sticky search bar above the results, and focus stays in the input.

### Floating cards [R for presence, I for detail]
- "Floating" means elevation. Nothing drifts or loops.
- Laptop start screen may show up to 3 small static cards beside the panel, explaining "Former names", "Similar names" and "Company status". Hide them below 900 px.

### Footer
`--footer-bg` with `--footer-ink` text [R; values I]. Content only: "Prototype. Sample data, made-up companies. Not affiliated with FileSure or any government body." No link columns, badges or dead links.

### Example chips
Label "Try:". `Manthan Logistics`, `Udayan Healthcare` (former name), `101370` (number). 36 px visual height with 44 px hit area, brand-tint, radius 999. Tap fills and searches. [O-S1 for the pattern]

### Filters [I]
- Phone: two buttons, "State" and "Status", showing a count when set: "State · 2". Bottom sheet with checkboxes, 48 px rows, footer **Clear** and **Apply**. Max height 75% of screen.
- Laptop: left column 232 px, two checkbox groups, applies at once.
- Active filter chips above results: "Telangana ✕", then "Clear all".
- Option counts are optional (`plan.md` lists them as cut if time is short).

### Results line
14/20 muted: "7 companies". With filters: "2 of 7 companies".

### Result card [I]
White, 1px line, radius 12, padding 16, `--shadow`, gap 12 between cards. Order is fixed by `plan.md`:
```
Name (highlighted)                     [status pill]
[match label]
Telangana · Inc. 23 Oct 1997 · Private
U16488TG1997PTC100685                        [Copy]
Paid-up ₹4.29 crore
Formerly: Harbourly Electricals Private Limited
[!] Similar name in this state: 1
```
- Name wraps; never truncate names or numbers.
- On narrow screens the pill drops under the name.
- Dates as `23 Oct 1997`. Money as `₹4.29 crore` or `₹85 lakh`, at most 2 decimals.
- Omit the "Formerly" row when empty.
- The name is the link to the detail; the whole card is clickable, and Copy does not open it.
- Laptop: same content in a denser two-column row, not a table.

### Status pills
Radius 999, padding 2×10, small text, icon plus word, never colour alone.

| Status | Colours | Icon | Plain line (detail view) |
|---|---|---|---|
| Active | active | check circle | Listed as active in this data set. |
| Under Liquidation | liq | hourglass | Being wound up. Its assets are being settled before it closes. |
| Amalgamated | amal | merge arrows | Merged into another company. This data does not say which. |
| Strike Off | strike | crossed circle | Removed from the company register. |

This data has no filing or compliance information. Do not show compliance scores, due dates or penalties.

### Match labels
Exact text from the `plan.md` tier table. Small text, radius 6, no icon. [I]
- Tiers 1–5: brand-tint background, brand-strong text.
- Tiers 6–8: white, 1px line, muted text.
- Tiers 9–10: liq colours, so guesses stand out.

### Highlight
`<mark>` with `--mark`, ink text, no padding, weight unchanged. Highlight the matched part of the name, former name or number. For close spellings, highlight the whole matched word. Build with text nodes, never by inserting raw query text as HTML.

### Copy
44×44 hit area, outline copy icon with `aria-label="Copy company number U16488TG1997PTC100685"`. On success the icon becomes a check and the text "Copied" shows for 1.5 s. On failure: "Couldn't copy. Select the number and copy it."

### Similar-name warning
Triangle icon, liq-fg text, 1px liq-fg left bar 3 px wide, no fill. Text: "Similar name in this state: N". Below in the detail view: "Check the company number and incorporation date before you rely on a record."

### Detail
- Phone: full screen with a "← Results" button. Laptop: 420 px right panel (or expand the card if time is short, per `plan.md`).
- Order: name, status pill, plain line, then label/value rows for all seven CSV fields (label 14 muted, value 16), plus Private/Public.
- Footer: "Status date not provided. Sample data, not a record of any real company."

## 7. States
| State | Visual | Copy |
|---|---|---|
| Start | Heading, search, chips, notice | "Sample data: 600 made-up companies" |
| 1 character | Muted helper under input | "Type at least 2 characters" |
| Only a suffix | Helper | "Add part of the company name" |
| Loading | 3 grey card outlines, no shimmer | "Loading…" |
| Results | Count, cards, outline button | "Show more" |
| Close spelling | liq banner above cards | "No exact match. Showing similar spellings." |
| Filtered to zero | Centred block | "0 here, N without filters." Button: "Clear filters" |
| No match | Centred block, search icon | "No company matches “{query}”. Try fewer words or the company number. This prototype holds only 600 made-up companies." |
| Unknown full number | Same block | "No company has this number." |
| Over 100 characters | Helper | "Long text: searched the first 100 characters." or "Searched the company number found in your text." |
| Load error | strike-bg block | "Couldn't load the company list." Button: "Retry" |

Long queries shown back to the user are cut at 60 characters with "…" and wrap anywhere.

## 8. Motion
Behaviours are from the owner's notes [R]. Durations are capped at 180 ms and looping or staggered effects are removed, to keep motion under 200 ms and functional [I].

```css
:root {
  --t-press: 80ms; --t-fast: 120ms; --t-card: 160ms; --t-move: 180ms;
  --ease-out: ease-out;
  --ease-sheet: cubic-bezier(.2,.8,.2,1);
}
```

| Element | Motion |
|---|---|
| Hover on buttons, links, inputs | colour, border, shadow: `--t-fast` ease-out |
| Chips hover | border to `--brand`, background to `--brand-tint`: `--t-fast` |
| Press | `scale(.98)`: `--t-press` |
| Card hover or focus | `translateY(-2px)` and `--shadow-raised`: `--t-card` |
| Focus ring | visible at once; outline offset eases 0 to 2 px: `--t-fast` |
| Results | whole list fades in from `translateY(6px)`: `--t-move`. Only after Enter, a chip or leaving the start screen, not on each keystroke |
| Sticky search bar | fades and slides in: `--t-move` |
| Filter sheet, side panel | slide: `--t-move` `--ease-sheet` |
| Detail expanding in a card | content fades in: `--t-move`; do not animate height |
| Copy | icon changes to a check, fade: `--t-fast` |
| Loading | static card outlines, no shimmer |
| Similar-name warning | static icon, no pulse |

- Animate only `transform`, `opacity`, colour and shadow.
- Target 60 fps on a mid-range phone, with no layout shift from motion.

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; }
  .card:hover, .card:focus-within, button:active { transform: none; }
}
```

## 9. Accessibility
- `header`, `main`, one `h1` per view, results as a list, card names as headings.
- Focus: 2px `--brand` outline, 2px offset, on every control.
- Hit areas at least 44×44 px. Input text 16 px.
- One polite live region for result count, state messages and "Copied"; do not announce on every keystroke.
- Sheet and panel: dialog role, labelled, Esc closes, focus returns to the opener. Trap focus in the phone sheet.
- Status, warnings and filter selection carry text or icon as well as colour.
- Works at 200% zoom and 320 px width with no sideways scrolling.

## 10. Screenshot checklist

### Phone (390×844, then 360×800)
| # | Capture | Must show |
|---|---|---|
| P1 | Start | PROTOTYPE, notice strip, pink to lavender hero with plus pattern, raised white panel, purple Search, 3 chips, no Directors switch |
| P2 | `Manthan Logistics` | 7 companies; about 3 cards visible; no sideways scroll |
| P3 | Same, a Telangana card | Former name and "Similar name in this state: 1" |
| P4 | `Manthan Steels` | Everline Healthcare first, "Former name" label, highlight on former name |
| P5 | `101370` | "Number contains", digits highlighted, ₹85 lakh, Strike Off pill |
| P6 | `Yashodip Agro` | Banner and "Close spelling" labels |
| P7 | Status sheet open | Checkboxes, Clear, Apply |
| P8 | `Sahyadriya Healthcare` + Kerala | "0 here, 3 without filters." |
| P9 | `zzqx traders` | No-match text |
| P10 | A detail screen | 7 fields, plain status line, footer note |

### Laptop (1440×900, then 1024×768)
| # | Capture | Must show |
|---|---|---|
| L1 | Start | Central search panel, floating cards beside it not covering it, dark footer |
| L2 | `Harbourly Electricals Limited` | 7 companies; Gujarat, Rajasthan, then Yashodeep Foods "Exact former name" |
| L3 | `Manthan Logistics` + Telangana + Active | 2 of 7, filter chips, left column |
| L4 | `Udayan Healthcare` | Vasundhra Packaging last |
| L5 | Detail open | Panel or expanded card, list still readable |
| L6 | Keyboard focus on a card | Visible purple outline |
| L7 | CSV request blocked | Error with Retry |

### Every screenshot
- [ ] No FileSure logo, shield mark, name in the title, or copied images
- [ ] No "verified", "official", "live" or government source claim
- [ ] Sample-data notice present at the top of the page
- [ ] No clipped names or numbers
- [ ] Status always has a word

### Screen recordings (one phone, one laptop)
| # | Do | Check |
|---|---|---|
| R1 | Hover and press a chip, button and card (laptop); tap them (phone) | Feedback matches section 8; no card stays lifted after a tap |
| R2 | Run a search from the start screen, then keep typing | One fade only; no flashing while typing |
| R3 | Open, apply and close filters | Sheet or column behaves; focus returns |
| R4 | Open and close a detail; copy a number | No jump in scroll position; check icon appears |
| R5 | Repeat R1 to R4 with reduced motion on | Nothing moves; everything still works |
| R6 | Record a performance trace for R1 to R4 | About 60 fps; no layout shift from motion |
