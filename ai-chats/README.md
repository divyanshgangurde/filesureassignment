# AI Chats — Evidence & Index

This directory documents the AI tools used across planning, building, reviewing, and finalizing the **Company Search** web application, with clear honesty about what is a full transcript, an external share link, or an excerpt.

## Sources at a glance

| Tool | Role | Location | Format & completeness |
|---|---|---|---|
| **Claude** | Planning & design (`plan.md`, `design.md`, data/ranking specs) | [claude.ai/share/c12c872f-0d84-40cd-8c3b-00750a2efd9a](https://claude.ai/share/c12c872f-0d84-40cd-8c3b-00750a2efd9a) | External share link *(full Claude conversation hosted on claude.ai; not mirrored offline here)* |
| **Antigravity** | Implementation, automated testing, QA, visual fixes, Git & submission prep | [antigravity-chat.md](antigravity-chat.md) | Verbatim export of every user prompt and assistant visible reply from the session log (`transcript_full.jsonl`); internal `thinking` traces, binary screenshot bytes, and full inline file bodies already tracked in git are omitted (explicitly noted at the top of the file). Closing reply of the final export turn occurred after generation. |
| **Muse** | Guidance, animation recording analysis, direction & QA review | [muse-chat.md](muse-chat.md) *(attached conversation summary)* · [muse-chat-excerpt.md](muse-chat-excerpt.md) *(earlier excerpt)* | Summary / excerpt only *(not a raw message-by-message unedited export of the entire Muse conversation)* |

---

## Relevant sections & key decisions

### 1. Claude — Planning & design
- **Link:** https://claude.ai/share/c12c872f-0d84-40cd-8c3b-00750a2efd9a
- Produced the initial functional specification ([`../plan.md`](../plan.md)), visual/voice/motion spec ([`../design.md`](../design.md)), 600-row synthetic dataset design, 10-tier ranking table, and 20 acceptance tests (`T01`–`T20`).
- Established strict rules: match strength always beats company status, exact former-name suffix ranking (catching the `Harbourly Electricals Limited` mistake), `India` retained as a core word, `Pvt`/`Ltd` normalization, `M/s` stripped, no fuzzy guessing on unknown full CINs, and close spelling running only when tiers 1–8 return nothing (before filters).

### 2. Antigravity — Build, QA & finalization
- **File:** [antigravity-chat.md](antigravity-chat.md)
- **Turns 1–2:** Read `plan.md`, `design.md`, and `companies.csv` fully; built DOM-free `search.js` + 28 automated tests (all passed), static `index.html` / `styles.css` / `app.js`, phone & laptop layouts, filters, detail view, accessibility, and screenshots; applied `#9C4FAE` / `#843E96` brand overrides with full WCAG AA contrast recheck and initial commit (`e779ef9`).
- **Turns 3–5:** Configured remote `origin` (`github.com/divyanshgangurde/filesureassignment`), finalized submission `README.md` (`409823d`), and pushed to `main`.
- **Turn 6:** Production polish — removed `PROTOTYPE` badge and repeated prototype copy, kept single discreet sample-data disclaimer in the footer, added interactive `<canvas>` plus/star hero glow, and caught/fixed a real `animation-fill-mode: both` cascade bug affecting card hover (`87118cc`).
- **Turn 7:** Strict stationary-box correction — removed **all** transforms, lifts, slides, scales, and parallax from every text-containing box; verified `transform: "none"` on all boxes, fixed Copy feedback to zero-resize `44×44px` (`9564856`).
- **Turn 8:** Final live URL (`https://filesureassignment.vercel.app/`), full 20-case QA matrix (transparently noting `Everline` = `27` vs `Everline Healthcare` = `1`), zero-overflow responsive checks (`320`–`1440px`), and zero console/page errors (`9aaf7ff`).
- **Turn 9:** Exported this transcript (`antigravity-chat.md`), added Claude share link and Muse excerpt, and updated documentation index.

### 3. Muse — Guidance, animation & QA
- **Files:** [muse-chat.md](muse-chat.md) *(attached conversation summary)* and [muse-chat-excerpt.md](muse-chat-excerpt.md) *(earlier excerpt)* — not full raw message-by-message exports.
- Guided project scope, dataset finding (308/600 rows share exact names), animation recording analysis, purple brand correction (`#9C4FAE` / `#843E96`), the decision to animate **only** the background while keeping all text boxes stationary, removing prominent prototype wording while keeping the discreet sample-data/non-affiliation footer, and live QA/video checklist items.

---

## Remaining / unavailable items
- **Claude:** Referenced via share link only; if an offline export is needed later, add it manually without overwriting existing files.
- **Muse:** Only the author-provided conversation summary ([muse-chat.md](muse-chat.md)) and earlier excerpt ([muse-chat-excerpt.md](muse-chat-excerpt.md)) are in the repo — not a full raw message-by-message transcript.
- **Antigravity:** Hidden `thinking` traces, embedded binary image bytes, full inline file bodies from tool calls, clipped stdout (>4,000 chars), and the final reply after the export commit are omitted and noted inside [antigravity-chat.md](antigravity-chat.md).
