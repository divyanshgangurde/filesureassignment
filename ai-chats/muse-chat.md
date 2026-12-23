# Muse conversation — FileSure assignment

## Project
FileSure AI Builder take-home: company search over 600 made-up companies, due 26 Dec 2026 11:59 PM IST. Live site https://filesureassignment.vercel.app/ Repository https://github.com/divyanshgangurde/filesureassignment

## Discussion summary
- Planned search by current name, former name, company number, misspellings, filters, duplicate disambiguation.
- Dataset finding: 308/600 rows share exact names; disambiguation core.
- Decisions: exact former name beats partial current; match strength before status; keep India; normalize Pvt/Ltd; strip M/s; wrong CIN never guessed; close spelling only after exact tiers fail.
- Design: FileSure purple, pink-lavender gradient, plus/star pattern, search panel, chips, cards, filters, detail, sample-data disclaimer.
- Animation: interactive background glow/plus-star hover; text boxes must not move; hover colour/border/shadow/opacity only; reduced motion.
- Production wording: remove prominent prototype labels, keep discreet sample-data/non-affiliation footer.
- QA: Manthan Logistics 7, Telangana+Active 2, Manthan Steels former first, Harbourly Electricals Limited exact first, Udayan 5, Chandika 5, Everline Foods 1, 101370 1, misspelling/no-match/edge cases passed.
- Remaining: ai-chats evidence and video under 10 minutes with screen, face, voice, demo, design decision, code walkthrough, AI mistake caught.
