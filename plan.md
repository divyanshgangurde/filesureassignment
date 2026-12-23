# Company search: build plan

## Instructions for the coding agent
- Read this whole file and `companies.csv` before writing code. Propose your file layout first.
- Build in the order under **Build order**. After each step, run the matching acceptance tests and report the results.
- Do not change ranking rules, expected counts or the CSV to make a test pass. If a test and a rule disagree, stop and ask.
- Default stack (change only if asked): static HTML, CSS and plain JavaScript, no backend. Load `companies.csv` in the browser and serve the folder with a local web server.
- Keep search logic in its own module with no DOM code, so the tests can call it directly.

## Product
Search 600 **made-up** companies by current name, former name, company number or misspelling. Tell similar companies apart, filter by state and status, and handle empty, wrong and long input. Users: chartered accountants, lawyers and business owners, on phone and laptop.

Out of scope: director search (no director data).

## Data
`companies.csv`, 600 rows. Columns:

`company_number, name, old_name, state, incorporated, status, paid_up_capital_inr`

- `company_number`: 21 characters, unique. `PLC` in it means Public, `PTC` means Private.
- `old_name`: empty for 510 rows.
- `state`: 10 values.
- `status`: Active, Under Liquidation, Amalgamated, Strike Off.
- There is no city, address, director or status date. Do not invent any.

## Search rules

### Cleaning (apply to query and data)
1. Lowercase. Replace punctuation with a space. Collapse spaces.
2. Drop a leading `M/s` from the query (do this before step 1).
3. Treat `pvt` as `private` and `ltd` as `limited`.
4. **Core words** = words without `private` and `limited`. Keep `india`.

### Company number
- Remove spaces and hyphens. If the result has the shape of a full number (`[UL]`, 5 digits, 2 letters, 4 digits, 3 letters, 6 digits), match it exactly.
- A full number with no match shows "No company has this number". Never suggest a near number.
- Partial: a single word of 4 or more letters and digits, including at least one digit. Match anywhere in the number, label "Number contains", highlight the match.
- Number results use the same order within a tier as name results.

### Ranking tiers (a company appears once, in its best tier)
| Tier | Rule | Label |
|---|---|---|
| 1 | Number match | Number match / Number contains |
| 2 | Current name, all words equal including suffix | Exact name |
| 3 | Current name, core words equal | Exact name, suffix differs or omitted |
| 4 | Former name, all words equal including suffix | Exact former name |
| 5 | Former name, core words equal | Former name |
| 6 | Current core name starts with the query, comparing both with spaces and with spaces removed | Name starts with |
| 7 | Every query word is in the current name, any order; last word may be a prefix | Name contains |
| 8 | Former name matches by rule 6 or 7 | Former name contains |
| 9 | Close spelling of current name | Close spelling |
| 10 | Close spelling of former name | Close spelling of former name |

### Order within a tier
1. Status: Active, Under Liquidation, Amalgamated, Strike Off
2. Name A to Z
3. Incorporation date, newest first
4. Company number

Match strength always beats status. An exact former name ranks above a partial current name.

### Close spelling
- Run only when tiers 1 to 8 return nothing. Decide this **before** applying filters.
- Every query core word must be close to some word in the name.
- Allowed edits by query word length: up to 4 letters, 0; 5 to 7, 1; 8 or more, 2. Swapping two neighbouring letters is 1 edit.
- The last query word, if 5 or more letters, may also be compared with the start of a name word.
- Order by total edits, then fewest extra words in the name, then the order within a tier.

## Filters
- State and Status, each multi-select. OR within a filter, AND between them.
- Each option's count reflects the query and the other filter.
- Filters never change ranking. Active filters show as removable chips and stay when the query changes.

## Result card
1. Name with the match highlighted, and status written in words
2. Match label
3. State, incorporation date, Private or Public
4. Full company number with a copy button
5. Paid-up capital in Indian units (`₹4.29 crore`, `₹6 lakh`)
6. `Formerly: …` when there is a former name
7. `Similar name in this state: N` when other companies in the state have the same core words, also ignoring `india`

Date, capital and number are always visible: 10 groups share core name, state and status.

The detail view shows all seven columns, plus a one-line plain explanation of the status.

## States
| State | What shows |
|---|---|
| Start | Search box, example chips (`Manthan Logistics`, `Udayan Healthcare`, `101370`), "Sample data: 600 made-up companies" |
| 1 character | "Type at least 2 characters" |
| Only `private` or `limited` words | "Add part of the company name" |
| Results | Total count, first 20 cards, **Show more** |
| Close spelling | "No exact match. Showing similar spellings" |
| Filters hide everything | "0 here, N without filters" and **Clear filters** |
| No match | The query, what to try next, and that the list has only 600 companies |
| Over 100 characters | If a full number is inside, search it; otherwise search the first 100 characters and say so |
| Data fails to load | Error message and **Retry** |

## Layout and interaction
- Results update after a short typing pause (about 150 ms). Enter searches at once.
- **Phone:** sticky search box, filters in bottom sheets with **Apply**, detail as a full screen. Back restores query, filters and scroll position.
- **Laptop:** filters in a left column, compact rows, detail in a side panel. `/` focuses search, Esc closes the panel.
- **Visual style:** follow the interaction patterns of filesure.in using screenshots the owner supplies. Do not use its logo or name. Until screenshots arrive, keep styling plain and easy to change.
- Show "Prototype, made-up data" and "Status date not provided".

## Accessibility
- Visible input label and focus outline; everything usable by keyboard on laptop.
- Touch targets at least 44 px; input text at least 16 px.
- Announce result counts to screen readers. Return focus after closing a sheet or panel.
- Never rely on colour alone.

## Acceptance tests
| # | Query | Expected |
|---|---|---|
| 1 | `U16488TG1997PTC100685`, also with spaces | 1 row |
| 2 | `U16488TG1997PTC100686` | 0, "No company has this number" |
| 3 | `101370` | 1: Kaveriya Trading, Maharashtra |
| 4 | `2023PTC` | 14 |
| 5 | `Chandika Textiles` | 5: Karnataka, West Bengal, Uttar Pradesh, then the 2 "India" rows |
| 6 | `Sahyadriya Healthcare` | 3: Telangana, Rajasthan 1998, Rajasthan 2009 |
| 7 | `Manthan Steels` | 2: Everline Healthcare (former name) first |
| 8 | `Harbourly Electricals Limited` | 7: Gujarat, Rajasthan, then Yashodeep Foods |
| 9 | `Jaldhara Healthcare Pvt Ltd` | 5: 3 current, then 2 former |
| 10 | `Udayan Healthcare` | 5: former-name hit last |
| 11 | `M/s Manthan Logistics` | 7: "India" row last |
| 12 | `ChandikaTextiles` | 5 |
| 13 | `Yashodip Agro` | 7 close spellings |
| 14 | `Vasundhara` | 37 close spellings (31 current, 6 former) |
| 15 | `Blupeak` | 25 |
| 16 | `Agra` | 0 (too short to guess) |
| 17 | `india` | 211, of which 124 Active; 20 shown |
| 18 | `Manthan Logistics` + Telangana + Active | 2 |
| 19 | `Sahyadriya Healthcare` + Kerala | 0 here, 3 without filters |
| 20 | `Lotusfield` + Gujarat | 7 of 27 |

## Build order (3-hour scope)
1. Cleaning, number search and tiers 1 to 8, with automated tests
2. Cards, with phone and laptop layouts
3. Filters, empty and no-match states
4. Close spelling
5. Accessibility pass and a check on a real phone

**Leave out:** share button, state kept in the URL, live filter counts, keyboard shortcuts, side panel (expand the card instead), bottom-sheet animation, dark mode.

**If still behind:** limit close spelling to current names and say so (test 14 then returns 31). Do not drop it.

## Notes for the video (not build tasks)
- **Design decision:** match strength beats company status. Search `Manthan Steels`: an amalgamated company comes first because that was its former name.
- **AI mistake to catch:** the first plan ignored the suffix on former names, so `Harbourly Electricals Limited` listed two "Private" former names above the exact "Limited" one. Show test 8.
